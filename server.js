'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { URL } = require('node:url');
const {
  db,
  ALLOWED_TABLES,
  initDatabase,
  logAudit,
  getDatabaseStatus,
  getTableRecords,
  exportAllTables,
  generateCode,
  generateOtp,
  calculateFare,
  findNearestAmbulance,
  findStandbyAmbulance,
  detectNearestCity,
  ALL_RAJASTHAN_LOCATIONS
} = require('./db');

const PORT = Number(process.argv[2]) || Number(process.env.PORT) || 3080;
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.apk': 'application/vnd.android.package-archive'
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.css', '.js', '.json', '.svg', '.webmanifest']);

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization'
};

function sendJson(res, statusCode, payload, extraHeaders = {}, req = null) {
  const body = JSON.stringify(payload);
  const acceptEnc = String(req?.headers?.['accept-encoding'] || '');
  if (acceptEnc.includes('gzip') && body.length > 1024) {
    const gz = zlib.gzipSync(body, { level: 6 });
    res.writeHead(statusCode, {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Encoding': 'gzip',
      'Vary': 'Accept-Encoding',
      'Cache-Control': 'no-store',
      ...extraHeaders
    });
    res.end(gz);
    return;
  }
  res.writeHead(statusCode, {
    ...CORS_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  let cleanPath = pathname === '/' ? '/index.html' : pathname;
  cleanPath = path.normalize(cleanPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, cleanPath);

  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    const fallback = path.join(PUBLIC_DIR, 'index.html');
    if (fs.existsSync(fallback)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      fs.createReadStream(fallback).pipe(res);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const headers = {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
  };
  if (ext === '.html' || ext === '.js' || ext === '.css') {
    headers['Cache-Control'] = 'no-store, must-revalidate';
  }
  if (cleanPath === '/sw.js') {
    headers['Cache-Control'] = 'no-cache';
    headers['Service-Worker-Allowed'] = '/';
  }
  if (ext === '.apk') {
    headers['Content-Disposition'] = `attachment; filename="${path.basename(filePath)}"`;
    headers['Cache-Control'] = 'no-store';
  }

  const acceptEnc = String(req?.headers?.['accept-encoding'] || '');
  if (COMPRESSIBLE_EXTS.has(ext) && acceptEnc.includes('gzip')) {
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(zlib.createGzip({ level: 6 })).pipe(res);
    return;
  }

  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
}

async function handleApi(req, res, parsedUrl) {
  const { pathname, searchParams } = parsedUrl;
  const method = req.method;

  // Ultra-lightweight 5-second Keep-Alive Heartbeat Ping (~70 bytes)
  if (method === 'GET' && pathname === '/api/ping') {
    return sendJson(res, 200, {
      ok: true,
      pong: true,
      db: db.engine,
      uptimeSeconds: Math.round(process.uptime()),
      ts: Date.now()
    });
  }

  // Health & Database Storage Info
  if (method === 'GET' && pathname === '/api/health') {
    const storage = db.getStorageInfo();
    return sendJson(res, 200, {
      ok: true,
      service: 'SehatSetu 24/7 Server',
      database: storage.engine,
      databaseProvider: storage.provider,
      persistentCloudDb: storage.persistentCloud,
      uptimeSeconds: Math.round(process.uptime()),
      time: new Date().toISOString()
    });
  }

  // Database Administration, Live Record Browser, Backup & Full JSON Export
  if (method === 'GET' && pathname === '/api/admin/database/status') {
    const status = await getDatabaseStatus();
    return sendJson(res, 200, status);
  }

  if (method === 'GET' && pathname === '/api/admin/database/records') {
    const table = searchParams.get('table') || 'bookings';
    const limit = Number(searchParams.get('limit')) || 100;
    if (!ALLOWED_TABLES.includes(table)) {
      return sendJson(res, 400, { error: `Invalid table. Allowed: ${ALLOWED_TABLES.join(', ')}` });
    }
    const data = await getTableRecords(table, limit);
    return sendJson(res, 200, data);
  }

  if (method === 'GET' && pathname === '/api/admin/database/export') {
    const dump = await exportAllTables();
    const stamp = new Date().toISOString().slice(0, 10);
    return sendJson(res, 200, dump, {
      'Content-Disposition': `attachment; filename="sehatsetu-db-backup-${stamp}.json"`
    });
  }

  if (method === 'POST' && pathname === '/api/admin/database/backup') {
    const dump = await exportAllTables();
    const snap = await db.createLocalSnapshot(dump);
    await logAudit('admin', 'DB_BACKUP_CREATED', 'database', db.engine, `Created database backup snapshot (${path.basename(snap.jsonFile)}).`);
    return sendJson(res, 201, {
      snapshot: snap,
      message: `Database backup saved (${path.basename(snap.jsonFile)}).`
    });
  }

  // Patient Accounts Persistence (Synced from 4-digit PIN Setup / Login)
  if (method === 'GET' && pathname === '/api/patients') {
    const rows = await db.all(
      'SELECT id, full_name, phone, preferred_lang, city, blood_group, emergency_contact, created_at, last_login_at FROM patient_accounts ORDER BY last_login_at DESC LIMIT 100'
    );
    return sendJson(res, 200, { patients: rows });
  }

  if (method === 'POST' && pathname === '/api/patients/sync-profile') {
    const body = await readBody(req);
    if (!body.name || !body.phone || !body.pinHash) {
      return sendJson(res, 400, { error: 'Patient name, phone, and pinHash are required.' });
    }
    const now = new Date().toISOString();
    const cleanPhone = String(body.phone).trim();
    const existing = await db.get('SELECT * FROM patient_accounts WHERE phone = ?', [cleanPhone]);
    if (existing) {
      await db.run(
        `UPDATE patient_accounts
         SET full_name = ?, pin_hash = ?, preferred_lang = ?, city = COALESCE(?, city),
             blood_group = COALESCE(?, blood_group), emergency_contact = COALESCE(?, emergency_contact),
             last_login_at = ?
         WHERE id = ?`,
        [
          String(body.name).trim(),
          String(body.pinHash),
          body.lang || existing.preferred_lang || 'en',
          body.city || null,
          body.bloodGroup || null,
          body.emergencyContact || null,
          now,
          existing.id
        ]
      );
      const updated = await db.get(
        'SELECT id, full_name, phone, preferred_lang, city, blood_group, emergency_contact, created_at, last_login_at FROM patient_accounts WHERE id = ?',
        [existing.id]
      );
      await logAudit('patient', 'PATIENT_LOGIN_SYNC', 'patient_accounts', existing.id, `Patient ${updated.full_name} synced PIN profile.`);
      return sendJson(res, 200, { patient: updated, created: false });
    }

    const id = `pat-${crypto.randomUUID().slice(0, 8)}`;
    await db.run(
      `INSERT INTO patient_accounts (
        id, full_name, phone, pin_hash, preferred_lang, city, blood_group, emergency_contact, created_at, last_login_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        String(body.name).trim(),
        cleanPhone,
        String(body.pinHash),
        body.lang || 'en',
        body.city || 'Jaipur',
        body.bloodGroup || null,
        body.emergencyContact || null,
        now,
        now
      ]
    );
    const created = await db.get(
      'SELECT id, full_name, phone, preferred_lang, city, blood_group, emergency_contact, created_at, last_login_at FROM patient_accounts WHERE id = ?',
      [id]
    );
    await logAudit('patient', 'PATIENT_REGISTERED', 'patient_accounts', id, `New patient account registered: ${created.full_name} (${cleanPhone}).`);
    return sendJson(res, 201, { patient: created, created: true });
  }

  // Master Overview Dashboard Metrics
  if (method === 'GET' && pathname === '/api/overview') {
    const [
      ambulances,
      openReturnLegs,
      bookings,
      sosAlerts,
      equipment,
      rentals,
      driverApps,
      driverDocs,
      standbyHandovers,
      cities,
      hospitals,
      dischargeRecords,
      patients,
      auditLogs,
      dbStatus
    ] = await Promise.all([
      db.all('SELECT * FROM ambulances ORDER BY night_shift DESC, rating DESC'),
      db.all("SELECT * FROM return_legs WHERE status = 'open' ORDER BY created_at DESC"),
      db.all('SELECT * FROM bookings ORDER BY created_at DESC LIMIT 30'),
      db.all('SELECT * FROM sos_alerts ORDER BY created_at DESC LIMIT 20'),
      db.all('SELECT * FROM equipment_catalog ORDER BY category, daily_rate'),
      db.all('SELECT * FROM equipment_rentals ORDER BY created_at DESC LIMIT 30'),
      db.all('SELECT * FROM driver_applications ORDER BY created_at DESC'),
      db.all('SELECT * FROM driver_documents ORDER BY id'),
      db.all('SELECT * FROM standby_handovers ORDER BY created_at DESC LIMIT 20'),
      db.all('SELECT * FROM cities ORDER BY is_pilot DESC, is_enabled DESC, name ASC'),
      db.all('SELECT id, code, name, category, city, area, address, lat, lng, emergency_phone, trauma_ready FROM hospitals ORDER BY city, trauma_ready DESC, name'),
      db.all('SELECT * FROM hospital_discharge_records ORDER BY created_at DESC LIMIT 30'),
      db.all('SELECT id, full_name, phone, preferred_lang, city, blood_group, emergency_contact, created_at, last_login_at FROM patient_accounts ORDER BY last_login_at DESC LIMIT 50'),
      db.all('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 30'),
      getDatabaseStatus()
    ]);

    const stats = {
      nightActiveFleet: ambulances.filter((a) => a.night_shift === 1 && a.status !== 'offline').length,
      totalFleet: ambulances.length,
      openReturnLegs: openReturnLegs.length,
      activeSos: sosAlerts.filter((s) => s.status !== 'resolved').length,
      preDischargeScheduled: bookings.filter((b) => b.booking_type === 'pre_discharge' && b.status !== 'completed' && b.status !== 'cancelled').length,
      totalBookings: bookings.length,
      activeRentals: rentals.filter((r) => r.status !== 'returned').length,
      equipmentUnitsAvailable: equipment.reduce((sum, e) => sum + Number(e.available_units || 0), 0),
      pendingDrivers: driverApps.filter((d) => d.verification_status !== 'verified').length,
      standbyHandoverCount: standbyHandovers.length,
      totalDischarges: dischargeRecords.length,
      enabledCitiesCount: cities.filter((c) => c.is_enabled === 1).length,
      totalCitiesCount: cities.length,
      totalPatients: patients.length,
      totalDbRecords: dbStatus.totalRecords
    };

    return sendJson(res, 200, {
      stats,
      dbStatus,
      cities,
      ambulances,
      returnLegs: openReturnLegs,
      bookings,
      sosAlerts,
      equipment,
      rentals,
      driverApps,
      driverDocs,
      standbyHandovers,
      hospitals,
      patients,
      auditLogs,
      rajasthanLocations: ALL_RAJASTHAN_LOCATIONS,
      jaipurLocations: ALL_RAJASTHAN_LOCATIONS.filter((l) => l.city === 'Jaipur'),
      dischargeRecords
    }, {}, req);
  }

  // Fare Calculator (Standardized, Anti-Union Gouging)
  if (method === 'POST' && pathname === '/api/fare-estimate') {
    const body = await readBody(req);
    const estimate = calculateFare({
      ambulanceType: body.ambulanceType || 'ALS',
      distanceKm: body.distanceKm || 12,
      isNight: Boolean(body.isNight),
      isReturnLeg: Boolean(body.isReturnLeg)
    });
    return sendJson(res, 200, estimate);
  }

  // GPS Auto-Detect Rajasthan City -> Returns city status, hospitals, fleet & pilot fallback
  if (method === 'GET' && pathname === '/api/location/detect-city') {
    const lat = Number(searchParams.get('lat'));
    const lng = Number(searchParams.get('lng'));
    const detected = await detectNearestCity(lat, lng);
    const activeCityName = detected && detected.is_enabled === 1 ? detected.name : 'Jaipur';
    const cityHospitals = await db.all('SELECT * FROM hospitals WHERE city = ? ORDER BY trauma_ready DESC, name', [activeCityName]);
    const cityFleet = await db.all('SELECT * FROM ambulances WHERE city = ?', [activeCityName]);
    return sendJson(res, 200, {
      detectedCity: detected,
      activeCity: activeCityName,
      isDetectedCityEnabled: Boolean(detected && detected.is_enabled === 1),
      hospitals: cityHospitals,
      ambulances: cityFleet
    });
  }

  // SehatSetu Admin: Add a New City Manually
  if (method === 'POST' && pathname === '/api/admin/cities') {
    const body = await readBody(req);
    if (!body.name || !body.rtoCode) {
      return sendJson(res, 400, { error: 'City name and RTO code (e.g. RJ-14) are required.' });
    }
    const cleanName = body.name.trim();
    const id = `city-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    try {
      await db.run(
        `INSERT INTO cities (id, name, rto_code, lat, lng, is_pilot, is_enabled, highway_corridors)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
        [
          id,
          cleanName,
          body.rtoCode.trim().toUpperCase(),
          Number(body.lat) || 26.9124,
          Number(body.lng) || 75.7873,
          body.isEnabled ? 1 : 0,
          body.highwayCorridors || `${cleanName} Highway Corridor`
        ]
      );
    } catch {
      return sendJson(res, 409, { error: `${cleanName} already exists.` });
    }
    const created = await db.get('SELECT * FROM cities WHERE id = ?', [id]);
    await logAudit('admin', 'CITY_ADDED', 'cities', id, `Added Rajasthan city ${cleanName} (${created.rto_code}).`);
    return sendJson(res, 201, { city: created, message: `City ${cleanName} (${created.rto_code}) added!` });
  }

  // SehatSetu Admin: Manually Add Single Hospital OR Bulk-Add Hospitals
  if (method === 'POST' && pathname === '/api/admin/hospitals') {
    const body = await readBody(req);
    if (!body.name || !body.city) {
      return sendJson(res, 400, { error: 'Hospital name and city are required.' });
    }
    const cityName = body.city.trim();
    const cityRow = await db.get('SELECT * FROM cities WHERE LOWER(name) = LOWER(?)', [cityName]);
    const baseLat = cityRow ? cityRow.lat : 26.9124;
    const baseLng = cityRow ? cityRow.lng : 75.7873;

    const jitter = () => (crypto.randomInt(-35, 36) / 1000);
    const lat = typeof body.lat === 'number' && !Number.isNaN(body.lat) ? body.lat : Number((baseLat + jitter()).toFixed(4));
    const lng = typeof body.lng === 'number' && !Number.isNaN(body.lng) ? body.lng : Number((baseLng + jitter()).toFixed(4));

    const id = `hosp-${crypto.randomUUID().slice(0, 8)}`;
    const codePrefix = cityName.slice(0, 3).toUpperCase();
    const code = `${codePrefix}-ADM-${crypto.randomInt(100, 999)}`;

    await db.run(
      `INSERT INTO hospitals (
        id, code, name, category, city, area, address, lat, lng, emergency_phone, trauma_ready, staff_pin
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        code,
        body.name.trim(),
        body.category || 'Multi-Specialty',
        cityRow ? cityRow.name : cityName,
        body.area ? body.area.trim() : cityName,
        body.address ? body.address.trim() : `${body.area || cityName}, ${cityName}`,
        lat,
        lng,
        body.emergencyPhone ? body.emergencyPhone.trim() : '+911412000108',
        body.traumaReady ? 1 : 0,
        body.staffPin ? String(body.staffPin).trim() : '1234'
      ]
    );

    const created = await db.get(
      'SELECT id, code, name, category, city, area, address, lat, lng, emergency_phone, trauma_ready FROM hospitals WHERE id = ?',
      [id]
    );
    await logAudit('admin', 'HOSPITAL_ADDED', 'hospitals', id, `Added hospital "${created.name}" in ${created.city}.`);
    return sendJson(res, 201, {
      hospital: created,
      message: `Hospital "${created.name}" added to ${created.city}! Immediately visible to Patients, Drivers & Hospital Portal.`
    });
  }

  if (method === 'POST' && pathname === '/api/admin/hospitals/bulk') {
    const body = await readBody(req);
    const lines = String(body.lines || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length || !body.city) {
      return sendJson(res, 400, { error: 'Enter a city and at least one hospital line.' });
    }
    const cityRow = await db.get('SELECT * FROM cities WHERE LOWER(name) = LOWER(?)', [body.city.trim()]);
    const cityName = cityRow ? cityRow.name : body.city.trim();
    const baseLat = cityRow ? cityRow.lat : 26.9124;
    const baseLng = cityRow ? cityRow.lng : 75.7873;

    let added = 0;
    for (const line of lines) {
      const parts = line.split('|').map((s) => s.trim());
      const name = parts[0];
      if (!name) continue;
      const area = parts[1] || cityName;
      const category = parts[2] || body.defaultCategory || 'Multi-Specialty';
      const phone = parts[3] || '+911412000108';
      const lat = Number((baseLat + crypto.randomInt(-40, 41) / 1000).toFixed(4));
      const lng = Number((baseLng + crypto.randomInt(-40, 41) / 1000).toFixed(4));
      const id = `hosp-${crypto.randomUUID().slice(0, 8)}`;
      const code = `${cityName.slice(0, 3).toUpperCase()}-BLK-${crypto.randomInt(1000, 9999)}`;
      await db.run(
        `INSERT INTO hospitals (
          id, code, name, category, city, area, address, lat, lng, emergency_phone, trauma_ready, staff_pin
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '1234')`,
        [id, code, name, category, cityName, area, `${area}, ${cityName}`, lat, lng, phone, body.traumaReady ? 1 : 0]
      );
      added++;
    }
    await logAudit('admin', 'HOSPITALS_BULK_IMPORTED', 'hospitals', cityName, `Bulk-imported ${added} hospital(s) into ${cityName}.`);
    return sendJson(res, 201, {
      addedCount: added,
      message: `Added ${added} hospital(s) to ${cityName}! Live immediately across the app.`
    });
  }

  if (method === 'DELETE' && pathname.match(/^\/api\/admin\/hospitals\/[^/]+$/)) {
    const id = pathname.split('/')[4];
    await db.run('DELETE FROM hospitals WHERE id = ?', [id]);
    await logAudit('admin', 'HOSPITAL_DELETED', 'hospitals', id, `Removed hospital ${id} from directory.`);
    return sendJson(res, 200, { deletedId: id, message: 'Hospital removed from directory.' });
  }

  // SehatSetu Admin: Enable / Disable Rajasthan Cities One-by-One
  if (method === 'PATCH' && pathname.match(/^\/api\/admin\/cities\/[^/]+$/)) {
    const cityId = pathname.split('/')[4];
    const body = await readBody(req);
    const existing = await db.get('SELECT * FROM cities WHERE id = ?', [cityId]);
    if (!existing) return sendJson(res, 404, { error: 'City not found' });

    const nextEnabled = body.isEnabled ? 1 : 0;
    await db.run('UPDATE cities SET is_enabled = ? WHERE id = ?', [nextEnabled, cityId]);
    const updated = await db.get('SELECT * FROM cities WHERE id = ?', [cityId]);
    const hospCount = await db.count('hospitals', 'city = ?', [updated.name]);
    await logAudit('admin', 'CITY_TOGGLED', 'cities', cityId, `${updated.name} set to ${nextEnabled === 1 ? 'ENABLED' : 'PAUSED'}.`);
    return sendJson(res, 200, {
      city: updated,
      message: nextEnabled === 1
        ? `${updated.name} (${updated.rto_code}) ENABLED! ${hospCount} hospitals & local fleet are now live.`
        : `${updated.name} paused (offline SOS 108/1033 still works everywhere).`
    });
  }

  // Hospital Admin Portal: Save Discharge Patient Record -> Broadcast to Nearby Drivers
  if (method === 'GET' && pathname === '/api/hospital/discharges') {
    const hospitalId = searchParams.get('hospitalId');
    const rows = hospitalId
      ? await db.all('SELECT * FROM hospital_discharge_records WHERE hospital_id = ? ORDER BY created_at DESC', [hospitalId])
      : await db.all('SELECT * FROM hospital_discharge_records ORDER BY created_at DESC');
    return sendJson(res, 200, { dischargeRecords: rows });
  }

  if (method === 'POST' && pathname === '/api/hospital/discharges') {
    const body = await readBody(req);
    if (!body.hospitalId || !body.patientName || !body.patientPhone || !body.destinationAddress) {
      return sendJson(res, 400, { error: 'Hospital, patient name, phone, and destination address are required.' });
    }
    const hospital = await db.get('SELECT * FROM hospitals WHERE id = ?', [body.hospitalId]);
    if (!hospital) return sendJson(res, 404, { error: 'Hospital not found' });

    const now = new Date().toISOString();
    const disId = `dis-${crypto.randomUUID().slice(0, 8)}`;
    const dischargeCode = generateCode('DSC');
    const ambulanceType = body.ambulanceType || 'ALS';
    const distanceKm = Number(body.distanceKm) || 15;
    const broadcast = body.broadcastToNearbyDrivers !== false;

    let linkedBookingId = null;
    let linkedBookingCode = null;
    let createdBooking = null;

    if (broadcast) {
      const fare = calculateFare({ ambulanceType, distanceKm, isNight: Boolean(body.isNight), isReturnLeg: false });
      const nearest = await findNearestAmbulance(hospital.lat, hospital.lng, ambulanceType);
      const standby = await findStandbyAmbulance(nearest ? nearest.ambulance.id : null, ambulanceType);
      linkedBookingId = `bk-${crypto.randomUUID().slice(0, 8)}`;
      linkedBookingCode = generateCode('RC');
      const otp = generateOtp();

      await db.run(
        `INSERT INTO bookings (
          id, booking_code, otp, booking_type, patient_name, contact_phone,
          pickup_address, drop_address, hospital_name, ward_bed, scheduled_time,
          grace_minutes, ambulance_type, distance_km, estimated_fare, discount_amount,
          final_fare, patient_needs, ambulance_id, driver_name, driver_phone,
          vehicle_number, return_leg_id, union_pass_verified, status, notes, created_at,
          standby_ambulance_id, standby_vehicle, standby_driver, standby_phone,
          standby_eta_minutes, commitment_locked, handover_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          linkedBookingId,
          linkedBookingCode,
          otp,
          'pre_discharge',
          body.patientName.trim(),
          body.patientPhone.trim(),
          `${hospital.name}, ${hospital.address}`,
          body.destinationAddress.trim(),
          hospital.name,
          body.wardBed || 'Discharge Desk',
          body.expectedDischargeWindow || 'Today, Within 2 Hours',
          45,
          ambulanceType,
          fare.distanceKm,
          fare.subtotal,
          0,
          fare.finalFare,
          body.medicalTransportNeeds || 'Stretcher + Oxygen',
          nearest ? nearest.ambulance.id : null,
          nearest ? nearest.ambulance.driver_name : 'Nearby Online Driver',
          nearest ? nearest.ambulance.driver_phone : '+919829011401',
          nearest ? nearest.ambulance.vehicle_number : 'BROADCAST-OPEN',
          null,
          1,
          'scheduled',
          `Hospital Discharge ${dischargeCode} (IPD: ${body.ipdUhidNo || 'N/A'}) — Visible to nearby drivers.`,
          now,
          standby ? standby.ambulance.id : null,
          standby ? standby.ambulance.vehicle_number : 'CENTRAL-STANDBY',
          standby ? standby.ambulance.driver_name : 'Reserve Highway Crew',
          standby ? standby.ambulance.driver_phone : '+911080000108',
          standby ? standby.etaMinutes : 12,
          0,
          0
        ]
      );
      createdBooking = await db.get('SELECT * FROM bookings WHERE id = ?', [linkedBookingId]);
    }

    let linkedRentalCode = null;
    let bundledEquipmentName = null;
    if (body.bundleEquipmentId) {
      const eq = await db.get('SELECT * FROM equipment_catalog WHERE id = ?', [body.bundleEquipmentId]);
      if (eq && eq.available_units > 0) {
        const rentId = `rent-${crypto.randomUUID().slice(0, 8)}`;
        linkedRentalCode = generateCode('EQ');
        bundledEquipmentName = eq.name;
        const rentalCost = eq.weekly_rate;
        await db.run('UPDATE equipment_catalog SET available_units = available_units - 1 WHERE id = ?', [eq.id]);
        await db.run(
          `INSERT INTO equipment_rentals (
            id, rental_code, equipment_id, equipment_name, customer_name, customer_phone,
            delivery_address, duration_days, quantity, bundle_with_discharge, linked_booking_code,
            rental_cost, deposit_amount, total_payable, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            rentId, linkedRentalCode, eq.id, eq.name, body.patientName.trim(), body.patientPhone.trim(),
            body.destinationAddress.trim(), 7, 1, 1, linkedBookingCode,
            rentalCost, eq.deposit, rentalCost + eq.deposit, 'confirmed', now
          ]
        );
      }
    }

    await db.run(
      `INSERT INTO hospital_discharge_records (
        id, discharge_code, hospital_id, hospital_name, ipd_uhid_no, patient_name, patient_phone,
        ward_bed, ambulance_type, medical_transport_needs, clinical_discharge_notes,
        expected_discharge_window, destination_address, distance_km, is_outstation,
        billing_status, broadcast_to_nearby_drivers, linked_booking_id, linked_booking_code,
        bundled_equipment_name, linked_rental_code, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        disId,
        dischargeCode,
        hospital.id,
        hospital.name,
        body.ipdUhidNo || `IPD-${crypto.randomInt(10000, 99999)}`,
        body.patientName.trim(),
        body.patientPhone.trim(),
        body.wardBed || 'General Ward',
        ambulanceType,
        body.medicalTransportNeeds || 'Stretcher + Oxygen',
        body.clinicalDischargeNotes || '',
        body.expectedDischargeWindow || 'Today, Within 2 Hours',
        body.destinationAddress.trim(),
        distanceKm,
        body.isOutstation ? 1 : 0,
        'pending',
        broadcast ? 1 : 0,
        linkedBookingId,
        linkedBookingCode,
        bundledEquipmentName,
        linkedRentalCode,
        now
      ]
    );

    const record = await db.get('SELECT * FROM hospital_discharge_records WHERE id = ?', [disId]);
    const openLegs = await db.all("SELECT * FROM return_legs WHERE status = 'open'");
    const routeCheck = `${hospital.city} ${body.destinationAddress}`.toLowerCase();
    const matchingReturnLegs = openLegs.filter((l) =>
      routeCheck.includes(l.from_city.toLowerCase()) || routeCheck.includes(l.to_city.toLowerCase())
    );
    await logAudit('hospital', 'DISCHARGE_BROADCAST', 'hospital_discharge_records', disId, `Hospital ${hospital.name} saved discharge ${dischargeCode} for ${record.patient_name}.`);

    return sendJson(res, 201, {
      discharge: record,
      booking: createdBooking,
      matchingReturnLegs,
      message: `Discharge ${dischargeCode} saved & broadcast to nearby drivers (${linkedBookingCode || 'Record Only'})!`
    });
  }

  if (method === 'PATCH' && pathname.match(/^\/api\/hospital\/discharges\/[^/]+\/clear-billing$/)) {
    const disId = pathname.split('/')[4];
    const rec = await db.get('SELECT * FROM hospital_discharge_records WHERE id = ?', [disId]);
    if (!rec) return sendJson(res, 404, { error: 'Discharge record not found' });

    await db.run("UPDATE hospital_discharge_records SET billing_status = 'cleared' WHERE id = ?", [disId]);
    if (rec.linked_booking_id) {
      await db.run("UPDATE bookings SET status = 'ready_for_pickup' WHERE id = ? AND status = 'scheduled'", [rec.linked_booking_id]);
    }
    const updated = await db.get('SELECT * FROM hospital_discharge_records WHERE id = ?', [disId]);
    await logAudit('hospital', 'BILLING_CLEARED', 'hospital_discharge_records', disId, `Billing cleared for ${rec.patient_name} — ready at gate in 20m.`);
    return sendJson(res, 200, {
      discharge: updated,
      message: `Billing cleared for ${rec.patient_name}! Nearby / assigned driver alerted: Ready at Hospital Gate in 20 mins.`
    });
  }

  // Emergency SOS (Online + Offline-Synced Highway / Night SOS)
  if (method === 'GET' && pathname === '/api/sos') {
    const rows = await db.all('SELECT * FROM sos_alerts ORDER BY created_at DESC LIMIT 25');
    return sendJson(res, 200, { sosAlerts: rows });
  }

  if (method === 'POST' && pathname === '/api/sos') {
    const body = await readBody(req);
    const lat = typeof body.lat === 'number' ? body.lat : null;
    const lng = typeof body.lng === 'number' ? body.lng : null;
    const ambulanceType = body.ambulanceType || 'ALS';
    const nearest = await findNearestAmbulance(lat, lng, ambulanceType);
    const now = new Date().toISOString();
    const id = `sos-${crypto.randomUUID().slice(0, 8)}`;
    const alertCode = generateCode('SOS');

    await db.run(
      `INSERT INTO sos_alerts (
        id, alert_code, caller_name, caller_phone, emergency_type, highway_marker,
        lat, lng, ambulance_type, source, assigned_ambulance_id, assigned_vehicle,
        assigned_driver, assigned_phone, eta_minutes, status, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        alertCode,
        body.callerName || 'Emergency Caller',
        body.callerPhone || 'Not Provided',
        body.emergencyType || 'Highway Accident',
        body.highwayMarker || 'GPS Coordinates Attached',
        lat,
        lng,
        ambulanceType,
        body.source || 'online_app',
        nearest ? nearest.ambulance.id : null,
        nearest ? nearest.ambulance.vehicle_number : 'DISPATCH-PENDING',
        nearest ? nearest.ambulance.driver_name : 'Central Highway Dispatch',
        nearest ? nearest.ambulance.driver_phone : '+911080000108',
        nearest ? nearest.etaMinutes : 12,
        'dispatched',
        body.notes || '',
        now
      ]
    );

    const bookingId = `bk-${crypto.randomUUID().slice(0, 8)}`;
    const bookingCode = generateCode('RC');
    const otp = generateOtp();
    const fare = calculateFare({ ambulanceType, distanceKm: 15, isNight: true, isReturnLeg: false });
    const standby = await findStandbyAmbulance(nearest ? nearest.ambulance.id : null, ambulanceType);

    await db.run(
      `INSERT INTO bookings (
        id, booking_code, otp, booking_type, patient_name, contact_phone,
        pickup_address, drop_address, hospital_name, ward_bed, scheduled_time,
        grace_minutes, ambulance_type, distance_km, estimated_fare, discount_amount,
        final_fare, patient_needs, ambulance_id, driver_name, driver_phone,
        vehicle_number, return_leg_id, union_pass_verified, status, notes, created_at,
        standby_ambulance_id, standby_vehicle, standby_driver, standby_phone,
        standby_eta_minutes, commitment_locked, handover_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bookingId,
        bookingCode,
        otp,
        'sos',
        body.callerName || 'Highway Emergency Patient',
        body.callerPhone || 'Emergency Line',
        body.highwayMarker || (lat !== null ? `GPS ${lat.toFixed(5)}, ${lng.toFixed(5)}` : 'Highway Emergency Location'),
        'Nearest Trauma & Emergency Hospital',
        'Nearest Trauma Center',
        null,
        'IMMEDIATE DISPATCH',
        0,
        ambulanceType,
        15,
        fare.subtotal,
        0,
        fare.finalFare,
        body.emergencyType || 'Highway Accident',
        nearest ? nearest.ambulance.id : null,
        nearest ? nearest.ambulance.driver_name : 'Highway Dispatch',
        nearest ? nearest.ambulance.driver_phone : '+911080000108',
        nearest ? nearest.ambulance.vehicle_number : 'PENDING',
        null,
        1,
        'driver_en_route',
        `Linked SOS ${alertCode} (${body.source || 'online_app'})`,
        now,
        standby ? standby.ambulance.id : null,
        standby ? standby.ambulance.vehicle_number : 'CENTRAL-STANDBY',
        standby ? standby.ambulance.driver_name : 'Highway Reserve Crew',
        standby ? standby.ambulance.driver_phone : '+911080000108',
        standby ? standby.etaMinutes : 14,
        1,
        0
      ]
    );

    const createdSos = await db.get('SELECT * FROM sos_alerts WHERE id = ?', [id]);
    const createdBooking = await db.get('SELECT * FROM bookings WHERE id = ?', [bookingId]);
    await logAudit('patient', 'SOS_DISPATCHED', 'sos_alerts', id, `SOS ${alertCode} dispatched ${createdSos.assigned_vehicle} + Standby ${createdBooking.standby_vehicle}.`);

    return sendJson(res, 201, {
      sos: createdSos,
      booking: createdBooking,
      message: `Ambulance ${createdSos.assigned_vehicle} dispatched. ETA ~${createdSos.eta_minutes} mins.`
    });
  }

  if (method === 'PATCH' && pathname.startsWith('/api/sos/')) {
    const id = pathname.split('/')[3];
    const body = await readBody(req);
    const status = body.status || 'resolved';
    await db.run('UPDATE sos_alerts SET status = ? WHERE id = ?', [status, id]);
    const updated = await db.get('SELECT * FROM sos_alerts WHERE id = ?', [id]);
    if (!updated) return sendJson(res, 404, { error: 'SOS alert not found' });
    await logAudit('admin', 'SOS_STATUS_UPDATED', 'sos_alerts', id, `SOS ${updated.alert_code} updated to ${status}.`);
    return sendJson(res, 200, { sos: updated });
  }

  // Bookings (Instant, Pre-Discharge Advance Booking, Anti-Union Pass)
  if (method === 'GET' && pathname === '/api/bookings') {
    const rows = await db.all('SELECT * FROM bookings ORDER BY created_at DESC LIMIT 40');
    return sendJson(res, 200, { bookings: rows });
  }

  if (method === 'POST' && pathname === '/api/bookings') {
    const body = await readBody(req);
    if (!body.patientName || !body.contactPhone || !body.pickupAddress || !body.dropAddress) {
      return sendJson(res, 400, { error: 'Patient name, phone, pickup, and drop address are required.' });
    }

    const ambulanceType = body.ambulanceType || 'ALS';
    const distanceKm = Number(body.distanceKm) || 15;
    const isNight = Boolean(body.isNight);
    const fare = calculateFare({ ambulanceType, distanceKm, isNight, isReturnLeg: false });
    const nearest = await findNearestAmbulance(body.lat, body.lng, ambulanceType);
    const now = new Date().toISOString();
    const id = `bk-${crypto.randomUUID().slice(0, 8)}`;
    const bookingCode = generateCode('RC');
    const otp = generateOtp();

    const bookingType = body.bookingType || 'pre_discharge';
    const status = bookingType === 'pre_discharge' ? 'scheduled' : 'confirmed';

    await db.run(
      `INSERT INTO bookings (
        id, booking_code, otp, booking_type, patient_name, contact_phone,
        pickup_address, drop_address, hospital_name, ward_bed, scheduled_time,
        grace_minutes, ambulance_type, distance_km, estimated_fare, discount_amount,
        final_fare, patient_needs, ambulance_id, driver_name, driver_phone,
        vehicle_number, return_leg_id, union_pass_verified, status, notes, created_at,
        patient_age, patient_gender, blood_group, emergency_contact, medical_condition,
        standby_ambulance_id, standby_vehicle, standby_driver, standby_phone, standby_eta_minutes,
        commitment_locked, handover_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        bookingCode,
        otp,
        bookingType,
        body.patientName.trim(),
        body.contactPhone.trim(),
        body.pickupAddress.trim(),
        body.dropAddress.trim(),
        body.hospitalName ? body.hospitalName.trim() : null,
        body.wardBed ? body.wardBed.trim() : null,
        body.scheduledTime || 'Immediate',
        Number(body.graceMinutes) || 45,
        ambulanceType,
        fare.distanceKm,
        fare.subtotal,
        0,
        fare.finalFare,
        body.patientNeeds || 'Standard Stretcher',
        nearest ? nearest.ambulance.id : null,
        nearest ? nearest.ambulance.driver_name : 'Assigned Partner Driver',
        nearest ? nearest.ambulance.driver_phone : '+919829011401',
        nearest ? nearest.ambulance.vehicle_number : 'RJ-14-EM-4401',
        null,
        1,
        status,
        body.notes || '',
        now,
        body.patientAge ? Number(body.patientAge) : null,
        body.patientGender || null,
        body.bloodGroup || null,
        body.emergencyContact || null,
        body.medicalCondition || null,
        null, null, null, null, null,
        0,
        0
      ]
    );

    const combinedText = `${body.pickupAddress} ${body.dropAddress}`.toLowerCase();
    const openLegs = await db.all("SELECT * FROM return_legs WHERE status = 'open'");
    const matchingReturnLegs = openLegs.filter((leg) =>
      combinedText.includes(leg.from_city.toLowerCase()) ||
      combinedText.includes(leg.to_city.toLowerCase())
    );

    const created = await db.get('SELECT * FROM bookings WHERE id = ?', [id]);
    await logAudit('patient', 'BOOKING_CREATED', 'bookings', id, `Booking ${bookingCode} (${ambulanceType}, ₹${fare.finalFare}) created for ${created.patient_name}.`);
    return sendJson(res, 201, {
      booking: created,
      matchingReturnLegs,
      message: `Booking ${bookingCode} confirmed with Anti-Union Customer Pass (OTP ${otp}).`
    });
  }

  if (method === 'POST' && pathname.match(/^\/api\/bookings\/[^/]+\/accept$/)) {
    const id = pathname.split('/')[3];
    const body = await readBody(req);
    const existing = await db.get('SELECT * FROM bookings WHERE id = ?', [id]);
    if (!existing) return sendJson(res, 404, { error: 'Booking not found' });

    const primaryRef = body.ambulanceId || body.vehicleNumber || existing.ambulance_id;
    const standby = await findStandbyAmbulance(primaryRef, existing.ambulance_type);

    await db.run(
      `UPDATE bookings
       SET status = 'driver_en_route',
           commitment_locked = 1,
           ambulance_id = COALESCE(?, ambulance_id),
           driver_name = COALESCE(?, driver_name),
           driver_phone = COALESCE(?, driver_phone),
           vehicle_number = COALESCE(?, vehicle_number),
           standby_ambulance_id = ?,
           standby_vehicle = ?,
           standby_driver = ?,
           standby_phone = ?,
           standby_eta_minutes = ?
       WHERE id = ?`,
      [
        body.ambulanceId || null,
        body.driverName || null,
        body.driverPhone || null,
        body.vehicleNumber || null,
        standby ? standby.ambulance.id : null,
        standby ? standby.ambulance.vehicle_number : 'CENTRAL-STANDBY',
        standby ? standby.ambulance.driver_name : 'Reserve Highway Crew',
        standby ? standby.ambulance.driver_phone : '+911080000108',
        standby ? standby.etaMinutes : 14,
        id
      ]
    );

    const updated = await db.get('SELECT * FROM bookings WHERE id = ?', [id]);
    await logAudit('driver', 'BOOKING_ACCEPTED_LOCKED', 'bookings', id, `Driver ${updated.driver_name} accepted ${updated.booking_code} (Zero-Cancel Locked, Standby ${updated.standby_vehicle}).`);
    return sendJson(res, 200, {
      booking: updated,
      message: `Booking ${updated.booking_code} accepted & locked (Zero-Cancel Life-Safety Commitment). Standby Backup ${updated.standby_vehicle} pre-assigned.`
    });
  }

  // Emergency Standby Handover (Breakdown / Accident / Roadblock — NEVER treated as misconduct)
  if (method === 'POST' && pathname.match(/^\/api\/bookings\/[^/]+\/standby-handover$/)) {
    const id = pathname.split('/')[3];
    const body = await readBody(req);
    const existing = await db.get('SELECT * FROM bookings WHERE id = ?', [id]);
    if (!existing) return sendJson(res, 404, { error: 'Booking not found' });

    const reason = body.reason || 'vehicle_breakdown';
    const promoted = existing.standby_ambulance_id
      ? await db.get('SELECT * FROM ambulances WHERE id = ?', [existing.standby_ambulance_id])
      : null;
    const fallbackObj = promoted ? null : await findStandbyAmbulance(existing.vehicle_number, existing.ambulance_type);
    const fallback = promoted || (fallbackObj ? fallbackObj.ambulance : null);

    const toVehicle = fallback ? fallback.vehicle_number : 'CENTRAL-STANDBY-01';
    const toDriver = fallback ? fallback.driver_name : 'Reserve Highway Crew';
    const toPhone = fallback ? fallback.driver_phone : '+911080000108';
    const toId = fallback ? fallback.id : null;

    const nextStandby = await findStandbyAmbulance(toId || toVehicle, existing.ambulance_type);
    const now = new Date().toISOString();
    const handoverId = `ho-${crypto.randomUUID().slice(0, 8)}`;

    await db.run(
      `INSERT INTO standby_handovers (
        id, booking_id, booking_code, from_vehicle, from_driver,
        to_vehicle, to_driver, reason, misconduct_flag, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        handoverId,
        existing.id,
        existing.booking_code,
        existing.vehicle_number || 'PRIMARY',
        existing.driver_name || 'Primary Driver',
        toVehicle,
        toDriver,
        reason,
        body.notes || 'Genuine en-route emergency reported. Standby ambulance promoted immediately — zero misconduct penalty.',
        now
      ]
    );

    await db.run(
      `UPDATE bookings
       SET ambulance_id = ?,
           vehicle_number = ?,
           driver_name = ?,
           driver_phone = ?,
           standby_ambulance_id = ?,
           standby_vehicle = ?,
           standby_driver = ?,
           standby_phone = ?,
           standby_eta_minutes = ?,
           status = 'driver_en_route',
           commitment_locked = 1,
           handover_count = COALESCE(handover_count, 0) + 1
       WHERE id = ?`,
      [
        toId,
        toVehicle,
        toDriver,
        toPhone,
        nextStandby ? nextStandby.ambulance.id : null,
        nextStandby ? nextStandby.ambulance.vehicle_number : 'CENTRAL-STANDBY',
        nextStandby ? nextStandby.ambulance.driver_name : 'Reserve Highway Crew',
        nextStandby ? nextStandby.ambulance.driver_phone : '+911080000108',
        nextStandby ? nextStandby.etaMinutes : 15,
        id
      ]
    );

    const updated = await db.get('SELECT * FROM bookings WHERE id = ?', [id]);
    const handover = await db.get('SELECT * FROM standby_handovers WHERE id = ?', [handoverId]);
    await logAudit('driver', 'STANDBY_HANDOVER', 'standby_handovers', handoverId, `Life-safety handover ${existing.vehicle_number} -> ${toVehicle} for ${existing.booking_code} (0 misconduct).`);
    return sendJson(res, 200, {
      booking: updated,
      handover,
      message: `Standby Ambulance ${toVehicle} (${toDriver}) promoted immediately! Logged as Life-Safety Continuity (NOT driver misconduct).`
    });
  }

  if (method === 'POST' && pathname.match(/^\/api\/bookings\/[^/]+\/reject$/)) {
    const id = pathname.split('/')[3];
    const existing = await db.get('SELECT * FROM bookings WHERE id = ?', [id]);
    if (!existing) return sendJson(res, 404, { error: 'Booking not found' });
    const next = await findNearestAmbulance(null, null, existing.ambulance_type);
    await db.run(
      `UPDATE bookings
       SET status = 'scheduled',
           notes = COALESCE(notes, '') || ' [Reassigned after driver reject]'
       WHERE id = ?`,
      [id]
    );
    const updated = await db.get('SELECT * FROM bookings WHERE id = ?', [id]);
    return sendJson(res, 200, {
      booking: updated,
      reassignedTo: next ? next.ambulance.vehicle_number : null,
      message: `Booking ${updated.booking_code} rejected and routed to next nearest ambulance.`
    });
  }

  // Driver Registration & Document Verification (KYC)
  if (method === 'POST' && pathname === '/api/drivers/register') {
    const body = await readBody(req);
    if (!body.driverName || !body.phone || !body.vehicleNumber) {
      return sendJson(res, 400, { error: 'Driver name, phone, and vehicle number are required.' });
    }
    const now = new Date().toISOString();
    const id = `drv-${crypto.randomUUID().slice(0, 8)}`;
    const veh = body.vehicleNumber.trim().toUpperCase();

    try {
      await db.run(
        `INSERT INTO driver_applications (
          id, ambulance_id, driver_name, phone, vehicle_number, ambulance_type,
          city, corridor, verification_status, night_shift_ready, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id, null, body.driverName.trim(), body.phone.trim(), veh,
          body.ambulanceType || 'ALS', body.city || 'Jaipur',
          body.corridor || 'Jaipur City & NH-48 Highway Corridor', 'pending',
          body.nightShiftReady === false ? 0 : 1, now
        ]
      );
    } catch {
      return sendJson(res, 409, { error: 'A driver with this vehicle number is already registered.' });
    }

    const requiredDocs = [
      ['driving_license', 'Commercial Driving License (DL)'],
      ['vehicle_rc', 'Ambulance Registration Certificate (RC)'],
      ['medical_fitness_cert', 'Oxygen & Medical Equipment Fitness Cert'],
      ['commercial_insurance', 'Commercial Ambulance Insurance'],
      ['police_verification', 'Police Clearance / Background Check']
    ];
    for (const [docType, docLabel] of requiredDocs) {
      await db.run(
        `INSERT INTO driver_documents (id, driver_id, doc_type, doc_label, doc_number, status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [`doc-${crypto.randomUUID().slice(0, 8)}`, id, docType, docLabel, '', 'missing', now]
      );
    }

    const created = await db.get('SELECT * FROM driver_applications WHERE id = ?', [id]);
    const docs = await db.all('SELECT * FROM driver_documents WHERE driver_id = ?', [id]);
    await logAudit('driver', 'DRIVER_REGISTERED', 'driver_applications', id, `Driver ${created.driver_name} (${veh}) registered in ${created.city}.`);
    return sendJson(res, 201, {
      driver: created,
      documents: docs,
      message: 'Driver registered! Upload the 5 required documents to complete verification.'
    });
  }

  if (method === 'POST' && pathname.match(/^\/api\/drivers\/[^/]+\/documents$/)) {
    const driverId = pathname.split('/')[3];
    const body = await readBody(req);
    if (!body.docType || !body.docNumber) {
      return sendJson(res, 400, { error: 'Document type and number are required.' });
    }
    const now = new Date().toISOString();
    await db.run(
      `UPDATE driver_documents
       SET doc_number = ?, status = 'submitted', updated_at = ?
       WHERE driver_id = ? AND doc_type = ?`,
      [body.docNumber.trim(), now, driverId, body.docType]
    );

    const remaining = await db.count('driver_documents', "driver_id = ? AND status = 'missing'", [driverId]);
    if (remaining === 0) {
      await db.run("UPDATE driver_applications SET verification_status = 'under_review' WHERE id = ?", [driverId]);
    }
    const docs = await db.all('SELECT * FROM driver_documents WHERE driver_id = ?', [driverId]);
    return sendJson(res, 200, { documents: docs, message: 'Document submitted for verification.' });
  }

  if (method === 'PATCH' && pathname.match(/^\/api\/drivers\/[^/]+\/verify$/)) {
    const driverId = pathname.split('/')[3];
    const drv = await db.get('SELECT * FROM driver_applications WHERE id = ?', [driverId]);
    if (!drv) return sendJson(res, 404, { error: 'Driver application not found' });

    const now = new Date().toISOString();
    await db.run(
      "UPDATE driver_documents SET status = 'verified', doc_number = CASE WHEN doc_number = '' THEN 'VERIFIED-KYC' ELSE doc_number END, updated_at = ? WHERE driver_id = ?",
      [now, driverId]
    );

    let ambId = drv.ambulance_id;
    if (!ambId) {
      const existingAmb = await db.get('SELECT * FROM ambulances WHERE vehicle_number = ?', [drv.vehicle_number]);
      if (existingAmb) {
        ambId = existingAmb.id;
      } else {
        ambId = `amb-${crypto.randomUUID().slice(0, 6)}`;
        const fare = calculateFare({ ambulanceType: drv.ambulance_type, distanceKm: 10, isNight: false, isReturnLeg: false });
        const cityRow = await db.get('SELECT lat, lng FROM cities WHERE LOWER(name) = LOWER(?)', [drv.city || 'Jaipur']);
        const lat = cityRow ? cityRow.lat : 26.9124;
        const lng = cityRow ? cityRow.lng : 75.7873;
        await db.run(
          `INSERT INTO ambulances (
            id, vehicle_number, driver_name, driver_phone, ambulance_type,
            city, corridor, lat, lng, night_shift, status, rating, base_fare, per_km, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            ambId, drv.vehicle_number, drv.driver_name, drv.phone, drv.ambulance_type,
            drv.city || 'Jaipur', drv.corridor, lat, lng, drv.night_shift_ready, 'available',
            4.9, fare.baseFare, fare.perKm, now
          ]
        );
      }
    }

    await db.run("UPDATE driver_applications SET verification_status = 'verified', ambulance_id = ? WHERE id = ?", [ambId, driverId]);
    const updated = await db.get('SELECT * FROM driver_applications WHERE id = ?', [driverId]);
    await logAudit('admin', 'DRIVER_KYC_VERIFIED', 'driver_applications', driverId, `Verified driver ${drv.driver_name} (${drv.vehicle_number}) -> Live fleet ${ambId}.`);
    return sendJson(res, 200, { driver: updated, message: `${drv.driver_name} (${drv.vehicle_number}) is now KYC Verified and Online-ready!` });
  }

  if (method === 'PATCH' && pathname.startsWith('/api/bookings/')) {
    const id = pathname.split('/')[3];
    const body = await readBody(req);
    const allowed = ['scheduled', 'ready_for_pickup', 'driver_en_route', 'confirmed', 'completed', 'cancelled'];
    if (!allowed.includes(body.status)) {
      return sendJson(res, 400, { error: 'Invalid booking status' });
    }
    const existing = await db.get('SELECT * FROM bookings WHERE id = ?', [id]);
    if (!existing) return sendJson(res, 404, { error: 'Booking not found' });
    if (body.status === 'cancelled' && existing.commitment_locked === 1) {
      return sendJson(res, 403, {
        error: 'LIFE_SAFETY_LOCK: Accepted ambulance trips cannot be voluntarily cancelled. Use Standby Handover if facing a genuine breakdown or roadblock.'
      });
    }
    await db.run('UPDATE bookings SET status = ? WHERE id = ?', [body.status, id]);
    const updated = await db.get('SELECT * FROM bookings WHERE id = ?', [id]);
    return sendJson(res, 200, { booking: updated });
  }

  // Return-Trip / Empty-Leg Marketplace
  if (method === 'GET' && pathname === '/api/return-legs') {
    const q = (searchParams.get('q') || '').trim().toLowerCase();
    const type = (searchParams.get('type') || '').trim();
    let rows = await db.all("SELECT * FROM return_legs WHERE status = 'open' ORDER BY created_at DESC");
    if (q) {
      rows = rows.filter((r) =>
        `${r.from_city} ${r.to_city} ${r.highway_route} ${r.via_stops}`.toLowerCase().includes(q)
      );
    }
    if (type && type !== 'ALL') {
      rows = rows.filter((r) => r.ambulance_type === type);
    }
    return sendJson(res, 200, { returnLegs: rows });
  }

  if (method === 'POST' && pathname === '/api/return-legs') {
    const body = await readBody(req);
    if (!body.fromCity || !body.toCity || !body.driverName || !body.vehicleNumber) {
      return sendJson(res, 400, { error: 'From city, to city, driver name, and vehicle number are required.' });
    }
    const standardFare = Math.max(1200, Number(body.standardFare) || 6000);
    const returnFare = Math.max(600, Number(body.returnFare) || Math.round(standardFare * 0.55));
    const discountPercent = Math.max(10, Math.min(75, Math.round(((standardFare - returnFare) / standardFare) * 100)));
    const id = `ret-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO return_legs (
        id, ambulance_id, driver_name, driver_phone, vehicle_number, ambulance_type,
        from_city, to_city, highway_route, via_stops, departure_window,
        standard_fare, return_fare, discount_percent, status, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        body.ambulanceId || 'amb-custom',
        body.driverName.trim(),
        body.driverPhone || '+919829011401',
        body.vehicleNumber.trim().toUpperCase(),
        body.ambulanceType || 'ALS',
        body.fromCity.trim(),
        body.toCity.trim(),
        body.highwayRoute || `${body.fromCity.trim()}-${body.toCity.trim()} Highway`,
        body.viaStops || 'Direct highway corridor',
        body.departureWindow || 'Today, Flexible Window',
        standardFare,
        returnFare,
        discountPercent,
        'open',
        body.notes || 'Returning empty after outstation hospital drop. Direct customer booking welcome.',
        now
      ]
    );

    const created = await db.get('SELECT * FROM return_legs WHERE id = ?', [id]);
    await logAudit('driver', 'RETURN_LEG_PUBLISHED', 'return_legs', id, `Published empty return ${created.from_city} -> ${created.to_city} (${discountPercent}% off).`);
    return sendJson(res, 201, { returnLeg: created, message: 'Empty return leg published to patients on this corridor.' });
  }

  if (method === 'POST' && pathname.match(/^\/api\/return-legs\/[^/]+\/book$/)) {
    const legId = pathname.split('/')[3];
    const body = await readBody(req);
    const leg = await db.get('SELECT * FROM return_legs WHERE id = ?', [legId]);
    if (!leg) return sendJson(res, 404, { error: 'Return leg not found' });
    if (leg.status !== 'open') return sendJson(res, 409, { error: 'This return leg has already been booked.' });
    if (!body.patientName || !body.contactPhone) {
      return sendJson(res, 400, { error: 'Patient name and contact phone are required.' });
    }

    const now = new Date().toISOString();
    const bookingId = `bk-${crypto.randomUUID().slice(0, 8)}`;
    const bookingCode = generateCode('RT');
    const otp = generateOtp();
    const discountAmount = Math.max(0, leg.standard_fare - leg.return_fare);

    await db.run("UPDATE return_legs SET status = 'booked' WHERE id = ?", [legId]);
    await db.run(
      `INSERT INTO bookings (
        id, booking_code, otp, booking_type, patient_name, contact_phone,
        pickup_address, drop_address, hospital_name, ward_bed, scheduled_time,
        grace_minutes, ambulance_type, distance_km, estimated_fare, discount_amount,
        final_fare, patient_needs, ambulance_id, driver_name, driver_phone,
        vehicle_number, return_leg_id, union_pass_verified, status, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bookingId,
        bookingCode,
        otp,
        'return_leg',
        body.patientName.trim(),
        body.contactPhone.trim(),
        body.pickupAddress || `${leg.from_city} (Hospital / Pickup Point)`,
        body.dropAddress || `${leg.to_city}`,
        body.hospitalName || null,
        body.wardBed || null,
        leg.departure_window,
        60,
        leg.ambulance_type,
        150,
        leg.standard_fare,
        discountAmount,
        leg.return_fare,
        body.patientNeeds || 'Return-Leg Transfer',
        leg.ambulance_id,
        leg.driver_name,
        leg.driver_phone,
        leg.vehicle_number,
        leg.id,
        1,
        'confirmed',
        `Matched empty return leg on ${leg.highway_route}. Saved ₹${discountAmount}.`,
        now
      ]
    );

    const created = await db.get('SELECT * FROM bookings WHERE id = ?', [bookingId]);
    await logAudit('patient', 'RETURN_LEG_BOOKED', 'bookings', bookingId, `Booked return trip ${bookingCode} (${leg.from_city}->${leg.to_city}, saved ₹${discountAmount}).`);
    return sendJson(res, 201, {
      booking: created,
      message: `Return trip reserved! You saved ₹${discountAmount} (${leg.discount_percent}% off).`
    });
  }

  // Fleet / Driver Duty Status Toggle
  if (method === 'PATCH' && pathname.startsWith('/api/ambulances/')) {
    const ambId = pathname.split('/')[3];
    const body = await readBody(req);
    const existing = await db.get('SELECT * FROM ambulances WHERE id = ?', [ambId]);
    if (!existing) return sendJson(res, 404, { error: 'Ambulance not found' });

    const status = body.status || existing.status;
    const nightShift = typeof body.nightShift === 'boolean' ? (body.nightShift ? 1 : 0) : existing.night_shift;
    const corridor = body.corridor || existing.corridor;

    await db.run(
      'UPDATE ambulances SET status = ?, night_shift = ?, corridor = ?, updated_at = ? WHERE id = ?',
      [status, nightShift, corridor, new Date().toISOString(), ambId]
    );

    const updated = await db.get('SELECT * FROM ambulances WHERE id = ?', [ambId]);
    return sendJson(res, 200, { ambulance: updated });
  }

  // Medical Equipment Rental Marketplace
  if (method === 'GET' && pathname === '/api/equipment') {
    const items = await db.all('SELECT * FROM equipment_catalog ORDER BY category, daily_rate');
    const rentals = await db.all('SELECT * FROM equipment_rentals ORDER BY created_at DESC LIMIT 30');
    return sendJson(res, 200, { equipment: items, rentals });
  }

  if (method === 'POST' && pathname === '/api/equipment/rent') {
    const body = await readBody(req);
    const item = await db.get('SELECT * FROM equipment_catalog WHERE id = ?', [body.equipmentId]);
    if (!item) return sendJson(res, 404, { error: 'Equipment item not found' });
    const qty = Math.max(1, Number(body.quantity) || 1);
    if (item.available_units < qty) {
      return sendJson(res, 409, { error: 'Requested quantity exceeds available stock.' });
    }
    if (!body.customerName || !body.customerPhone || !body.deliveryAddress) {
      return sendJson(res, 400, { error: 'Customer name, phone, and delivery address are required.' });
    }

    const days = Math.max(1, Number(body.durationDays) || 7);
    const fullWeeks = Math.floor(days / 7);
    const remDays = days % 7;
    const rentalCost = (fullWeeks * item.weekly_rate + remDays * item.daily_rate) * qty;
    const depositAmount = item.deposit * qty;
    const totalPayable = rentalCost + depositAmount;

    const id = `rent-${crypto.randomUUID().slice(0, 8)}`;
    const rentalCode = generateCode('EQ');
    const now = new Date().toISOString();

    await db.run('UPDATE equipment_catalog SET available_units = available_units - ? WHERE id = ?', [qty, item.id]);
    await db.run(
      `INSERT INTO equipment_rentals (
        id, rental_code, equipment_id, equipment_name, customer_name, customer_phone,
        delivery_address, duration_days, quantity, bundle_with_discharge, linked_booking_code,
        rental_cost, deposit_amount, total_payable, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        rentalCode,
        item.id,
        item.name,
        body.customerName.trim(),
        body.customerPhone.trim(),
        body.deliveryAddress.trim(),
        days,
        qty,
        body.bundleWithDischarge ? 1 : 0,
        body.linkedBookingCode || null,
        rentalCost,
        depositAmount,
        totalPayable,
        'confirmed',
        now
      ]
    );

    const created = await db.get('SELECT * FROM equipment_rentals WHERE id = ?', [id]);
    await logAudit('patient', 'EQUIPMENT_RENTED', 'equipment_rentals', id, `Rented ${item.name} (${rentalCode}, ₹${totalPayable}).`);
    return sendJson(res, 201, {
      rental: created,
      message: `Equipment order ${rentalCode} confirmed! Delivery ETA: ${item.delivery_eta}.`
    });
  }

  if (method === 'PATCH' && pathname.startsWith('/api/equipment/rentals/')) {
    const id = pathname.split('/')[4];
    const body = await readBody(req);
    const rental = await db.get('SELECT * FROM equipment_rentals WHERE id = ?', [id]);
    if (!rental) return sendJson(res, 404, { error: 'Rental not found' });

    const nextStatus = body.status || 'out_for_delivery';
    if (nextStatus === 'returned' && rental.status !== 'returned') {
      await db.run('UPDATE equipment_catalog SET available_units = available_units + ? WHERE id = ?', [rental.quantity, rental.equipment_id]);
    }
    await db.run('UPDATE equipment_rentals SET status = ? WHERE id = ?', [nextStatus, id]);
    const updated = await db.get('SELECT * FROM equipment_rentals WHERE id = ?', [id]);
    await logAudit('admin', 'RENTAL_STATUS_UPDATED', 'equipment_rentals', id, `Rental ${rental.rental_code} -> ${nextStatus}.`);
    return sendJson(res, 200, { rental: updated });
  }

  return sendJson(res, 404, { error: 'API route not found' });
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS_HEADERS);
      res.end();
      return;
    }
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (parsedUrl.pathname.startsWith('/api/')) {
      return await handleApi(req, res, parsedUrl);
    }
    serveStatic(req, res, parsedUrl.pathname);
  } catch (err) {
    console.error('[RapidCare Server Error]', err);
    sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

function startServerKeepAliveLoop() {
  const localPingUrl = `http://127.0.0.1:${PORT}/api/ping`;
  const externalUrl = (process.env.KEEPALIVE_URL || process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
  const localIntervalMs = Math.max(5000, Number(process.env.LOCAL_PING_MS) || 5000);

  // 1. Every 5 seconds: lightweight internal keep-alive ping
  setInterval(() => {
    const req = http.get(localPingUrl, { timeout: 3000 }, (r) => { r.resume(); });
    req.on('error', () => {});
    req.on('timeout', () => req.destroy());
  }, localIntervalMs).unref();

  // 2. Cloud 24/7 Keep-Alive (Render.com / HTTPS): pings external URL every 60s so Free instance stays warm
  if (externalUrl && externalUrl.startsWith('http')) {
    const extIntervalMs = Math.max(5000, Number(process.env.CLOUD_PING_MS) || 60000);
    setInterval(() => {
      fetch(`${externalUrl}/api/ping`, { cache: 'no-store' }).catch(() => {});
    }, extIntervalMs).unref();
    console.log(`[KeepAlive 24/7] Cloud ping active -> ${externalUrl}/api/ping every ${extIntervalMs / 1000}s`);
  }
}

initDatabase()
  .then(() => {
    const storage = db.getStorageInfo();
    server.listen(PORT, HOST, () => {
      console.log(`SehatSetu 24/7 Server running at http://localhost:${PORT} [DB: ${storage.engine} — ${storage.provider}]`);
      startServerKeepAliveLoop();
    });
  })
  .catch((err) => {
    console.error('[SehatSetu Database Startup Error]', err);
    process.exit(1);
  });

process.on('uncaughtException', (err) => {
  console.error('[SehatSetu UncaughtException - kept alive]', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[SehatSetu UnhandledRejection - kept alive]', reason);
});
