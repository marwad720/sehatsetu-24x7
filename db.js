'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { JAIPUR_HOSPITALS, JAIPUR_LOCATIONS } = require('./jaipur-data');
const {
  RAJASTHAN_CITIES,
  ALL_RAJASTHAN_HOSPITALS,
  ALL_RAJASTHAN_LOCATIONS,
  REGIONAL_FLEET_SEED
} = require('./rajasthan-data');

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'rapidcare.db');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ambulances (
      id TEXT PRIMARY KEY,
      vehicle_number TEXT NOT NULL UNIQUE,
      driver_name TEXT NOT NULL,
      driver_phone TEXT NOT NULL,
      ambulance_type TEXT NOT NULL, -- BLS, ALS, ICU, Neonatal
      city TEXT NOT NULL,
      corridor TEXT NOT NULL,       -- Highway or local zone
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      night_shift INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'available', -- available, on_trip, returning_empty, offline
      rating REAL NOT NULL DEFAULT 4.8,
      base_fare INTEGER NOT NULL,
      per_km INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      booking_code TEXT NOT NULL UNIQUE,
      otp TEXT NOT NULL,
      booking_type TEXT NOT NULL,   -- instant, pre_discharge, return_leg, sos
      patient_name TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      pickup_address TEXT NOT NULL,
      drop_address TEXT NOT NULL,
      hospital_name TEXT,
      ward_bed TEXT,
      scheduled_time TEXT,
      grace_minutes INTEGER NOT NULL DEFAULT 45,
      ambulance_type TEXT NOT NULL,
      distance_km REAL NOT NULL,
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
      status TEXT NOT NULL DEFAULT 'confirmed', -- sos_active, scheduled, ready_for_pickup, driver_en_route, confirmed, completed, cancelled
      notes TEXT,
      created_at TEXT NOT NULL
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
      status TEXT NOT NULL DEFAULT 'open', -- open, booked, completed
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sos_alerts (
      id TEXT PRIMARY KEY,
      alert_code TEXT NOT NULL UNIQUE,
      caller_name TEXT,
      caller_phone TEXT,
      emergency_type TEXT NOT NULL, -- Highway Accident, Night Medical Emergency, Cardiac/Stroke, Trauma
      highway_marker TEXT,
      lat REAL,
      lng REAL,
      ambulance_type TEXT NOT NULL DEFAULT 'ALS',
      source TEXT NOT NULL DEFAULT 'online_app', -- online_app, offline_sync, sms_fallback
      assigned_ambulance_id TEXT,
      assigned_vehicle TEXT,
      assigned_driver TEXT,
      assigned_phone TEXT,
      eta_minutes INTEGER,
      status TEXT NOT NULL DEFAULT 'dispatched', -- dispatched, en_route, resolved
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
      status TEXT NOT NULL DEFAULT 'confirmed', -- confirmed, out_for_delivery, active, returned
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
      verification_status TEXT NOT NULL DEFAULT 'pending', -- pending, under_review, verified
      night_shift_ready INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS driver_documents (
      id TEXT PRIMARY KEY,
      driver_id TEXT NOT NULL,
      doc_type TEXT NOT NULL,
      doc_label TEXT NOT NULL,
      doc_number TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'missing', -- missing, submitted, verified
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
      misconduct_flag INTEGER NOT NULL DEFAULT 0, -- Genuine emergency handover is NEVER treated as misconduct
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cities (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      rto_code TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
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
      lat REAL NOT NULL,
      lng REAL NOT NULL,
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
      distance_km REAL NOT NULL DEFAULT 15,
      is_outstation INTEGER NOT NULL DEFAULT 0,
      billing_status TEXT NOT NULL DEFAULT 'pending', -- pending, cleared
      broadcast_to_nearby_drivers INTEGER NOT NULL DEFAULT 1,
      linked_booking_id TEXT,
      linked_booking_code TEXT,
      bundled_equipment_name TEXT,
      linked_rental_code TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // Migration-safe column additions for existing SQLite databases
  const cols = db.prepare('PRAGMA table_info(bookings)').all().map((c) => c.name);
  const additions = [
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
  ];
  for (const [col, def] of additions) {
    if (!cols.includes(col)) {
      db.exec(`ALTER TABLE bookings ADD COLUMN ${col} ${def};`);
    }
  }

  // Migration-safe extended patient fields on hospital_discharge_records
  const disCols = db.prepare('PRAGMA table_info(hospital_discharge_records)').all().map((c) => c.name);
  const disAdds = [
    ['patient_age', 'INTEGER'],
    ['patient_gender', 'TEXT'],
    ['blood_group', 'TEXT'],
    ['attending_doctor', 'TEXT']
  ];
  for (const [col, def] of disAdds) {
    if (!disCols.includes(col)) {
      db.exec(`ALTER TABLE hospital_discharge_records ADD COLUMN ${col} ${def};`);
    }
  }

  // Migration-safe column additions for hospitals table
  const hospCols = db.prepare('PRAGMA table_info(hospitals)').all().map((c) => c.name);
  const hospAdds = [
    ['category', "TEXT NOT NULL DEFAULT 'Multi-Specialty'"],
    ['area', "TEXT NOT NULL DEFAULT ''"],
    ['trauma_ready', 'INTEGER NOT NULL DEFAULT 1']
  ];
  for (const [col, def] of hospAdds) {
    if (!hospCols.includes(col)) {
      db.exec(`ALTER TABLE hospitals ADD COLUMN ${col} ${def};`);
    }
  }
}

function seedIfEmpty() {
  const count = db.prepare('SELECT COUNT(*) as c FROM ambulances').get().c;
  if (count > 0) return;

  const now = new Date().toISOString();

  const insertAmb = db.prepare(`
    INSERT INTO ambulances (
      id, vehicle_number, driver_name, driver_phone, ambulance_type,
      city, corridor, lat, lng, night_shift, status, rating, base_fare, per_km, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const ambulances = [
    ['amb-1', 'MH-12-EM-4401', 'Rajesh Pawar', '+919822011401', 'ALS', 'Pune', 'Mumbai-Pune Expressway (KM 42, Khalapur)', 18.8124, 73.2856, 1, 'available', 4.9, 900, 28, now],
    ['amb-2', 'MH-04-EM-8820', 'Suresh Jadhav', '+919820122820', 'ICU', 'Mumbai', 'NH-48 Western Express Highway (Thane)', 19.2183, 72.9781, 1, 'available', 4.9, 1400, 38, now],
    ['amb-3', 'GJ-05-EM-3109', 'Imran Shaikh', '+919825133109', 'BLS', 'Surat', 'NH-48 Surat-Bharuch Highway (Kamrej Toll)', 21.2695, 72.9571, 1, 'returning_empty', 4.8, 600, 20, now],
    ['amb-4', 'DL-01-EM-7752', 'Vikram Rana', '+919811044752', 'ALS', 'Delhi NCR', 'NH-44 Delhi-Panipat Highway (Murthal)', 29.0294, 77.0719, 1, 'available', 4.7, 900, 28, now],
    ['amb-5', 'KA-01-EM-6614', 'Manjunath K.', '+919845055614', 'ICU', 'Bengaluru', 'NH-44 Hosur-Electronic City Flyover', 12.8399, 77.6770, 1, 'returning_empty', 4.9, 1400, 38, now],
    ['amb-6', 'RJ-14-EM-5190', 'Mahendra Singh', '+919829066190', 'BLS', 'Jaipur', 'NH-48 Jaipur-Ajmer Expressway (Bagru)', 26.8141, 75.5453, 1, 'available', 4.8, 600, 20, now],
    ['amb-7', 'MH-14-EM-9034', 'Prakash Shinde', '+919823077034', 'Neonatal', 'Pune', 'Hinjewadi / Wakad Bypass (NH-48)', 18.5913, 73.7389, 1, 'available', 5.0, 1600, 40, now]
  ];

  for (const row of ambulances) {
    insertAmb.run(...row);
  }

  const insertReturn = db.prepare(`
    INSERT INTO return_legs (
      id, ambulance_id, driver_name, driver_phone, vehicle_number, ambulance_type,
      from_city, to_city, highway_route, via_stops, departure_window,
      standard_fare, return_fare, discount_percent, status, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const returnLegs = [
    [
      'ret-1', 'amb-1', 'Rajesh Pawar', '+919822011401', 'MH-12-EM-4401', 'ALS',
      'Mumbai', 'Pune', 'Mumbai-Pune Expressway', 'Navi Mumbai, Panvel, Lonavala, Wakad',
      'Today, 5:00 PM - 7:30 PM', 5800, 3200, 45, 'open',
      'Dropping cardiac patient at Kokilaben Hospital Mumbai. Returning empty to Pune with full oxygen & monitor.', now
    ],
    [
      'ret-2', 'amb-3', 'Imran Shaikh', '+919825133109', 'GJ-05-EM-3109', 'BLS',
      'Ahmedabad', 'Surat', 'NE-1 & NH-48 Corridor', 'Nadiad, Vadodara, Bharuch, Ankleshwar',
      'Today, 6:00 PM - 9:00 PM', 6400, 3500, 45, 'open',
      'Completed civil hospital transfer. Can pick up discharge patient from Ahmedabad or Vadodara en route.', now
    ],
    [
      'ret-3', 'amb-5', 'Manjunath K.', '+919845055614', 'KA-01-EM-6614', 'ICU',
      'Bengaluru', 'Mysuru', 'Bengaluru-Mysuru Expressway (NH-275)', 'Bidadi, Ramanagara, Mandya',
      'Tomorrow, 9:00 AM - 12:00 PM', 7200, 4100, 43, 'open',
      'Ventilator-equipped ICU ambulance returning to Mysuru. Ideal for hospital discharge with oxygen support.', now
    ],
    [
      'ret-4', 'amb-4', 'Vikram Rana', '+919811044752', 'DL-01-EM-7752', 'ALS',
      'Delhi', 'Jaipur', 'NH-48 Delhi-Jaipur Highway', 'Gurugram, Manesar, Behror, Kotputli',
      'Today, 8:00 PM - 11:00 PM', 8800, 4900, 44, 'open',
      'Night return trip available. Direct hospital-gate pickup with verified customer booking pass.', now
    ]
  ];

  for (const row of returnLegs) {
    insertReturn.run(...row);
  }

  const insertEquip = db.prepare(`
    INSERT INTO equipment_catalog (
      id, name, category, description, daily_rate, weekly_rate, deposit, available_units, delivery_eta, image_icon
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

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
    insertEquip.run(...row);
  }

  const insertBooking = db.prepare(`
    INSERT INTO bookings (
      id, booking_code, otp, booking_type, patient_name, contact_phone,
      pickup_address, drop_address, hospital_name, ward_bed, scheduled_time,
      grace_minutes, ambulance_type, distance_km, estimated_fare, discount_amount,
      final_fare, patient_needs, ambulance_id, driver_name, driver_phone,
      vehicle_number, return_leg_id, union_pass_verified, status, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertBooking.run(
    'bk-demo-1', 'RC-26-4819', '649201', 'pre_discharge', 'Asha Deshmukh', '+919820012345',
    'Ruby Hall Clinic, Sassoon Road, Pune', 'Baner Residency, Baner, Pune',
    'Ruby Hall Clinic', 'Ward 4B, Bed 12', 'Today, 4:30 PM',
    45, 'ALS', 14.5, 1306, 0, 1306, 'Stretcher + Low-flow Oxygen',
    'amb-1', 'Rajesh Pawar', '+919822011401', 'MH-12-EM-4401',
    null, 1, 'scheduled', 'Pre-booked 3 hrs before discharge to avoid hospital stand waiting & bargaining.', now
  );
}

function seedDriverAndEarningsData() {
  const now = new Date().toISOString();
  const hasDrv = db.prepare('SELECT COUNT(*) as c FROM driver_applications').get().c;
  if (hasDrv === 0) {
    db.prepare(`
      INSERT OR IGNORE INTO driver_applications (
        id, ambulance_id, driver_name, phone, vehicle_number, ambulance_type,
        city, corridor, verification_status, night_shift_ready, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'drv-1', 'amb-1', 'Rajesh Pawar', '+919822011401', 'MH-12-EM-4401', 'ALS',
      'Pune', 'Mumbai-Pune Expressway (KM 42, Khalapur)', 'verified', 1, now
    );

    const docs = [
      ['doc-1', 'drv-1', 'driving_license', 'Commercial Driving License (DL)', 'MH12-20190044128', 'verified', now],
      ['doc-2', 'drv-1', 'vehicle_rc', 'Ambulance Registration Certificate (RC)', 'MH-12-EM-4401', 'verified', now],
      ['doc-3', 'drv-1', 'medical_fitness_cert', 'Oxygen & Medical Equipment Fitness Cert', 'MED-FIT-2026-881', 'verified', now],
      ['doc-4', 'drv-1', 'commercial_insurance', 'Commercial Ambulance Insurance', 'INS-99402-2026', 'verified', now],
      ['doc-5', 'drv-1', 'police_verification', 'Police Clearance / Background Check', 'PV-PUNE-7741', 'verified', now]
    ];
    const insDoc = db.prepare(`
      INSERT OR IGNORE INTO driver_documents (id, driver_id, doc_type, doc_label, doc_number, status, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const d of docs) insDoc.run(...d);
  }

  // Ensure sample completed bookings exist for Driver Earnings & History
  const completedCount = db.prepare("SELECT COUNT(*) as c FROM bookings WHERE status = 'completed'").get().c;
  if (completedCount === 0) {
    const insBk = db.prepare(`
      INSERT OR IGNORE INTO bookings (
        id, booking_code, otp, booking_type, patient_name, contact_phone,
        pickup_address, drop_address, hospital_name, ward_bed, scheduled_time,
        grace_minutes, ambulance_type, distance_km, estimated_fare, discount_amount,
        final_fare, patient_needs, ambulance_id, driver_name, driver_phone,
        vehicle_number, return_leg_id, union_pass_verified, status, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insBk.run(
      'bk-hist-1', 'RT-26-4102', '384910', 'return_leg', 'Suresh Kulkarni', '+919822099111',
      'Kokilaben Hospital, Mumbai', 'Kothrud, Pune', 'Kokilaben Hospital', null, 'Yesterday, 6:15 PM',
      60, 'ALS', 152, 5800, 2600, 3200, 'Oxygen + Stretcher',
      'amb-1', 'Rajesh Pawar', '+919822011401', 'MH-12-EM-4401',
      null, 1, 'completed', 'Completed return-leg trip — avoided empty return.', now
    );
    insBk.run(
      'bk-hist-2', 'RC-26-4088', '519024', 'sos', 'Highway Trauma Patient', '+919820077654',
      'Mumbai-Pune Expressway KM 39', 'Lokmanya Trauma Hospital, Nigdi', 'Lokmanya Hospital', null, 'Night 2:10 AM',
      0, 'ALS', 24, 1650, 0, 1650, 'Night Highway Accident SOS',
      'amb-1', 'Rajesh Pawar', '+919822011401', 'MH-12-EM-4401',
      null, 1, 'completed', 'Night highway SOS completed safely.', now
    );
  }

  // Seed partner hospitals & sample discharge record
  const hospCount = db.prepare('SELECT COUNT(*) as c FROM hospitals').get().c;
  if (hospCount === 0) {
    const insHosp = db.prepare(`
      INSERT OR IGNORE INTO hospitals (id, code, name, city, address, lat, lng, emergency_phone, staff_pin)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insHosp.run('hosp-1', 'HOSP-PNQ-01', 'Ruby Hall Clinic', 'Pune', '40 Sassoon Road, Sangamvadi, Pune', 18.5335, 73.8765, '+912066455100', '1234');
    insHosp.run('hosp-2', 'HOSP-BOM-01', 'Kokilaben Ambani Hospital', 'Mumbai', 'Four Bungalows, Andheri West, Mumbai', 19.1310, 72.8251, '+912242696969', '1234');
    insHosp.run('hosp-3', 'HOSP-AMD-01', 'Apollo Hospitals', 'Ahmedabad', 'Bhat GIDC Estate, Ahmedabad Highway', 23.1095, 72.6258, '+917966701800', '1234');

    db.prepare(`
      INSERT OR IGNORE INTO hospital_discharge_records (
        id, discharge_code, hospital_id, hospital_name, ipd_uhid_no, patient_name, patient_phone,
        ward_bed, ambulance_type, medical_transport_needs, clinical_discharge_notes,
        expected_discharge_window, destination_address, distance_km, is_outstation,
        billing_status, broadcast_to_nearby_drivers, linked_booking_id, linked_booking_code,
        bundled_equipment_name, linked_rental_code, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'dis-demo-1', 'DSC-26-1042', 'hosp-1', 'Ruby Hall Clinic', 'IPD-2026-8821',
      'Asha Deshmukh', '+919820012345', 'Ward 4B, Bed 12', 'ALS',
      'Stretcher + Low-flow Oxygen (2 LPM)', 'Post-angioplasty stable discharge; avoid stairs.',
      'Today, 4:30 PM', 'Baner Residency, Baner, Pune', 14.5, 0,
      'pending', 1, 'bk-demo-1', 'RC-26-4819', '5L Medical Oxygen Concentrator', null, now
    );
  }
}

function seedJaipurEdition() {
  const now = new Date().toISOString();

  // Upsert all 30 Jaipur hospitals so existing databases get the full Jaipur catalog immediately
  const insHosp = db.prepare(`
    INSERT OR REPLACE INTO hospitals (
      id, code, name, category, city, area, address, lat, lng, emergency_phone, trauma_ready, staff_pin
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '1234')
  `);
  for (const h of JAIPUR_HOSPITALS) {
    insHosp.run(h.id, h.code, h.name, h.category, h.city, h.area, h.address, h.lat, h.lng, h.emergency_phone, h.trauma_ready);
  }

  // Remove old non-Jaipur sample hospitals if present
  db.prepare("DELETE FROM hospitals WHERE city != 'Jaipur'").run();

  // Ensure Jaipur RJ-14 night highway & city fleet is seeded
  const jaipurFleetCount = db.prepare("SELECT COUNT(*) as c FROM ambulances WHERE city = 'Jaipur'").get().c;
  if (jaipurFleetCount < 5) {
    db.prepare("DELETE FROM ambulances WHERE city != 'Jaipur'").run();
    const insAmb = db.prepare(`
      INSERT OR REPLACE INTO ambulances (
        id, vehicle_number, driver_name, driver_phone, ambulance_type,
        city, corridor, lat, lng, night_shift, status, rating, base_fare, per_km, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const jaipurFleet = [
      ['amb-jpr-1', 'RJ-14-EM-4401', 'Mahendra Singh Rathore', '+919829011401', 'ALS', 'Jaipur', 'SMS Hospital / JLN Marg & Tonk Road', 26.9041, 75.8148, 1, 'available', 4.9, 900, 26, now],
      ['amb-jpr-2', 'RJ-14-EM-8820', 'Lokesh Sharma', '+919829022820', 'ICU', 'Jaipur', 'NH-48 Jaipur-Ajmer Expressway (Bagru Toll)', 26.8141, 75.5453, 1, 'available', 4.9, 1400, 36, now],
      ['amb-jpr-3', 'RJ-14-EM-3109', 'Salim Khan', '+919829033109', 'ALS', 'Jaipur', 'NH-48 Jaipur-Delhi Highway (Chandwaji / NIMS)', 27.1850, 75.9510, 1, 'available', 4.8, 900, 26, now],
      ['amb-jpr-4', 'RJ-14-EM-7752', 'Devendra Choudhary', '+919829044752', 'BLS', 'Jaipur', 'NH-21 Jaipur-Agra Highway (Jagatpura / Bassi)', 26.8469, 75.8602, 1, 'returning_empty', 4.8, 600, 18, now],
      ['amb-jpr-5', 'RJ-14-EM-6614', 'Rameshwar Jat', '+919829055614', 'ICU', 'Jaipur', 'NH-52 Sikar Road (Vidyadhar Nagar / Chomu)', 26.9682, 75.7744, 1, 'available', 4.9, 1400, 36, now],
      ['amb-jpr-6', 'RJ-14-EM-5190', 'Harish Meena', '+919829066190', 'BLS', 'Jaipur', 'Sitapura / Pratap Nagar & Ring Road South', 26.7980, 75.8380, 1, 'returning_empty', 4.8, 600, 18, now],
      ['amb-jpr-7', 'RJ-14-EM-9034', 'Pawan Kumawat', '+919829077034', 'Neonatal', 'Jaipur', 'Vaishali Nagar / Mansarovar / Ajmer Road', 26.8850, 75.7520, 1, 'available', 5.0, 1600, 38, now]
    ];
    for (const a of jaipurFleet) insAmb.run(...a);
  }

  // Ensure Jaipur outstation return-leg deals are seeded
  const jprLegs = db.prepare("SELECT COUNT(*) as c FROM return_legs WHERE from_city = 'Jaipur' OR to_city = 'Jaipur'").get().c;
  if (jprLegs < 4) {
    db.prepare("DELETE FROM return_legs WHERE from_city != 'Jaipur' AND to_city != 'Jaipur'").run();
    const insLeg = db.prepare(`
      INSERT OR REPLACE INTO return_legs (
        id, ambulance_id, driver_name, driver_phone, vehicle_number, ambulance_type,
        from_city, to_city, highway_route, via_stops, departure_window,
        standard_fare, return_fare, discount_percent, status, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const legs = [
      ['ret-jpr-1', 'amb-jpr-3', 'Salim Khan', '+919829033109', 'RJ-14-EM-3109', 'ALS', 'Delhi', 'Jaipur', 'NH-48 Delhi-Jaipur Highway', 'Gurugram, Behror, Kotputli, Shahpura, Chandwaji', 'Today, 6:00 PM - 9:00 PM', 8600, 4800, 44, 'open', 'Dropping patient at AIIMS Delhi; returning empty to Jaipur SMS/Malviya Nagar.', now],
      ['ret-jpr-2', 'amb-jpr-2', 'Lokesh Sharma', '+919829022820', 'RJ-14-EM-8820', 'ICU', 'Ajmer', 'Jaipur', 'NH-48 Ajmer-Jaipur Expressway', 'Kishangarh, Dudu, Bagru, 200 Ft Bypass', 'Today, 5:00 PM - 8:00 PM', 5800, 3200, 45, 'open', 'Ventilator ICU ambulance returning from JLN Hospital Ajmer to Jaipur.', now],
      ['ret-jpr-3', 'amb-jpr-6', 'Harish Meena', '+919829066190', 'RJ-14-EM-5190', 'BLS', 'Kota', 'Jaipur', 'NH-52 Kota-Tonk-Jaipur Highway', 'Bundi, Deoli, Tonk, Niwai, Chaksu, Sitapura', 'Today, 7:00 PM - 10:00 PM', 7200, 3900, 46, 'open', 'Returning empty to Sitapura / Pratap Nagar Jaipur. Oxygen cylinder onboard.', now],
      ['ret-jpr-4', 'amb-jpr-5', 'Rameshwar Jat', '+919829055614', 'RJ-14-EM-6614', 'ICU', 'Sikar', 'Jaipur', 'NH-52 Sikar-Jaipur Highway', 'Reengus, Chomu, Harmada, Vidyadhar Nagar', 'Tomorrow, 9:00 AM - 12:00 PM', 4600, 2500, 46, 'open', 'Available for hospital discharge transfer along Sikar-Chomu-Jaipur corridor.', now],
      ['ret-jpr-5', 'amb-jpr-4', 'Devendra Choudhary', '+919829044752', 'RJ-14-EM-7752', 'BLS', 'Agra', 'Jaipur', 'NH-21 Agra-Dausa-Jaipur Highway', 'Bharatpur, Mahwa, Dausa, Bassi, Jagatpura', 'Today, 8:00 PM - 11:00 PM', 7400, 4100, 45, 'open', 'Night return trip via Dausa & Bassi directly into Jaipur.', now]
    ];
    for (const l of legs) insLeg.run(...l);
  }

  // Ensure Jaipur sample discharge & driver profile exist
  db.prepare(`
    INSERT OR REPLACE INTO driver_applications (
      id, ambulance_id, driver_name, phone, vehicle_number, ambulance_type,
      city, corridor, verification_status, night_shift_ready, created_at
    ) VALUES ('drv-1', 'amb-jpr-1', 'Mahendra Singh Rathore', '+919829011401', 'RJ-14-EM-4401', 'ALS', 'Jaipur', 'SMS Hospital / JLN Marg & Tonk Road', 'verified', 1, ?)
  `).run(now);

  db.prepare(`
    INSERT OR REPLACE INTO hospital_discharge_records (
      id, discharge_code, hospital_id, hospital_name, ipd_uhid_no, patient_name, patient_phone,
      ward_bed, ambulance_type, medical_transport_needs, clinical_discharge_notes,
      expected_discharge_window, destination_address, distance_km, is_outstation,
      billing_status, broadcast_to_nearby_drivers, linked_booking_id, linked_booking_code,
      bundled_equipment_name, linked_rental_code, created_at
    ) VALUES (
      'dis-demo-1', 'DSC-26-1042', 'hosp-sms', 'SMS Hospital (Sawai Man Singh Hospital)', 'IPD-JPR-8821',
      'Kailash Sharma', '+919829012345', 'Charak Bhawan, Ward 3B, Bed 14', 'ALS',
      'Stretcher + Low-Flow Oxygen (2 LPM)', 'Post-angioplasty stable discharge; avoid stairs.',
      'Today, 4:30 PM', 'Vaishali Nagar, Jaipur', 9.8, 0,
      'pending', 1, 'bk-demo-1', 'RC-26-4819', '5L Medical Oxygen Concentrator', null, ?
    )
  `).run(now);

  db.prepare(`
    UPDATE bookings
    SET patient_name = 'Kailash Sharma',
        pickup_address = 'SMS Hospital (Sawai Man Singh Hospital), JLN Marg, Jaipur',
        drop_address = 'Vaishali Nagar, Jaipur',
        hospital_name = 'SMS Hospital (Sawai Man Singh Hospital)',
        ward_bed = 'Charak Bhawan, Ward 3B, Bed 14',
        ambulance_id = 'amb-jpr-1',
        driver_name = 'Mahendra Singh Rathore',
        driver_phone = '+919829011401',
        vehicle_number = 'RJ-14-EM-4401'
    WHERE id = 'bk-demo-1'
  `).run();

  db.prepare(`
    UPDATE bookings
    SET pickup_address = 'AIIMS / Fortis Delhi',
        drop_address = 'Malviya Nagar, Jaipur',
        ambulance_id = 'amb-jpr-1',
        driver_name = 'Mahendra Singh Rathore',
        driver_phone = '+919829011401',
        vehicle_number = 'RJ-14-EM-4401'
    WHERE id = 'bk-hist-1'
  `).run();

  db.prepare(`
    UPDATE bookings
    SET pickup_address = 'NH-48 Jaipur-Ajmer Expressway (Bagru Toll)',
        drop_address = 'SMS Trauma Centre, Tonk Road, Jaipur',
        ambulance_id = 'amb-jpr-1',
        driver_name = 'Mahendra Singh Rathore',
        driver_phone = '+919829011401',
        vehicle_number = 'RJ-14-EM-4401'
    WHERE id = 'bk-hist-2'
  `).run();
}

function seedRajasthanCitiesAndHospitals() {
  const now = new Date().toISOString();

  // Seed 10 Rajasthan cities (only insert missing so Admin's live ON/OFF toggles persist!)
  const insCity = db.prepare(`
    INSERT OR IGNORE INTO cities (id, name, rto_code, lat, lng, is_pilot, is_enabled, highway_corridors)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const c of RAJASTHAN_CITIES) {
    insCity.run(c.id, c.name, c.rto_code, c.lat, c.lng, c.is_pilot, c.is_enabled, c.highway_corridors);
  }

  // Upsert all 74 Rajasthan hospitals across all 10 cities
  const insHosp = db.prepare(`
    INSERT OR REPLACE INTO hospitals (
      id, code, name, category, city, area, address, lat, lng, emergency_phone, trauma_ready, staff_pin
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '1234')
  `);
  for (const h of ALL_RAJASTHAN_HOSPITALS) {
    insHosp.run(h.id, h.code, h.name, h.category, h.city, h.area, h.address, h.lat, h.lng, h.emergency_phone, h.trauma_ready);
  }

  // Seed regional ambulances for all 9 other Rajasthan cities (ready when Admin enables each city)
  const insAmb = db.prepare(`
    INSERT OR IGNORE INTO ambulances (
      id, vehicle_number, driver_name, driver_phone, ambulance_type,
      city, corridor, lat, lng, night_shift, status, rating, base_fare, per_km, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const a of REGIONAL_FLEET_SEED) {
    insAmb.run(...a, now);
  }
}

function detectNearestCity(lat, lng) {
  const cities = db.prepare('SELECT * FROM cities ORDER BY is_pilot DESC, name ASC').all();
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

initSchema();
seedIfEmpty();
seedDriverAndEarningsData();
seedJaipurEdition();
seedRajasthanCitiesAndHospitals();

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
  const nightCap = isNight ? 200 : 0; // Transparent capped night allowance — zero surge gouging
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

function findNearestAmbulance(lat, lng, preferredType) {
  const rows = db.prepare("SELECT * FROM ambulances WHERE status != 'offline'").all();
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

function findStandbyAmbulance(excludeIdOrVehicle, preferredType) {
  const rows = db.prepare("SELECT * FROM ambulances WHERE status != 'offline'").all();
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
