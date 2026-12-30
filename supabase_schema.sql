-- SehatSetu 24/7 — Free-to-Pro PostgreSQL Schema (Supabase / Neon / Render PostgreSQL)
-- Note: SehatSetu automatically creates & seeds all 14 tables on startup when DATABASE_URL is set.
-- You can also paste this file directly in Supabase SQL Editor if you want to pre-inspect or pre-create tables.

CREATE TABLE IF NOT EXISTS cities (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  rto_code TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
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
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  emergency_phone TEXT NOT NULL,
  trauma_ready INTEGER NOT NULL DEFAULT 1,
  staff_pin TEXT NOT NULL DEFAULT '1234'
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

CREATE TABLE IF NOT EXISTS ambulances (
  id TEXT PRIMARY KEY,
  vehicle_number TEXT NOT NULL UNIQUE,
  driver_name TEXT NOT NULL,
  driver_phone TEXT NOT NULL,
  ambulance_type TEXT NOT NULL,
  city TEXT NOT NULL,
  corridor TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  night_shift INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'available',
  rating DOUBLE PRECISION NOT NULL DEFAULT 4.8,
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
  distance_km DOUBLE PRECISION NOT NULL,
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
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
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
  distance_km DOUBLE PRECISION NOT NULL DEFAULT 15,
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

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL
);
