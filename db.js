'use strict';

const crypto = require('node:crypto');
const { db } = require('./db-adapter');
const { JAIPUR_HOSPITALS, JAIPUR_LOCATIONS } = require('./jaipur-data');
const {
  RAJASTHAN_CITIES,
  ALL_RAJASTHAN_HOSPITALS,
  ALL_RAJASTHAN_LOCATIONS,
  REGIONAL_FLEET_SEED
} = require('./rajasthan-data');

const REAL_TYPE = db.engine === 'postgresql' ? 'DOUBLE PRECISION' : 'REAL';

const ALLOWED_TABLES = [
  'patient_accounts',
  'bookings',
  'sos_alerts',
  'hospital_discharge_records',
  'hospitals',
  'cities',
  'ambulances',
  'driver_applications',
  'driver_documents',
  'standby_handovers',
  'return_legs',
  'equipment_catalog',
  'equipment_rentals',
  'audit_logs'
];

async function initSchema() {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS ambulances (
      id TEXT PRIMARY KEY,
      vehicle_number TEXT NOT NULL UNIQUE,
      driver_name TEXT NOT NULL,
      driver_phone TEXT NOT NULL,
      ambulance_type TEXT NOT NULL,
      city TEXT NOT NULL,
      corridor TEXT NOT NULL,
      lat ${REAL_TYPE} NOT NULL,
      lng ${REAL_TYPE} NOT NULL,
      night_shift INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'available',
      rating ${REAL_TYPE} NOT NULL DEFAULT 4.8,
      base_fare INTEGER NOT NULL,
      per_km INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      booking_code TEXT NOT NULL UNIQUE,
      otp TEXT NOT NULL,
      booking_type TEXT NOT NULL,
      patient_name TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      pickup_address TEXT NOT NULL,
      drop_address TEXT NOT NULL,
      hospital_name TEXT,
      ward_bed TEXT,
      scheduled_time TEXT,
      grace_minutes INTEGER NOT NULL DEFAULT 45,
      ambulance_type TEXT NOT NULL,
      distance_km ${REAL_TYPE} NOT NULL,
      estimated_fare INTEGER NOT NULL,
      discount_amount INTEGER NOT NULL DEFAULT 0,
      final_fare INTEGER NOT NULL,
      patient_needs TEXT,
      ambulance_id TEXT,
      driver_name TEXT,
      driver_phone TEXT,
      vehicle_number TEXT,
      return_leg_id TEXT,
      union_pass_verified INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'confirmed',
      notes TEXT,
      created_at TEXT NOT NULL,
      standby_ambulance_id TEXT,
      standby_vehicle TEXT,
      standby_driver TEXT,
      standby_phone TEXT,
      standby_eta_minutes INTEGER,
      commitment_locked INTEGER NOT NULL DEFAULT 0,
      handover_count INTEGER NOT NULL DEFAULT 0,
      patient_age INTEGER,
      patient_gender TEXT,
      blood_group TEXT,
      emergency_contact TEXT,
      medical_condition TEXT
    );

    CREATE TABLE IF NOT EXISTS return_legs (
      id TEXT PRIMARY KEY,
      ambulance_id TEXT NOT NULL,
      driver_name TEXT NOT NULL,
      driver_phone TEXT NOT NULL,
      vehicle_number TEXT NOT NULL,
      ambulance_type TEXT NOT NULL,
      from_city TEXT NOT NULL,
      to_city TEXT NOT NULL,
      highway_route TEXT NOT NULL,
      via_stops TEXT NOT NULL,
      departure_window TEXT NOT NULL,
      standard_fare INTEGER NOT NULL,
      return_fare INTEGER NOT NULL,
      discount_percent INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sos_alerts (
      id TEXT PRIMARY KEY,
      alert_code TEXT NOT NULL UNIQUE,
      caller_name TEXT,
      caller_phone TEXT,
      emergency_type TEXT NOT NULL,
      highway_marker TEXT,
      lat ${REAL_TYPE},
      lng ${REAL_TYPE},
      ambulance_type TEXT NOT NULL DEFAULT 'ALS',
      source TEXT NOT NULL DEFAULT 'online_app',
      assigned_ambulance_id TEXT,
      assigned_vehicle TEXT,
      assigned_driver TEXT,
      assigned_phone TEXT,
      eta_minutes INTEGER,
      status TEXT NOT NULL DEFAULT 'dispatched',
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS equipment_catalog (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      daily_rate INTEGER NOT NULL,
      weekly_rate INTEGER NOT NULL,
      deposit INTEGER NOT NULL,
      available_units INTEGER NOT NULL,
      delivery_eta TEXT NOT NULL,
      image_icon TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS equipment_rentals (
      id TEXT PRIMARY KEY,
      rental_code TEXT NOT NULL UNIQUE,
      equipment_id TEXT NOT NULL,
      equipment_name TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      duration_days INTEGER NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      bundle_with_discharge INTEGER NOT NULL DEFAULT 0,
      linked_booking_code TEXT,
      rental_cost INTEGER NOT NULL,
      deposit_amount INTEGER NOT NULL,
      total_payable INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS driver_applications (
      id TEXT PRIMARY KEY,
      ambulance_id TEXT,
      driver_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      vehicle_number TEXT NOT NULL UNIQUE,
      ambulance_type TEXT NOT NULL,
      city TEXT NOT NULL,
      corridor TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'pending',
      night_shift_ready INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS driver_documents (
      id TEXT PRIMARY KEY,
      driver_id TEXT NOT NULL,
      doc_type TEXT NOT NULL,
      doc_label TEXT NOT NULL,
      doc_number TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'missing',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS standby_handovers (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL,
      booking_code TEXT NOT NULL,
      from_vehicle TEXT NOT NULL,
      from_driver TEXT NOT NULL,
      to_vehicle TEXT NOT NULL,
      to_driver TEXT NOT NULL,
      reason TEXT NOT NULL,
      misconduct_flag INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cities (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      rto_code TEXT NOT NULL,
      lat ${REAL_TYPE} NOT NULL,
      lng ${REAL_TYPE} NOT NULL,
      is_pilot INTEGER NOT NULL DEFAULT 0,
      is_enabled INTEGER NOT NULL DEFAULT 0,
      highway_corridors TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS hospitals (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Multi-Specialty',
      city TEXT NOT NULL,
      area TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL,
      lat ${REAL_TYPE} NOT NULL,
      lng ${REAL_TYPE} NOT NULL,
      emergency_phone TEXT NOT NULL,
      trauma_ready INTEGER NOT NULL DEFAULT 1,
      staff_pin TEXT NOT NULL DEFAULT '1234'
    );

    CREATE TABLE IF NOT EXISTS hospital_discharge_records (
      id TEXT PRIMARY KEY,
      discharge_code TEXT NOT NULL UNIQUE,
      hospital_id TEXT NOT NULL,
      hospital_name TEXT NOT NULL,
      ipd_uhid_no TEXT NOT NULL,
      patient_name TEXT NOT NULL,
      patient_phone TEXT NOT NULL,
      ward_bed TEXT NOT NULL,
      ambulance_type TEXT NOT NULL,
      medical_transport_needs TEXT NOT NULL,
      clinical_discharge_notes TEXT,
      expected_discharge_window TEXT NOT NULL,
      destination_address TEXT NOT NULL,
      distance_km ${REAL_TYPE} NOT NULL DEFAULT 15,
      is_outstation INTEGER NOT NULL DEFAULT 0,
      billing_status TEXT NOT NULL DEFAULT 'pending',
      broadcast_to_nearby_drivers INTEGER NOT NULL DEFAULT 1,
      linked_booking_id TEXT,
      linked_booking_code TEXT,
      bundled_equipment_name TEXT,
      linked_rental_code TEXT,
      created_at TEXT NOT NULL,
      patient_age INTEGER,
      patient_gender TEXT,
      blood_group TEXT,
      attending_doctor TEXT
    );

    CREATE TABLE IF NOT EXISTS patient_accounts (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL UNIQUE,
      pin_hash TEXT NOT NULL,
      preferred_lang TEXT NOT NULL DEFAULT 'en',
      city TEXT NOT NULL DEFAULT 'Jaipur',
      blood_group TEXT,
      emergency_contact TEXT,
      created_at TEXT NOT NULL,
      last_login_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Migration-safe column additions for pre-existing databases
  const ensureCols = async (table, additions) => {
    const existing = await db.getTableColumns(table);
    for (const [col, def] of additions) {
      if (!existing.includes(col)) {
        await db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def};`);
      }
    }
  };

  await ensureCols('bookings', [
    ['standby_ambulance_id', 'TEXT'],
    ['standby_vehicle', 'TEXT'],
    ['standby_driver', 'TEXT'],
    ['standby_phone', 'TEXT'],
    ['standby_eta_minutes', 'INTEGER'],
    ['commitment_locked', 'INTEGER NOT NULL DEFAULT 0'],
    ['handover_count', 'INTEGER NOT NULL DEFAULT 0'],
    ['patient_age', 'INTEGER'],
    ['patient_gender', 'TEXT'],
    ['blood_group', 'TEXT'],
    ['emergency_contact', 'TEXT'],
    ['medical_condition', 'TEXT']
  ]);

  await ensureCols('hospital_discharge_records', [
    ['patient_age', 'INTEGER'],
    ['patient_gender', 'TEXT'],
    ['blood_group', 'TEXT'],
    ['attending_doctor', 'TEXT']
  ]);

  await ensureCols('hospitals', [
    ['category', "TEXT NOT NULL DEFAULT 'Multi-Specialty'"],
    ['area', "TEXT NOT NULL DEFAULT ''"],
    ['trauma_ready', 'INTEGER NOT NULL DEFAULT 1']
  ]);
}

async function seedDatabaseIfNeeded() {
  const now = new Date().toISOString();

  // 1. Seed 10 Rajasthan Cities (INSERT OR IGNORE preserves Admin ON/OFF toggles permanently!)
  for (const c of RAJASTHAN_CITIES) {
    await db.run(
      `INSERT OR IGNORE INTO cities (id, name, rto_code, lat, lng, is_pilot, is_enabled, highway_corridors)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [c.id, c.name, c.rto_code, c.lat, c.lng, c.is_pilot, c.is_enabled, c.highway_corridors]
    );
  }

  // 2. Seed all 74 Rajasthan Hospitals (INSERT OR IGNORE preserves Admin-added/edited hospitals across restarts!)
  for (const h of ALL_RAJASTHAN_HOSPITALS) {
    await db.run(
      `INSERT OR IGNORE INTO hospitals (
        id, code, name, category, city, area, address, lat, lng, emergency_phone, trauma_ready, staff_pin
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '1234')`,
      [h.id, h.code, h.name, h.category, h.city, h.area, h.address, h.lat, h.lng, h.emergency_phone, h.trauma_ready]
    );
  }

  // 3. Seed Equipment Catalog
  const eqCount = await db.count('equipment_catalog');
  if (eqCount === 0) {
    const equipment = [
      ['eq-1', '5L Medical Oxygen Concentrator', 'Respiratory', 'Continuous flow 1-5 LPM with 93%+ purity, nasal cannula & humidifier bottle included.', 350, 2100, 3000, 14, '2 hrs doorstep', 'oxygen'],
      ['eq-2', 'Portable Oxygen Cylinder (10L + Regulator)', 'Respiratory', 'Refilled medical-grade B-type cylinder with flowmeter, trolley, and mask for home/transit.', 220, 1300, 2000, 22, '90 mins express', 'cylinder'],
      ['eq-3', 'Semi-Fowler Motorized Hospital Bed', 'Patient Care', 'Remote-controlled backrest & knee elevation, side rails, IV pole & medical waterproof mattress.', 450, 2700, 4000, 8, 'Same-day setup', 'bed'],
      ['eq-4', 'Auto BiPAP / CPAP Machine', 'Respiratory', 'Dual-pressure respiratory support for COPD, sleep apnea & post-ICU discharge recovery.', 500, 3000, 4500, 6, '2 hrs + tech demo', 'bipap'],
      ['eq-5', '5-Para Vital Signs Patient Monitor', 'Monitoring', 'Tracks ECG, SpO2, NIBP, respiration & temperature with audible alert thresholds.', 400, 2400, 3500, 9, '2 hrs doorstep', 'monitor'],
      ['eq-6', 'Foldable Commode Wheelchair', 'Mobility', 'Lightweight steel-frame wheelchair with detachable footrests & safety brakes for discharge.', 150, 850, 1000, 19, '90 mins express', 'wheelchair'],
      ['eq-7', 'Medical Suction Machine (Dual Jar)', 'Airway Care', 'Portable electric mucus & airway suction apparatus with sterile tubing kit.', 200, 1200, 1500, 11, '2 hrs doorstep', 'suction'],
      ['eq-8', 'Anti-Bedsore Alternating Air Mattress', 'Patient Care', 'Bubble-cell pressure relief mattress with ultra-quiet pump for bedridden patients.', 140, 800, 800, 16, '2 hrs doorstep', 'mattress']
    ];
    for (const row of equipment) {
      await db.run(
        `INSERT OR IGNORE INTO equipment_catalog (
          id, name, category, description, daily_rate, weekly_rate, deposit, available_units, delivery_eta, image_icon
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        row
      );
    }
  }

  // 4. Seed Jaipur Pilot Fleet + Regional Rajasthan Fleet
  const jaipurFleet = [
    ['amb-jpr-1', 'RJ-14-EM-4401', 'Mahendra Singh Rathore', '+919829011401', 'ALS', 'Jaipur', 'SMS Hospital / JLN Marg & Tonk Road', 26.9041, 75.8148, 1, 'available', 4.9, 900, 26, now],
    ['amb-jpr-2', 'RJ-14-EM-8820', 'Lokesh Sharma', '+919829022820', 'ICU', 'Jaipur', 'NH-48 Jaipur-Ajmer Expressway (Bagru Toll)', 26.8141, 75.5453, 1, 'available', 4.9, 1400, 36, now],
    ['amb-jpr-3', 'RJ-14-EM-3109', 'Salim Khan', '+919829033109', 'ALS', 'Jaipur', 'NH-48 Jaipur-Delhi Highway (Chandwaji / NIMS)', 27.1850, 75.9510, 1, 'available', 4.8, 900, 26, now],
    ['amb-jpr-4', 'RJ-14-EM-7752', 'Devendra Choudhary', '+919829044752', 'BLS', 'Jaipur', 'NH-21 Jaipur-Agra Highway (Jagatpura / Bassi)', 26.8469, 75.8602, 1, 'returning_empty', 4.8, 600, 18, now],
    ['amb-jpr-5', 'RJ-14-EM-6614', 'Rameshwar Jat', '+919829055614', 'ICU', 'Jaipur', 'NH-52 Sikar Road (Vidyadhar Nagar / Chomu)', 26.9682, 75.7744, 1, 'available', 4.9, 1400, 36, now],
    ['amb-jpr-6', 'RJ-14-EM-5190', 'Harish Meena', '+919829066190', 'BLS', 'Jaipur', 'Sitapura / Pratap Nagar & Ring Road South', 26.7980, 75.8380, 1, 'returning_empty', 4.8, 600, 18, now],
    ['amb-jpr-7', 'RJ-14-EM-9034', 'Pawan Kumawat', '+919829077034', 'Neonatal', 'Jaipur', 'Vaishali Nagar / Mansarovar / Ajmer Road', 26.8850, 75.7520, 1, 'available', 5.0, 1600, 38, now]
  ];
  for (const a of jaipurFleet) {
    await db.run(
      `INSERT OR IGNORE INTO ambulances (
        id, vehicle_number, driver_name, driver_phone, ambulance_type,
        city, corridor, lat, lng, night_shift, status, rating, base_fare, per_km, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      a
    );
  }
  for (const a of REGIONAL_FLEET_SEED) {
    await db.run(
      `INSERT OR IGNORE INTO ambulances (
        id, vehicle_number, driver_name, driver_phone, ambulance_type,
        city, corridor, lat, lng, night_shift, status, rating, base_fare, per_km, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...a, now]
    );
  }

  // 5. Seed Outstation Return-Leg Deals
  const legsCount = await db.count('return_legs');
  if (legsCount === 0) {
    const legs = [
      ['ret-jpr-1', 'amb-jpr-3', 'Salim Khan', '+919829033109', 'RJ-14-EM-3109', 'ALS', 'Delhi', 'Jaipur', 'NH-48 Delhi-Jaipur Highway', 'Gurugram, Behror, Kotputli, Shahpura, Chandwaji', 'Today, 6:00 PM - 9:00 PM', 8600, 4800, 44, 'open', 'Dropping patient at AIIMS Delhi; returning empty to Jaipur SMS/Malviya Nagar.', now],
      ['ret-jpr-2', 'amb-jpr-2', 'Lokesh Sharma', '+919829022820', 'RJ-14-EM-8820', 'ICU', 'Ajmer', 'Jaipur', 'NH-48 Ajmer-Jaipur Expressway', 'Kishangarh, Dudu, Bagru, 200 Ft Bypass', 'Today, 5:00 PM - 8:00 PM', 5800, 3200, 45, 'open', 'Ventilator ICU ambulance returning from JLN Hospital Ajmer to Jaipur.', now],
      ['ret-jpr-3', 'amb-jpr-6', 'Harish Meena', '+919829066190', 'RJ-14-EM-5190', 'BLS', 'Kota', 'Jaipur', 'NH-52 Kota-Tonk-Jaipur Highway', 'Bundi, Deoli, Tonk, Niwai, Chaksu, Sitapura', 'Today, 7:00 PM - 10:00 PM', 7200, 3900, 46, 'open', 'Returning empty to Sitapura / Pratap Nagar Jaipur. Oxygen cylinder onboard.', now],
      ['ret-jpr-4', 'amb-jpr-5', 'Rameshwar Jat', '+919829055614', 'RJ-14-EM-6614', 'ICU', 'Sikar', 'Jaipur', 'NH-52 Sikar-Jaipur Highway', 'Reengus, Chomu, Harmada, Vidyadhar Nagar', 'Tomorrow, 9:00 AM - 12:00 PM', 4600, 2500, 46, 'open', 'Available for hospital discharge transfer along Sikar-Chomu-Jaipur corridor.', now],
      ['ret-jpr-5', 'amb-jpr-4', 'Devendra Choudhary', '+919829044752', 'RJ-14-EM-7752', 'BLS', 'Agra', 'Jaipur', 'NH-21 Agra-Dausa-Jaipur Highway', 'Bharatpur, Mahwa, Dausa, Bassi, Jagatpura', 'Today, 8:00 PM - 11:00 PM', 7400, 4100, 45, 'open', 'Night return trip via Dausa & Bassi directly into Jaipur.', now]
    ];
    for (const l of legs) {
      await db.run(
        `INSERT OR IGNORE INTO return_legs (
          id, ambulance_id, driver_name, driver_phone, vehicle_number, ambulance_type,
          from_city, to_city, highway_route, via_stops, departure_window,
          standard_fare, return_fare, discount_percent, status, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        l
      );
    }
  }

  // 6. Seed Default Verified Driver + 5 KYC Docs
  const drvCount = await db.count('driver_applications');
  if (drvCount === 0) {
    await db.run(
      `INSERT OR IGNORE INTO driver_applications (
        id, ambulance_id, driver_name, phone, vehicle_number, ambulance_type,
        city, corridor, verification_status, night_shift_ready, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['drv-1', 'amb-jpr-1', 'Mahendra Singh Rathore', '+919829011401', 'RJ-14-EM-4401', 'ALS', 'Jaipur', 'SMS Hospital / JLN Marg & Tonk Road', 'verified', 1, now]
    );
    const docs = [
      ['doc-1', 'drv-1', 'driving_license', 'Commercial Driving License (DL)', 'RJ14-20190044128', 'verified', now],
      ['doc-2', 'drv-1', 'vehicle_rc', 'Ambulance Registration Certificate (RC)', 'RJ-14-EM-4401', 'verified', now],
      ['doc-3', 'drv-1', 'medical_fitness_cert', 'Oxygen & Medical Equipment Fitness Cert', 'MED-FIT-2026-881', 'verified', now],
      ['doc-4', 'drv-1', 'commercial_insurance', 'Commercial Ambulance Insurance', 'INS-99402-2026', 'verified', now],
      ['doc-5', 'drv-1', 'police_verification', 'Police Clearance / Background Check', 'PV-JPR-7741', 'verified', now]
    ];
    for (const d of docs) {
      await db.run(
        `INSERT OR IGNORE INTO driver_documents (id, driver_id, doc_type, doc_label, doc_number, status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        d
      );
    }
  }

  // 7. Seed Initial Jaipur Bookings & Hospital Discharge Record
  const bkCount = await db.count('bookings');
  if (bkCount === 0) {
    const sampleBookings = [
      [
        'bk-demo-1', 'RC-26-4819', '649201', 'pre_discharge', 'Kailash Sharma', '+919829012345',
        'SMS Hospital (Sawai Man Singh Hospital), JLN Marg, Jaipur', 'Vaishali Nagar, Jaipur',
        'SMS Hospital (Sawai Man Singh Hospital)', 'Charak Bhawan, Ward 3B, Bed 14', 'Today, 4:30 PM',
        45, 'ALS', 9.8, 1174, 0, 1174, 'Stretcher + Low-Flow Oxygen',
        'amb-jpr-1', 'Mahendra Singh Rathore', '+919829011401', 'RJ-14-EM-4401',
        null, 1, 'scheduled', 'Pre-booked 3 hrs before discharge to avoid hospital stand waiting & bargaining.', now
      ],
      [
        'bk-hist-1', 'RT-26-4102', '384910', 'return_leg', 'Suresh Kulkarni', '+919822099111',
        'AIIMS / Fortis Delhi', 'Malviya Nagar, Jaipur', 'AIIMS Delhi', null, 'Yesterday, 6:15 PM',
        60, 'ALS', 268, 8600, 3800, 4800, 'Oxygen + Stretcher',
        'amb-jpr-1', 'Mahendra Singh Rathore', '+919829011401', 'RJ-14-EM-4401',
        null, 1, 'completed', 'Completed return-leg trip — avoided empty return.', now
      ],
      [
        'bk-hist-2', 'RC-26-4088', '519024', 'sos', 'Highway Trauma Patient', '+919820077654',
        'NH-48 Jaipur-Ajmer Expressway (Bagru Toll)', 'SMS Trauma Centre, Tonk Road, Jaipur', 'SMS Hospital', null, 'Night 2:10 AM',
        0, 'ALS', 24, 1650, 0, 1650, 'Night Highway Accident SOS',
        'amb-jpr-1', 'Mahendra Singh Rathore', '+919829011401', 'RJ-14-EM-4401',
        null, 1, 'completed', 'Night highway SOS completed safely.', now
      ]
    ];
    for (const b of sampleBookings) {
      await db.run(
        `INSERT OR IGNORE INTO bookings (
          id, booking_code, otp, booking_type, patient_name, contact_phone,
          pickup_address, drop_address, hospital_name, ward_bed, scheduled_time,
          grace_minutes, ambulance_type, distance_km, estimated_fare, discount_amount,
          final_fare, patient_needs, ambulance_id, driver_name, driver_phone,
          vehicle_number, return_leg_id, union_pass_verified, status, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        b
      );
    }
  }

  const disCount = await db.count('hospital_discharge_records');
  if (disCount === 0) {
    await db.run(
      `INSERT OR IGNORE INTO hospital_discharge_records (
        id, discharge_code, hospital_id, hospital_name, ipd_uhid_no, patient_name, patient_phone,
        ward_bed, ambulance_type, medical_transport_needs, clinical_discharge_notes,
        expected_discharge_window, destination_address, distance_km, is_outstation,
        billing_status, broadcast_to_nearby_drivers, linked_booking_id, linked_booking_code,
        bundled_equipment_name, linked_rental_code, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'dis-demo-1', 'DSC-26-1042', 'hosp-sms', 'SMS Hospital (Sawai Man Singh Hospital)', 'IPD-JPR-8821',
        'Kailash Sharma', '+919829012345', 'Charak Bhawan, Ward 3B, Bed 14', 'ALS',
        'Stretcher + Low-Flow Oxygen (2 LPM)', 'Post-angioplasty stable discharge; avoid stairs.',
        'Today, 4:30 PM', 'Vaishali Nagar, Jaipur', 9.8, 0,
        'pending', 1, 'bk-demo-1', 'RC-26-4819', '5L Medical Oxygen Concentrator', null, now
      ]
    );
  }

  // 8. Seed Initial Audit Log
  const auditCount = await db.count('audit_logs');
  if (auditCount === 0) {
    await logAudit('system', 'DB_INITIALIZED', 'database', db.engine, `SehatSetu 14-table database ready (${db.getStorageInfo().provider}).`);
  }
}

async function logAudit(actorRole, action, entityType, entityId, summary) {
  try {
    await db.run(
      `INSERT INTO audit_logs (id, actor_role, action, entity_type, entity_id, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        `aud-${crypto.randomUUID().slice(0, 8)}`,
        actorRole || 'system',
        action,
        entityType,
        entityId ? String(entityId) : null,
        summary,
        new Date().toISOString()
      ]
    );
  } catch {
    // Non-blocking audit logging
  }
}

async function getDatabaseStatus() {
  const counts = {};
  let totalRecords = 0;
  for (const tbl of ALLOWED_TABLES) {
    const c = await db.count(tbl);
    counts[tbl] = c;
    totalRecords += c;
  }
  return {
    ...db.getStorageInfo(),
    tableCount: ALLOWED_TABLES.length,
    totalRecords,
    tables: counts,
    checkedAt: new Date().toISOString()
  };
}

async function getTableRecords(tableName, limit = 100) {
  if (!ALLOWED_TABLES.includes(tableName)) {
    throw new Error(`Invalid table name: ${tableName}`);
  }
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 100));
  const cols = await db.getTableColumns(tableName);
  const orderCol = cols.includes('created_at')
    ? 'created_at DESC'
    : cols.includes('updated_at')
      ? 'updated_at DESC'
      : 'id DESC';
  const rows = await db.all(`SELECT * FROM ${tableName} ORDER BY ${orderCol} LIMIT ${safeLimit}`);
  const total = await db.count(tableName);
  return { table: tableName, total, returned: rows.length, columns: cols, rows };
}

async function exportAllTables() {
  const tables = {};
  for (const tbl of ALLOWED_TABLES) {
    tables[tbl] = await db.all(`SELECT * FROM ${tbl}`);
  }
  return {
    service: 'SehatSetu 24/7',
    exportedAt: new Date().toISOString(),
    storage: db.getStorageInfo(),
    tables
  };
}

async function initDatabase() {
  await initSchema();
  await seedDatabaseIfNeeded();
}

function generateCode(prefix) {
  const num = crypto.randomInt(1000, 9999);
  return `${prefix}-26-${num}`;
}

function generateOtp() {
  return String(crypto.randomInt(100000, 999999));
}

function calculateFare({ ambulanceType, distanceKm, isNight, isReturnLeg }) {
  const rates = {
    BLS: { base: 600, perKm: 20, label: 'Basic Life Support (Oxygen + Stretcher)' },
    ALS: { base: 900, perKm: 28, label: 'Advanced Life Support (Cardiac Monitor + Paramedic)' },
    ICU: { base: 1400, perKm: 38, label: 'Mobile ICU (Ventilator + Doctor/Nurse)' },
    Neonatal: { base: 1600, perKm: 40, label: 'Neonatal Incubator Ambulance' }
  };
  const tier = rates[ambulanceType] || rates.BLS;
  const km = Math.max(2, Number(distanceKm) || 10);
  const distanceCost = Math.round(km * tier.perKm);
  const nightCap = isNight ? 200 : 0;
  const subtotal = tier.base + distanceCost + nightCap;
  const discount = isReturnLeg ? Math.round(subtotal * 0.42) : 0;
  const finalFare = Math.max(400, subtotal - discount);

  return {
    ambulanceType: rates[ambulanceType] ? ambulanceType : 'BLS',
    tierLabel: tier.label,
    baseFare: tier.base,
    perKm: tier.perKm,
    distanceKm: km,
    distanceCost,
    nightAllowance: nightCap,
    subtotal,
    discount,
    finalFare
  };
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function detectNearestCity(lat, lng) {
  const cities = await db.all('SELECT * FROM cities ORDER BY is_pilot DESC, name ASC');
  if (!cities.length) return null;
  if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) {
    return cities.find((c) => c.is_pilot === 1) || cities[0];
  }
  let best = cities[0];
  let bestDist = haversineKm(lat, lng, best.lat, best.lng);
  for (let i = 1; i < cities.length; i++) {
    const d = haversineKm(lat, lng, cities[i].lat, cities[i].lng);
    if (d < bestDist) {
      best = cities[i];
      bestDist = d;
    }
  }
  return { ...best, distanceKm: Number(bestDist.toFixed(1)) };
}

async function findNearestAmbulance(lat, lng, preferredType) {
  const rows = await db.all("SELECT * FROM ambulances WHERE status != 'offline'");
  if (!rows.length) return null;

  const scored = rows.map((amb) => {
    const dist = (typeof lat === 'number' && typeof lng === 'number')
      ? haversineKm(lat, lng, amb.lat, amb.lng)
      : 6.5;
    const typeBonus = preferredType && amb.ambulance_type === preferredType ? 0 : 12;
    const availBonus = amb.status === 'available' ? 0 : 20;
    const nightBonus = amb.night_shift ? 0 : 10;
    return { amb, dist, score: dist + typeBonus + availBonus + nightBonus };
  });

  scored.sort((a, b) => a.score - b.score);
  const best = scored[0];
  const eta = Math.max(6, Math.min(28, Math.round((best.dist > 60 ? 11 : best.dist) * 1.4 + 4)));
  return { ambulance: best.amb, distanceKm: Number(best.dist.toFixed(1)), etaMinutes: eta };
}

async function findStandbyAmbulance(excludeIdOrVehicle, preferredType) {
  const rows = await db.all("SELECT * FROM ambulances WHERE status != 'offline'");
  const candidates = rows.filter(
    (a) => a.id !== excludeIdOrVehicle && a.vehicle_number !== excludeIdOrVehicle
  );
  if (!candidates.length) return null;
  candidates.sort((a, b) => {
    const aType = a.ambulance_type === preferredType ? 0 : 1;
    const bType = b.ambulance_type === preferredType ? 0 : 1;
    if (aType !== bType) return aType - bType;
    const aAvail = a.status === 'available' ? 0 : 1;
    const bAvail = b.status === 'available' ? 0 : 1;
    if (aAvail !== bAvail) return aAvail - bAvail;
    return b.night_shift - a.night_shift;
  });
  return { ambulance: candidates[0], etaMinutes: 12 };
}

module.exports = {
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
  JAIPUR_HOSPITALS,
  JAIPUR_LOCATIONS,
  ALL_RAJASTHAN_LOCATIONS
};
