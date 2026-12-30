'use strict';

// Comprehensive Jaipur Hospitals Catalog (Government, Trauma, Private Multi-Specialty, Heart, Cancer, Mother & Child)
const JAIPUR_HOSPITALS = [
  { id: 'hosp-sms', code: 'JPR-SMS-01', name: 'SMS Hospital (Sawai Man Singh Hospital)', category: 'Govt Apex', city: 'Jaipur', area: 'JLN Marg / Tonk Road', address: 'JLN Marg, Ashok Nagar, Jaipur', lat: 26.9056, lng: 75.8154, emergency_phone: '+911412560291', trauma_ready: 1 },
  { id: 'hosp-sms-trauma', code: 'JPR-TRM-02', name: 'SMS Trauma Centre (Accident & Emergency)', category: 'Govt Trauma', city: 'Jaipur', area: 'Tonk Road', address: 'SMS Trauma Centre, Tonk Road, Jaipur', lat: 26.9022, lng: 75.8141, emergency_phone: '+911412518222', trauma_ready: 1 },
  { id: 'hosp-fortis', code: 'JPR-FRT-03', name: 'Fortis Escorts Hospital', category: 'Multi-Specialty', city: 'Jaipur', area: 'Malviya Nagar', address: 'Jawahar Lal Nehru Marg, Malviya Nagar, Jaipur', lat: 26.8473, lng: 75.8051, emergency_phone: '+911412547000', trauma_ready: 1 },
  { id: 'hosp-ehcc', code: 'JPR-EHC-04', name: 'Eternal Hospital (EHCC)', category: 'Cardiac & Multi', city: 'Jaipur', area: 'Jawahar Circle / Jagatpura', address: '3A Jagatpura Road, Near Jawahar Circle, Jaipur', lat: 26.8414, lng: 75.8091, emergency_phone: '+911415174000', trauma_ready: 1 },
  { id: 'hosp-mgh', code: 'JPR-MGH-05', name: 'Mahatma Gandhi Hospital (MGH)', category: 'Multi-Specialty', city: 'Jaipur', area: 'Sitapura / Tonk Road', address: 'RIICO Institutional Area, Sitapura, Jaipur', lat: 26.7745, lng: 75.8548, emergency_phone: '+911412770798', trauma_ready: 1 },
  { id: 'hosp-narayana', code: 'JPR-NH-06', name: 'Narayana Multispeciality Hospital', category: 'Cardiac & Trauma', city: 'Jaipur', area: 'Pratap Nagar / Sanganer', address: 'Sector 28, Kumbha Marg, Pratap Nagar, Jaipur', lat: 26.8012, lng: 75.8256, emergency_phone: '+911415199999', trauma_ready: 1 },
  { id: 'hosp-manipal', code: 'JPR-MNP-07', name: 'Manipal Hospital Jaipur', category: 'Multi-Specialty', city: 'Jaipur', area: 'Vidyadhar Nagar / Sikar Road', address: 'Sector 5, Main Sikar Road, Vidyadhar Nagar, Jaipur', lat: 26.9682, lng: 75.7744, emergency_phone: '+911415164000', trauma_ready: 1 },
  { id: 'hosp-sdmh', code: 'JPR-SDMH-08', name: 'Santokba Durlabhji Memorial Hospital (SDMH)', category: 'Trust Multi-Specialty', city: 'Jaipur', area: 'Rambagh Circle', address: 'Bhawani Singh Marg, Near Rambagh Circle, Jaipur', lat: 26.8977, lng: 75.8104, emergency_phone: '+911412566251', trauma_ready: 1 },
  { id: 'hosp-ckb', code: 'JPR-CKB-09', name: 'CK Birla Hospitals (RBH - Rukmani Birla)', category: 'Multi-Specialty', city: 'Jaipur', area: 'Gopalpura Bypass', address: 'Gopalpura Bypass Road, Shanti Nagar, Jaipur', lat: 26.8705, lng: 75.7885, emergency_phone: '+911413090309', trauma_ready: 1 },
  { id: 'hosp-apex-mn', code: 'JPR-APX-10', name: 'Apex Hospitals Malviya Nagar', category: 'Multi-Specialty', city: 'Jaipur', area: 'Malviya Nagar', address: 'SP-4 & 6, Malviya Industrial Area, Jaipur', lat: 26.8576, lng: 75.8235, emergency_phone: '+911414101111', trauma_ready: 1 },
  { id: 'hosp-apex-msr', code: 'JPR-APX-11', name: 'Apex Hospitals Mansarovar', category: 'Multi-Specialty', city: 'Jaipur', area: 'Mansarovar', address: 'Sector 5, Shipra Path, Mansarovar, Jaipur', lat: 26.8511, lng: 75.7685, emergency_phone: '+911414101222', trauma_ready: 1 },
  { id: 'hosp-shalby', code: 'JPR-SHB-12', name: 'Shalby Multi-Specialty Hospital', category: 'Ortho & Multi', city: 'Jaipur', area: 'Vaishali Nagar / Chitrakoot', address: 'Gandhi Path West, Sector 3, Chitrakoot, Vaishali Nagar, Jaipur', lat: 26.9036, lng: 75.7347, emergency_phone: '+911417123889', trauma_ready: 1 },
  { id: 'hosp-bmchrc', code: 'JPR-BMC-13', name: 'Bhagwan Mahaveer Cancer Hospital (BMCHRC)', category: 'Oncology', city: 'Jaipur', area: 'JLN Marg / Malviya Nagar', address: 'JLN Marg, Malviya Nagar, Jaipur', lat: 26.8634, lng: 75.8087, emergency_phone: '+911412700107', trauma_ready: 0 },
  { id: 'hosp-jaipuria', code: 'JPR-JPR-14', name: 'Jaipuria Hospital (RUHS Govt)', category: 'Govt Hospital', city: 'Jaipur', area: 'Milap Nagar / JLN Marg', address: 'Milap Nagar, JLN Marg, Jaipur', lat: 26.8669, lng: 75.7988, emergency_phone: '+911412551500', trauma_ready: 1 },
  { id: 'hosp-ruhs', code: 'JPR-RUHS-15', name: 'RUHS Hospital Pratap Nagar (Govt)', category: 'Govt Medical College', city: 'Jaipur', area: 'Pratap Nagar', address: 'Sector 11, Kumbha Marg, Pratap Nagar, Jaipur', lat: 26.8047, lng: 75.8331, emergency_phone: '+911412795527', trauma_ready: 1 },
  { id: 'hosp-jklon', code: 'JPR-JKL-16', name: 'JK Lon Hospital (Govt Pediatric)', category: 'Govt Pediatric', city: 'Jaipur', area: 'JLN Marg / Rambagh', address: 'JLN Marg, Near Rambagh, Jaipur', lat: 26.8989, lng: 75.8132, emergency_phone: '+911412560602', trauma_ready: 1 },
  { id: 'hosp-mahila', code: 'JPR-MHL-17', name: 'Mahila Chikitsalaya (Govt Maternity)', category: 'Govt Maternity', city: 'Jaipur', area: 'Sanganeri Gate', address: 'Sanganeri Gate, Johari Bazar, Jaipur', lat: 26.9124, lng: 75.8226, emergency_phone: '+911412573100', trauma_ready: 0 },
  { id: 'hosp-zanana', code: 'JPR-ZNN-18', name: 'Zanana Hospital (Govt Women)', category: 'Govt Maternity', city: 'Jaipur', area: 'Chandpole / Station Road', address: 'Station Road, Chandpole, Jaipur', lat: 26.9231, lng: 75.8047, emergency_phone: '+911412374830', trauma_ready: 0 },
  { id: 'hosp-nims', code: 'JPR-NIM-19', name: 'NIMS Hospital (NH-48 Delhi Highway)', category: 'Highway Trauma & Multi', city: 'Jaipur', area: 'Chandwaji / NH-48 Delhi Hwy', address: 'NH-48 Jaipur-Delhi Highway, Shobha Nagar, Chandwaji, Jaipur', lat: 27.1912, lng: 75.9522, emergency_phone: '+911426413100', trauma_ready: 1 },
  { id: 'hosp-jnu', code: 'JPR-JNU-20', name: 'JNU Hospital (Jaipur-Agra Bypass)', category: 'Highway Trauma & Multi', city: 'Jaipur', area: 'Jagatpura / NH-21 Agra Hwy', address: 'Jaipur-Agra Bypass, Jagatpura, Jaipur', lat: 26.8469, lng: 75.8602, emergency_phone: '+911417197000', trauma_ready: 1 },
  { id: 'hosp-soni', code: 'JPR-SNI-21', name: 'Soni Hospital', category: 'Multi-Specialty', city: 'Jaipur', area: 'JLN Marg / Kanota Bagh', address: '38 Kanota Bagh, JLN Marg, Jaipur', lat: 26.8955, lng: 75.8126, emergency_phone: '+911415163700', trauma_ready: 1 },
  { id: 'hosp-monilek', code: 'JPR-MNL-22', name: 'Monilek Hospital & Research Centre', category: 'Kidney & Multi', city: 'Jaipur', area: 'Jawahar Nagar', address: 'Sector 4, Jawahar Nagar, Jaipur', lat: 26.8901, lng: 75.8286, emergency_phone: '+911412653019', trauma_ready: 1 },
  { id: 'hosp-metro-mas', code: 'JPR-MTR-23', name: 'Metro MAS Hospital (Heart & Multi)', category: 'Cardiac Care', city: 'Jaipur', area: 'Mansarovar', address: 'Shipra Path, Mansarovar, Jaipur', lat: 26.8559, lng: 75.7694, emergency_phone: '+911412390200', trauma_ready: 1 },
  { id: 'hosp-bhandari', code: 'JPR-BHD-24', name: 'Bhandari Hospital & Research Centre', category: 'Multi-Specialty', city: 'Jaipur', area: 'Gopalpura Mode / Tonk Road', address: '138-A Vasundhara Colony, Tonk Road, Jaipur', lat: 26.8685, lng: 75.7959, emergency_phone: '+911412703851', trauma_ready: 1 },
  { id: 'hosp-khandaka', code: 'JPR-KHD-25', name: 'Khandaka Hospital', category: 'Multi-Specialty', city: 'Jaipur', area: 'Tonk Road / Kailashpuri', address: '160 Kailashpuri, Tonk Road, Jaipur', lat: 26.8764, lng: 75.7966, emergency_phone: '+911412720942', trauma_ready: 1 },
  { id: 'hosp-cocoon', code: 'JPR-CCN-26', name: 'Cocoon Hospital (Mother & Child)', category: 'Mother & Neonatal', city: 'Jaipur', area: 'Durgapura / Tonk Road', address: 'Airport Plaza, Tonk Road, Durgapura, Jaipur', lat: 26.8470, lng: 75.7950, emergency_phone: '+911414040400', trauma_ready: 0 },
  { id: 'hosp-hcg', code: 'JPR-HCG-27', name: 'HCG Cancer Hospital Jaipur', category: 'Oncology', city: 'Jaipur', area: 'Mansarovar', address: 'Sector 5, Shipra Path, Mansarovar, Jaipur', lat: 26.8518, lng: 75.7712, emergency_phone: '+911417101800', trauma_ready: 0 },
  { id: 'hosp-kanwatia', code: 'JPR-KWT-28', name: 'Kanwatia Hospital (Govt)', category: 'Govt Hospital', city: 'Jaipur', area: 'Shastri Nagar', address: 'Shastri Nagar, Jaipur', lat: 26.9462, lng: 75.7975, emergency_phone: '+911412302614', trauma_ready: 1 },
  { id: 'hosp-banipark', code: 'JPR-BNP-29', name: 'Satellite Hospital Bani Park (Govt)', category: 'Govt Hospital', city: 'Jaipur', area: 'Bani Park', address: 'Bani Park, Jaipur', lat: 26.9265, lng: 75.7924, emergency_phone: '+911412201440', trauma_ready: 1 },
  { id: 'hosp-esic', code: 'JPR-ESI-30', name: 'ESIC Model Hospital Sodala', category: 'Govt / ESIC', city: 'Jaipur', area: 'Ajmer Road / Sodala', address: 'Laxmi Nagar, Ajmer Road, Sodala, Jaipur', lat: 26.9044, lng: 75.7720, emergency_phone: '+911412223579', trauma_ready: 1 }
];

// Jaipur Residential Areas, Transit Hubs & Highway Emergency Corridors (for Auto-Capture & Quick Pickup/Drop)
const JAIPUR_LOCATIONS = [
  { id: 'loc-vaishali', name: 'Vaishali Nagar, Jaipur', kind: 'Area', lat: 26.9116, lng: 75.7438 },
  { id: 'loc-mansarovar', name: 'Mansarovar, Jaipur', kind: 'Area', lat: 26.8535, lng: 75.7628 },
  { id: 'loc-malviya', name: 'Malviya Nagar, Jaipur', kind: 'Area', lat: 26.8549, lng: 75.8243 },
  { id: 'loc-jagatpura', name: 'Jagatpura, Jaipur', kind: 'Area', lat: 26.8364, lng: 75.8622 },
  { id: 'loc-pratap', name: 'Pratap Nagar, Sanganer, Jaipur', kind: 'Area', lat: 26.8030, lng: 75.8220 },
  { id: 'loc-sitapura', name: 'Sitapura Industrial Area, Jaipur', kind: 'Area', lat: 26.7794, lng: 75.8442 },
  { id: 'loc-cscheme', name: 'C-Scheme / MI Road, Jaipur', kind: 'Area', lat: 26.9124, lng: 75.7995 },
  { id: 'loc-rajapark', name: 'Raja Park / Adarsh Nagar, Jaipur', kind: 'Area', lat: 26.8984, lng: 75.8308 },
  { id: 'loc-vdn', name: 'Vidyadhar Nagar, Jaipur', kind: 'Area', lat: 26.9601, lng: 75.7782 },
  { id: 'loc-jhotwara', name: 'Jhotwara, Jaipur', kind: 'Area', lat: 26.9491, lng: 75.7418 },
  { id: 'loc-sodala', name: 'Sodala / Civil Lines, Jaipur', kind: 'Area', lat: 26.9068, lng: 75.7764 },
  { id: 'loc-durgapura', name: 'Durgapura / Tonk Road, Jaipur', kind: 'Area', lat: 26.8508, lng: 75.7927 },
  { id: 'loc-airport', name: 'Jaipur International Airport (Sanganer)', kind: 'Transit', lat: 26.8242, lng: 75.8122 },
  { id: 'loc-station', name: 'Jaipur Junction Railway Station', kind: 'Transit', lat: 26.9196, lng: 75.7878 },
  { id: 'loc-sindhi', name: 'Sindhi Camp Bus Stand, Jaipur', kind: 'Transit', lat: 26.9225, lng: 75.7993 },
  { id: 'loc-hwy-ajmer', name: 'NH-48 Jaipur-Ajmer Expressway (Bagru Toll)', kind: 'Highway', lat: 26.8141, lng: 75.5453 },
  { id: 'loc-hwy-delhi', name: 'NH-48 Jaipur-Delhi Highway (Shahpura / Chandwaji)', kind: 'Highway', lat: 27.1850, lng: 75.9510 },
  { id: 'loc-hwy-agra', name: 'NH-21 Jaipur-Agra Highway (Bassi / Kanota)', kind: 'Highway', lat: 26.8342, lng: 76.0462 },
  { id: 'loc-hwy-sikar', name: 'NH-52 Jaipur-Sikar Highway (Chomu Bypass)', kind: 'Highway', lat: 27.1631, lng: 75.7244 },
  { id: 'loc-ring-south', name: 'Jaipur Ring Road South (Shivdaspura / Tonk Hwy)', kind: 'Highway', lat: 26.7420, lng: 75.8620 }
];

module.exports = {
  JAIPUR_HOSPITALS,
  JAIPUR_LOCATIONS
};
