'use strict';

const { JAIPUR_HOSPITALS, JAIPUR_LOCATIONS } = require('./jaipur-data');

// 10 Major Rajasthan Cities — Pilot launches on Jaipur (is_enabled = 1); Admin enables other cities one by one
const RAJASTHAN_CITIES = [
  { id: 'city-jaipur', name: 'Jaipur', rto_code: 'RJ-14', lat: 26.9124, lng: 75.7873, is_pilot: 1, is_enabled: 1, highway_corridors: 'NH-48 (Delhi/Ajmer), NH-21 (Agra), NH-52 (Sikar/Kota), Ring Road' },
  { id: 'city-jodhpur', name: 'Jodhpur', rto_code: 'RJ-19', lat: 26.2389, lng: 73.0243, is_pilot: 0, is_enabled: 0, highway_corridors: 'NH-62 (Pali/Nagaur), NH-125 (Jaisalmer), NH-25 (Barmer)' },
  { id: 'city-udaipur', name: 'Udaipur', rto_code: 'RJ-27', lat: 24.5854, lng: 73.7125, is_pilot: 0, is_enabled: 0, highway_corridors: 'NH-48 (Ahmedabad/Chittorgarh), NH-27 (Pindwara), NH-58 (Nathdwara)' },
  { id: 'city-kota', name: 'Kota', rto_code: 'RJ-20', lat: 25.2138, lng: 75.8648, is_pilot: 0, is_enabled: 0, highway_corridors: 'NH-52 (Jaipur/Jhalawar), NH-27 (Baran/Shivpuri), Delhi-Mumbai Exp' },
  { id: 'city-ajmer', name: 'Ajmer', rto_code: 'RJ-01', lat: 26.4499, lng: 74.6399, is_pilot: 0, is_enabled: 0, highway_corridors: 'NH-48 (Jaipur/Beawar/Bhilwara), NH-58 (Pushkar/Nagaur)' },
  { id: 'city-bikaner', name: 'Bikaner', rto_code: 'RJ-07', lat: 28.0229, lng: 73.3119, is_pilot: 0, is_enabled: 0, highway_corridors: 'NH-11 (Jaipur/Jaisalmer), NH-62 (Sri Ganganagar/Nagaur)' },
  { id: 'city-alwar', name: 'Alwar', rto_code: 'RJ-02', lat: 27.5530, lng: 76.6346, is_pilot: 0, is_enabled: 0, highway_corridors: 'NH-248A (Gurugram/Sohna), Delhi-Mumbai Expressway, SH-13 (Jaipur)' },
  { id: 'city-sikar', name: 'Sikar', rto_code: 'RJ-23', lat: 27.6094, lng: 75.1399, is_pilot: 0, is_enabled: 0, highway_corridors: 'NH-52 (Jaipur/Churu/Fatehpur), SH-8 (Jhunjhunu)' },
  { id: 'city-bhilwara', name: 'Bhilwara', rto_code: 'RJ-06', lat: 25.3407, lng: 74.6313, is_pilot: 0, is_enabled: 0, highway_corridors: 'NH-48 (Ajmer/Chittorgarh), NH-758 (Kota/Rajsamand)' },
  { id: 'city-bharatpur', name: 'Bharatpur', rto_code: 'RJ-05', lat: 27.2152, lng: 77.5030, is_pilot: 0, is_enabled: 0, highway_corridors: 'NH-21 (Jaipur/Agra), NH-123 (Dholpur)' }
];

// Additional 44 Major Hospitals Across the Other 9 Rajasthan Cities (Total 74 with Jaipur's 30)
const OTHER_RAJASTHAN_HOSPITALS = [
  // Jodhpur (6)
  { id: 'hosp-jdh-aiims', code: 'JDH-AIM-01', name: 'AIIMS Jodhpur (All India Institute of Medical Sciences)', category: 'Govt Apex Trauma', city: 'Jodhpur', area: 'Basni Industrial Area', address: 'Basni Industrial Area, Phase 2, Jodhpur', lat: 26.2407, lng: 73.0056, emergency_phone: '+912912740741', trauma_ready: 1 },
  { id: 'hosp-jdh-mdm', code: 'JDH-MDM-02', name: 'MDM Hospital (Mathura Das Mathur Govt)', category: 'Govt Trauma', city: 'Jodhpur', area: 'Shastri Nagar', address: 'Shastri Nagar, Jodhpur', lat: 26.2654, lng: 73.0091, emergency_phone: '+912912438655', trauma_ready: 1 },
  { id: 'hosp-jdh-mgh', code: 'JDH-MGH-03', name: 'Mahatma Gandhi Hospital Jodhpur (Govt)', category: 'Govt Hospital', city: 'Jodhpur', area: 'Jalori Gate', address: 'Jalori Gate Circle, Jodhpur', lat: 26.2869, lng: 73.0169, emergency_phone: '+912912636437', trauma_ready: 1 },
  { id: 'hosp-jdh-umaid', code: 'JDH-UMD-04', name: 'Umaid Hospital (Govt Maternity & Child)', category: 'Govt Maternity', city: 'Jodhpur', area: 'Siwanchi Gate', address: 'Siwanchi Gate Road, Jodhpur', lat: 26.2890, lng: 73.0067, emergency_phone: '+912912434150', trauma_ready: 0 },
  { id: 'hosp-jdh-medi', code: 'JDH-MDP-05', name: 'Medipulse Hospital Jodhpur', category: 'Multi-Specialty', city: 'Jodhpur', area: 'Basni / MIA', address: 'E-4, MIA, Basni II Phase, Jodhpur', lat: 26.2314, lng: 73.0095, emergency_phone: '+912912740740', trauma_ready: 1 },
  { id: 'hosp-jdh-goyal', code: 'JDH-GYL-06', name: 'Goyal Hospital & Research Centre', category: 'Cardiac & Multi', city: 'Jodhpur', area: 'Residency Road', address: '961/3 Residency Road, Jodhpur', lat: 26.2712, lng: 73.0155, emergency_phone: '+912912432144', trauma_ready: 1 },

  // Udaipur (6)
  { id: 'hosp-udr-mb', code: 'UDR-MBH-01', name: 'MB Government Hospital (RNT Medical College)', category: 'Govt Apex Trauma', city: 'Udaipur', area: 'Chetak Circle', address: 'Court Chouraha, Chetak Circle, Udaipur', lat: 24.5889, lng: 73.6946, emergency_phone: '+912942528811', trauma_ready: 1 },
  { id: 'hosp-udr-geet', code: 'UDR-GTJ-02', name: 'Geetanjali Medical College & Hospital', category: 'Highway Trauma & Multi', city: 'Udaipur', area: 'NH-8 Eklingpura', address: 'Hiran Magri Ext, Manwakhera NH-8 Bypass, Udaipur', lat: 24.5459, lng: 73.7330, emergency_phone: '+912942500000', trauma_ready: 1 },
  { id: 'hosp-udr-gbh', code: 'UDR-GBH-03', name: 'GBH American Hospital Udaipur', category: 'Cardiac & Multi', city: 'Udaipur', area: 'Bhatt Ji Ki Bari', address: '101 Kothi Bagh, Bhatt Ji Ki Bari, Udaipur', lat: 24.5912, lng: 73.6991, emergency_phone: '+912943056000', trauma_ready: 1 },
  { id: 'hosp-udr-paras', code: 'UDR-PRS-04', name: 'Paras JK Hospital Udaipur', category: 'Multi-Specialty', city: 'Udaipur', area: 'Shobhagpura', address: 'Plot 1, Shobhagpura, 100 Ft Road, Udaipur', lat: 24.6025, lng: 73.7111, emergency_phone: '+912946610000', trauma_ready: 1 },
  { id: 'hosp-udr-pacific', code: 'UDR-PAC-05', name: 'Pacific Medical College & Hospital', category: 'Multi-Specialty', city: 'Udaipur', area: 'Bhilo Ka Bedla', address: 'Bhilo Ka Bedla, Pratap Pura, NH-27, Udaipur', lat: 24.6584, lng: 73.6918, emergency_phone: '+912943920000', trauma_ready: 1 },
  { id: 'hosp-udr-aravali', code: 'UDR-ARV-06', name: 'Aravali Hospital Udaipur', category: 'Multi-Specialty', city: 'Udaipur', area: 'Ambamata', address: '332 Ambamata Scheme, Udaipur', lat: 24.5855, lng: 73.6712, emergency_phone: '+912942430222', trauma_ready: 1 },

  // Kota (5)
  { id: 'hosp-kta-mbs', code: 'KTA-MBS-01', name: 'MBS Hospital (Maharao Bhim Singh Govt)', category: 'Govt Apex Trauma', city: 'Kota', area: 'Nayapura', address: 'Nayapura, Station Road, Kota', lat: 25.1972, lng: 75.8511, emergency_phone: '+917442323263', trauma_ready: 1 },
  { id: 'hosp-kta-nmch', code: 'KTA-NMC-02', name: 'New Medical College Hospital Kota (Govt)', category: 'Govt Medical College', city: 'Kota', area: 'Rangbari', address: 'Rangbari Road, Sector A, Kota', lat: 25.1404, lng: 75.8290, emergency_phone: '+917442470674', trauma_ready: 1 },
  { id: 'hosp-kta-jklon', code: 'KTA-JKL-03', name: 'JK Lon Hospital Kota (Govt Pediatric)', category: 'Govt Pediatric', city: 'Kota', area: 'Nayapura', address: 'Nayapura Hospital Campus, Kota', lat: 25.1965, lng: 75.8520, emergency_phone: '+917442329595', trauma_ready: 0 },
  { id: 'hosp-kta-sudha', code: 'KTA-SDH-04', name: 'Sudha Hospital & Medical Research Centre', category: 'Cardiac & Multi', city: 'Kota', area: 'Talwandi', address: 'Jhalawar Road, Talwandi, Kota', lat: 25.1508, lng: 75.8479, emergency_phone: '+917442433601', trauma_ready: 1 },
  { id: 'hosp-kta-maitri', code: 'KTA-MTR-05', name: 'Maitri Hospital Kota', category: 'Multi-Specialty', city: 'Kota', area: 'Commerce College Road', address: 'Talwandi, Commerce College Road, Kota', lat: 25.1574, lng: 75.8444, emergency_phone: '+917442423333', trauma_ready: 1 },

  // Ajmer (5)
  { id: 'hosp-ajm-jln', code: 'AJM-JLN-01', name: 'JLN Hospital Ajmer (Govt Medical College)', category: 'Govt Apex Trauma', city: 'Ajmer', area: 'Kala Bagh / Civil Lines', address: 'Kala Bagh, Ajmer', lat: 26.4699, lng: 74.6365, emergency_phone: '+911452627393', trauma_ready: 1 },
  { id: 'hosp-ajm-mittal', code: 'AJM-MTL-02', name: 'Mittal Hospital & Research Centre', category: 'Cardiac & Multi', city: 'Ajmer', area: 'Pushkar Road', address: 'Pushkar Road, Ajmer', lat: 26.4731, lng: 74.6140, emergency_phone: '+911452603600', trauma_ready: 1 },
  { id: 'hosp-ajm-kshetra', code: 'AJM-KSH-03', name: 'Kshetrapal Hospital Multi-Specialty', category: 'Ortho & Trauma', city: 'Ajmer', area: 'Panchsheel Nagar', address: 'Panchsheel Nagar, Makarwali Road, Ajmer', lat: 26.5011, lng: 74.6311, emergency_phone: '+911452640111', trauma_ready: 1 },
  { id: 'hosp-ajm-francis', code: 'AJM-STF-04', name: 'St. Francis Hospital Ajmer', category: 'Multi-Specialty', city: 'Ajmer', area: 'Beawar Road', address: 'Beawar Road, Ajmer', lat: 26.4355, lng: 74.6290, emergency_phone: '+911452424200', trauma_ready: 1 },
  { id: 'hosp-ajm-kgn', code: 'AJM-KGN-05', name: 'Satellite Hospital Adarsh Nagar (Govt)', category: 'Govt Hospital', city: 'Ajmer', area: 'Adarsh Nagar / NH-48', address: 'Adarsh Nagar, Nasirabad Road, Ajmer', lat: 26.4182, lng: 74.6552, emergency_phone: '+911452441100', trauma_ready: 1 },

  // Bikaner (5)
  { id: 'hosp-bkn-pbm', code: 'BKN-PBM-01', name: 'PBM Hospital (SP Medical College Govt)', category: 'Govt Apex Trauma', city: 'Bikaner', area: 'PBM Campus', address: 'PBM Hospital Road, Bikaner', lat: 28.0079, lng: 73.3315, emergency_phone: '+911512226311', trauma_ready: 1 },
  { id: 'hosp-bkn-atrc', code: 'BKN-ATR-02', name: 'Acharya Tulsi Regional Cancer Centre', category: 'Oncology', city: 'Bikaner', area: 'PBM Campus', address: 'PBM Hospital Campus, Bikaner', lat: 28.0068, lng: 73.3324, emergency_phone: '+911512226320', trauma_ready: 0 },
  { id: 'hosp-bkn-kothari', code: 'BKN-KTH-03', name: 'Kothari Medical & Research Institute', category: 'Multi-Specialty', city: 'Bikaner', area: 'Jaisalmer Road / NH-11', address: 'NH-11 Jaisalmer Road, Bikaner', lat: 28.0191, lng: 73.2889, emergency_phone: '+911512212650', trauma_ready: 1 },
  { id: 'hosp-bkn-mn', code: 'BKN-MNH-04', name: 'MN Hospital & Research Centre', category: 'Cardiac & Multi', city: 'Bikaner', area: 'Karni Nagar', address: 'Karni Nagar, Lalgarh, Bikaner', lat: 28.0342, lng: 73.3210, emergency_phone: '+911512251010', trauma_ready: 1 },
  { id: 'hosp-bkn-jeevan', code: 'BKN-JVN-05', name: 'Jeevan Raksha Hospital Bikaner', category: 'Multi-Specialty', city: 'Bikaner', area: 'Rani Bazar', address: 'Station Road, Rani Bazar, Bikaner', lat: 28.0144, lng: 73.3189, emergency_phone: '+911512524200', trauma_ready: 1 },

  // Alwar (5)
  { id: 'hosp-alw-rgg', code: 'ALW-RGG-01', name: 'Rajiv Gandhi General Hospital (Govt)', category: 'Govt Apex Trauma', city: 'Alwar', area: 'Civil Lines', address: 'Hospital Road, Alwar', lat: 27.5621, lng: 76.6152, emergency_phone: '+911442337010', trauma_ready: 1 },
  { id: 'hosp-alw-esic', code: 'ALW-ESI-02', name: 'ESIC Medical College & Hospital Alwar', category: 'Govt Medical College', city: 'Alwar', area: 'MIA Desula', address: 'MIA Desula, Alwar', lat: 27.5390, lng: 76.6820, emergency_phone: '+911442881301', trauma_ready: 1 },
  { id: 'hosp-alw-solanki', code: 'ALW-SLK-03', name: 'Solanki Hospital Alwar', category: 'Multi-Specialty', city: 'Alwar', area: 'Lajpat Nagar', address: 'Scheme 2, Lajpat Nagar, Alwar', lat: 27.5542, lng: 76.6251, emergency_phone: '+911442701222', trauma_ready: 1 },
  { id: 'hosp-alw-harish', code: 'ALW-HRS-04', name: 'Harish Hospital & Trauma Centre', category: 'Trauma & Multi', city: 'Alwar', area: 'Manu Marg', address: 'Manu Marg, Alwar', lat: 27.5610, lng: 76.6215, emergency_phone: '+911442339900', trauma_ready: 1 },
  { id: 'hosp-alw-mittal', code: 'ALW-MTL-05', name: 'Mittal Hospital Alwar', category: 'Multi-Specialty', city: 'Alwar', area: 'Bhagat Singh Circle', address: 'Bhagat Singh Circle, Alwar', lat: 27.5579, lng: 76.6177, emergency_phone: '+911442335544', trauma_ready: 1 },

  // Sikar (4)
  { id: 'hosp-skr-sk', code: 'SKR-SKH-01', name: 'SK Hospital (Shri Kalyan Govt Medical College)', category: 'Govt Apex Trauma', city: 'Sikar', area: 'Silver Jubilee Road', address: 'Silver Jubilee Road, Sikar', lat: 27.6142, lng: 75.1460, emergency_phone: '+911572251202', trauma_ready: 1 },
  { id: 'hosp-skr-mittal', code: 'SKR-MTL-02', name: 'Mittal Hospital Sikar', category: 'Multi-Specialty', city: 'Sikar', area: 'Station Road', address: 'Station Road, Sikar', lat: 27.6111, lng: 75.1372, emergency_phone: '+911572253111', trauma_ready: 1 },
  { id: 'hosp-skr-getwell', code: 'SKR-GTW-03', name: 'Getwell Hospital & Research Centre', category: 'Cardiac & Multi', city: 'Sikar', area: 'Piprali Road', address: 'Piprali Road, Sikar', lat: 27.6210, lng: 75.1588, emergency_phone: '+911572245600', trauma_ready: 1 },
  { id: 'hosp-skr-guru', code: 'SKR-GRK-04', name: 'Gurukripa Hospital Sikar', category: 'Trauma & Multi', city: 'Sikar', area: 'Jaipur Road / NH-52', address: 'NH-52 Jaipur Road, Sikar', lat: 27.5960, lng: 75.1520, emergency_phone: '+911572248100', trauma_ready: 1 },

  // Bhilwara (4)
  { id: 'hosp-bhl-mgh', code: 'BHL-MGH-01', name: 'Mahatma Gandhi District Hospital (Govt)', category: 'Govt Apex Trauma', city: 'Bhilwara', area: 'Gandhi Nagar', address: 'Hospital Road, Bhilwara', lat: 25.3468, lng: 74.6365, emergency_phone: '+911482232610', trauma_ready: 1 },
  { id: 'hosp-bhl-bbmh', code: 'BHL-BBM-02', name: 'Brijesh Banger Memorial Hospital', category: 'Multi-Specialty', city: 'Bhilwara', area: 'RC Vyas Colony', address: 'RC Vyas Colony, Bhilwara', lat: 25.3578, lng: 74.6391, emergency_phone: '+911482297501', trauma_ready: 1 },
  { id: 'hosp-bhl-keshav', code: 'BHL-KSH-03', name: 'Keshav Porwal Hospital Bhilwara', category: 'Cardiac & Multi', city: 'Bhilwara', area: 'Love Garden Road', address: 'Love Garden Road, Bhilwara', lat: 25.3490, lng: 74.6422, emergency_phone: '+911482241122', trauma_ready: 1 },
  { id: 'hosp-bhl-ramsnehi', code: 'BHL-RMS-04', name: 'Ramsnehi Chikitsalaya & Research Centre', category: 'Trust Multi-Specialty', city: 'Bhilwara', area: 'Nehru Road', address: 'Nehru Road, Bhilwara', lat: 25.3425, lng: 74.6311, emergency_phone: '+911482231255', trauma_ready: 1 },

  // Bharatpur (4)
  { id: 'hosp-bhr-rbm', code: 'BHR-RBM-01', name: 'RBM Hospital (Raj Bahadur Memorial Govt)', category: 'Govt Apex Trauma', city: 'Bharatpur', area: 'Circular Road', address: 'Circular Road, Bharatpur', lat: 27.2173, lng: 77.4951, emergency_phone: '+915644222845', trauma_ready: 1 },
  { id: 'hosp-bhr-digamber', code: 'BHR-DGM-02', name: 'Shree Digamber Hospital Bharatpur', category: 'Multi-Specialty', city: 'Bharatpur', area: 'Mathura Gate', address: 'NH-21 Agra Road, Bharatpur', lat: 27.2110, lng: 77.5130, emergency_phone: '+915644224100', trauma_ready: 1 },
  { id: 'hosp-bhr-jindal', code: 'BHR-JND-03', name: 'Jindal Super Speciality Hospital', category: 'Cardiac & Trauma', city: 'Bharatpur', area: 'Kumher Gate', address: 'Kumher Gate Road, Bharatpur', lat: 27.2215, lng: 77.4882, emergency_phone: '+915644226600', trauma_ready: 1 },
  { id: 'hosp-bhr-park', code: 'BHR-PRK-04', name: 'Park Hospital Bharatpur', category: 'Multi-Specialty', city: 'Bharatpur', area: 'NH-21 Bypass', address: 'NH-21 Jaipur-Agra Bypass, Bharatpur', lat: 27.2044, lng: 77.4795, emergency_phone: '+915644229900', trauma_ready: 1 }
];

const ALL_RAJASTHAN_HOSPITALS = [...JAIPUR_HOSPITALS, ...OTHER_RAJASTHAN_HOSPITALS];

const OTHER_RAJASTHAN_LOCATIONS = [
  { id: 'loc-jdh-1', city: 'Jodhpur', name: 'Sardarpura, Jodhpur', kind: 'Area', lat: 26.2768, lng: 73.0085 },
  { id: 'loc-jdh-2', city: 'Jodhpur', name: 'NH-62 Pali-Jodhpur Highway (Kudi Bhagtasni)', kind: 'Highway', lat: 26.2088, lng: 73.0277 },
  { id: 'loc-udr-1', city: 'Udaipur', name: 'Hiran Magri, Udaipur', kind: 'Area', lat: 24.5608, lng: 73.7195 },
  { id: 'loc-udr-2', city: 'Udaipur', name: 'NH-48 Udaipur-Ahmedabad Highway (Goverdhan Vilas)', kind: 'Highway', lat: 24.5364, lng: 73.6940 },
  { id: 'loc-kta-1', city: 'Kota', name: 'Talwandi / Vigyan Nagar, Kota', kind: 'Area', lat: 25.1540, lng: 75.8470 },
  { id: 'loc-kta-2', city: 'Kota', name: 'NH-52 Kota-Bundi Bypass Highway', kind: 'Highway', lat: 25.2380, lng: 75.8220 },
  { id: 'loc-ajm-1', city: 'Ajmer', name: 'Vaishali Nagar, Ajmer', kind: 'Area', lat: 26.4792, lng: 74.6228 },
  { id: 'loc-ajm-2', city: 'Ajmer', name: 'NH-48 Kishangarh-Ajmer Expressway', kind: 'Highway', lat: 26.5720, lng: 74.8550 },
  { id: 'loc-bkn-1', city: 'Bikaner', name: 'Sadul Ganj / Station Road, Bikaner', kind: 'Area', lat: 28.0155, lng: 73.3240 },
  { id: 'loc-alw-1', city: 'Alwar', name: 'Bhagat Singh Circle / Delhi-Mumbai Exp Link, Alwar', kind: 'Highway', lat: 27.5580, lng: 76.6200 },
  { id: 'loc-skr-1', city: 'Sikar', name: 'NH-52 Sikar-Reengus Highway', kind: 'Highway', lat: 27.5880, lng: 75.1590 },
  { id: 'loc-bhl-1', city: 'Bhilwara', name: 'NH-48 Bhilwara Bypass', kind: 'Highway', lat: 25.3510, lng: 74.6110 },
  { id: 'loc-bhr-1', city: 'Bharatpur', name: 'NH-21 Bharatpur-Agra Highway', kind: 'Highway', lat: 27.2110, lng: 77.5210 }
];

const ALL_RAJASTHAN_LOCATIONS = [
  ...JAIPUR_LOCATIONS.map((l) => ({ ...l, city: 'Jaipur' })),
  ...OTHER_RAJASTHAN_LOCATIONS
];

// Regional Fleet Seed for other Rajasthan cities (becomes dispatchable automatically when Admin enables that city!)
const REGIONAL_FLEET_SEED = [
  ['amb-jdh-1', 'RJ-19-EM-1901', 'Bhanwar Lal Bishnoi', '+919829111901', 'ALS', 'Jodhpur', 'AIIMS / Basni & NH-62 Pali Highway', 26.2407, 73.0056, 1, 'available', 4.9, 900, 26],
  ['amb-jdh-2', 'RJ-19-EM-1902', 'Gajendra Singh', '+919829111902', 'ICU', 'Jodhpur', 'MDM Hospital / Shastri Nagar, Jodhpur', 26.2654, 73.0091, 1, 'available', 4.8, 1400, 36],
  ['amb-udr-1', 'RJ-27-EM-2701', 'Narayan Lal Meena', '+919829222701', 'ALS', 'Udaipur', 'MB Hospital & NH-48 Udaipur Bypass', 24.5889, 73.6946, 1, 'available', 4.9, 900, 26],
  ['amb-udr-2', 'RJ-27-EM-2702', 'Hemant Suthar', '+919829222702', 'ICU', 'Udaipur', 'Geetanjali / Hiran Magri NH-8, Udaipur', 24.5459, 73.7330, 1, 'available', 4.8, 1400, 36],
  ['amb-kta-1', 'RJ-20-EM-2001', 'Dinesh Nagar', '+919829332001', 'ALS', 'Kota', 'MBS Hospital / Talwandi & NH-52, Kota', 25.1972, 75.8511, 1, 'available', 4.8, 900, 26],
  ['amb-ajm-1', 'RJ-01-EM-0101', 'Mukesh Rawat', '+919829440101', 'ALS', 'Ajmer', 'JLN Hospital & NH-48 Ajmer-Kishangarh', 26.4699, 74.6365, 1, 'available', 4.9, 900, 26],
  ['amb-bkn-1', 'RJ-07-EM-0701', 'Kishan Lal Swami', '+919829550701', 'ALS', 'Bikaner', 'PBM Hospital & NH-11 Bikaner', 28.0079, 73.3315, 1, 'available', 4.8, 900, 26],
  ['amb-alw-1', 'RJ-02-EM-0201', 'Satish Yadav', '+919829660201', 'ALS', 'Alwar', 'Rajiv Gandhi Govt Hospital & Delhi-Mumbai Exp', 27.5621, 76.6152, 1, 'available', 4.8, 900, 26],
  ['amb-skr-1', 'RJ-23-EM-2301', 'Subhash Dhaka', '+919829772301', 'BLS', 'Sikar', 'SK Hospital & NH-52 Sikar-Jaipur Hwy', 27.6142, 75.1460, 1, 'available', 4.8, 600, 18],
  ['amb-bhl-1', 'RJ-06-EM-0601', 'Prakash Sharma', '+919829880601', 'ALS', 'Bhilwara', 'MGH District Hospital & NH-48 Bhilwara', 25.3468, 74.6365, 1, 'available', 4.8, 900, 26],
  ['amb-bhr-1', 'RJ-05-EM-0501', 'Rajveer Singh', '+919829990501', 'ALS', 'Bharatpur', 'RBM Hospital & NH-21 Bharatpur-Agra Hwy', 27.2173, 77.4951, 1, 'available', 4.8, 900, 26]
];

module.exports = {
  RAJASTHAN_CITIES,
  ALL_RAJASTHAN_HOSPITALS,
  ALL_RAJASTHAN_LOCATIONS,
  REGIONAL_FLEET_SEED
};
