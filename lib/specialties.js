/* Canonical specialty names for the browser and server: a bundled copy of tools/specialties.json (canonical list and
   variant -> canonical map; tests/rated.test.js fails if the two drift apart). Used by app.js to move a saved profile
   specialty such as "Anaesthesiology" to its canonical name ("Anaesthesia"), once.
   After tools/specialties.json changes, copy its `canonical` and `map` into DATA below (the drift test says when). */
(function (root) {
'use strict';
const DATA = {"canonical":["Addiction Medicine","Allergy & Immunology","Allied Health","Anaesthesia","Cardiology","Cardiothoracic Surgery","Clinical Pharmacology & Toxicology","Critical Care","Dentistry","Dermatology","Emergency Medicine","Endocrinology","Forensic Medicine","Gastroenterology","General Medicine","General Practice","Genetics","Geriatrics","Haematology","Hand Surgery","Health Informatics","Health Management","Health Services Research","Immunology","Indigenous Health","Infectious Disease","Internal Medicine","Medical Education","Medical Ethics","Medical Physics","Medical Research","Nephrology","Neurology","Neurosurgery","Nuclear Medicine","Nursing","Nutrition","Obesity Medicine","Obstetrics & Gynaecology","Occupational Medicine","Oncology","Ophthalmology","Optometry","Oral & Maxillofacial Surgery","Orthopaedics","Otolaryngology (ENT)","Paediatric Surgery","Paediatrics","Pain Medicine","Palliative Care","Pathology","Pharmacy","Plastic Surgery","Psychiatry","Public Health","Radiation Oncology","Radiology","Rehabilitation Medicine","Reproductive Medicine","Respiratory","Rheumatology","Sexual Health","Sleep Medicine","Spine Surgery","Sports Medicine","Surgery","Transplantation","Urology","Vascular Medicine","Vascular Surgery","Wound Care"],"map":{"Allergy and Immunology":"Allergy & Immunology","Anaesthesiology":"Anaesthesia","Anesthesiology":"Anaesthesia","Anesthesia":"Anaesthesia","Bariatric Surgery":"Surgery","Biochemistry & Molecular Biology":"Medical Research","Breast Imaging":"Radiology","Breast Surgery":"Surgery","Burn Care":"Plastic Surgery","Burns and Plastic Surgery":"Plastic Surgery","Cardiovascular Medicine":"Cardiology","Clinical Biochemistry":"Pathology","Clinical Nutrition":"Nutrition","Clinical Pharmacology":"Clinical Pharmacology & Toxicology","Colorectal Surgery":"Surgery","Critical Care Nursing":"Nursing","Diabetes":"Endocrinology","Diabetes Education":"Endocrinology","Digital Health":"Health Informatics","Emergency":"Emergency Medicine","Emergency Nursing":"Nursing","Endocrine Surgery":"Surgery","Endocrinology & Diabetes":"Endocrinology","ENT":"Otolaryngology (ENT)","Family Medicine":"General Practice","Family Planning":"Sexual Health","Forensic Psychiatry":"Psychiatry","Gastroenterology Nursing":"Nursing","Gastrointestinal Oncology":"Oncology","Gene and Cell Therapy":"Genetics","Gene Therapy":"Genetics","GP":"General Practice","Gynaecologic Oncology":"Oncology","Gynaecological Oncology":"Oncology","Gynaecology":"Obstetrics & Gynaecology","Haematological Oncology":"Haematology","Haematology & Oncology":"Haematology","Health Economics":"Health Services Research","Hepatology":"Gastroenterology","Hospital Medicine":"Internal Medicine","Hypertension":"Cardiology","Imaging Informatics":"Health Informatics","Infection Control":"Infectious Disease","Infection Prevention":"Infectious Disease","Infectious Diseases":"Infectious Disease","Interventional Radiology":"Radiology","Laboratory Medicine":"Pathology","Maxillofacial Surgery":"Oral & Maxillofacial Surgery","Medical Decision Making":"Health Services Research","Medical Policy":"Health Management","Mental Health":"Psychiatry","Microbiology":"Pathology","Midwifery":"Obstetrics & Gynaecology","Molecular Pathology":"Pathology","Neonatal Nursing":"Nursing","Neonatology":"Paediatrics","Nephrology Nursing":"Nursing","Neuro-oncology":"Oncology","Neuro-Oncology":"Oncology","Neurocritical Care":"Critical Care","Neurointervention":"Radiology","Neuroradiology":"Radiology","Neuroscience":"Neurology","Neuroscience Nursing":"Nursing","Nurse Anaesthesia":"Nursing","Nurse Practitioner Practice":"Nursing","Nursing Leadership":"Nursing","Nutrition Science":"Nutrition","Obstetric Nursing":"Nursing","Obstetrics":"Obstetrics & Gynaecology","Obstetrics and Gynaecology":"Obstetrics & Gynaecology","Obstetrics and Gynecology":"Obstetrics & Gynaecology","Occupational Therapy":"Allied Health","Oncology Nursing":"Nursing","Optometry & Ophthalmology":"Optometry","Oral and Maxillofacial Surgery":"Oral & Maxillofacial Surgery","Orthopedics":"Orthopaedics","Otolaryngology":"Otolaryngology (ENT)","Paediatric Critical Care":"Paediatrics","Paediatric Endocrinology":"Paediatrics","Paediatric Gastroenterology":"Paediatrics","Paediatric Infectious Diseases":"Paediatrics","Paediatric Neurology":"Paediatrics","Paediatric Nursing":"Nursing","Paediatric Oncology":"Paediatrics","Paediatric Radiology":"Radiology","Paediatric Urology":"Paediatric Surgery","Paramedicine":"Allied Health","Pediatric Nursing":"Nursing","Pediatrics":"Paediatrics","Perianesthesia Nursing":"Nursing","Pharmacy Education":"Pharmacy","Physical Therapy":"Allied Health","Physiotherapy & Rehabilitation":"Allied Health","Preventive Medicine":"Public Health","Primary Care":"General Practice","Psychiatric Nursing":"Nursing","Psychology":"Allied Health","Public Health Research":"Public Health","Pulmonary Vascular Disease":"Respiratory","Pulmonology":"Respiratory","Rehabilitation":"Rehabilitation Medicine","Respiratory & Critical Care":"Respiratory","Respiratory Medicine":"Respiratory","Rural Health":"General Practice","Rural Medicine":"General Practice","Sexual Medicine":"Sexual Health","Skin Cancer Medicine":"Dermatology","Speech Pathology":"Allied Health","Surgical Oncology":"Oncology","Thoracic Surgery":"Cardiothoracic Surgery","Toxicology":"Clinical Pharmacology & Toxicology","Transfusion Medicine":"Haematology","Trauma Surgery":"Surgery","Travel Medicine":"Infectious Disease","Wilderness Medicine":"Emergency Medicine","Women's Health":"Obstetrics & Gynaecology"}};
const CANON = new Set(DATA.canonical);
/* same loose key as tools/specialties.js: case, spacing, punctuation, "and" vs "&", US vs AU spelling, simple plurals */
const loose = s => String(s).toLowerCase()
  .replace(/\bpediatr/g, 'paediatr').replace(/\banesth/g, 'anaesth').replace(/gynec/g, 'gynaec').replace(/\bhematol/g, 'haematol')
  .replace(/\borthoped/g, 'orthopaed').replace(/\btumor/g, 'tumour').replace(/\besophag/g, 'oesophag')
  .replace(/\band\b/g, '&').replace(/[^a-z0-9&]+/g, '').replace(/(ies|s)$/, '');
const LOOSE = new Map();
for (const c of DATA.canonical) LOOSE.set(loose(c), c);
for (const [v, c] of Object.entries(DATA.map)) if (CANON.has(c) && !LOOSE.has(loose(v))) LOOSE.set(loose(v), c);
/* canonical name, or null when unknown */
function canon(s) {
  if (s == null) return null;
  const t = String(s).trim().replace(/\s+/g, ' ');
  if (CANON.has(t)) return t;
  if (Object.prototype.hasOwnProperty.call(DATA.map, t)) return DATA.map[t];
  return LOOSE.get(loose(t)) || null;
}
/* The doctor's CPD home (improve item 6): the college that runs CPD for each canonical specialty, for Australia and (where it
   differs) New Zealand. '' = no medical college to name (non-medical professions, or a field without one); the app then
   says "set your college". GPs: RACGP in Australia (ACRRM is the other choice, in Settings), RNZCGP in New Zealand. */
const COLLEGE = {
  'Addiction Medicine': 'RACP', 'Allergy & Immunology': 'RACP', 'Allied Health': '', Anaesthesia: 'ANZCA', Cardiology: 'RACP', 'Cardiothoracic Surgery': 'RACS',
  'Clinical Pharmacology & Toxicology': 'RACP', 'Critical Care': 'CICM', Dentistry: '', Dermatology: 'ACD', 'Emergency Medicine': 'ACEM', Endocrinology: 'RACP',
  'Forensic Medicine': 'RCPA', Gastroenterology: 'RACP', 'General Medicine': 'RACP', 'General Practice': 'RACGP', Genetics: 'RACP', Geriatrics: 'RACP',
  Haematology: 'RACP', 'Hand Surgery': 'RACS', 'Health Informatics': '', 'Health Management': 'RACMA', 'Health Services Research': '', Immunology: 'RACP',
  'Indigenous Health': 'RACGP', 'Infectious Disease': 'RACP', 'Internal Medicine': 'RACP', 'Medical Education': '', 'Medical Ethics': '', 'Medical Physics': '',
  'Medical Research': '', Nephrology: 'RACP', Neurology: 'RACP', Neurosurgery: 'RACS', 'Nuclear Medicine': 'RACP', Nursing: '', Nutrition: '',
  'Obesity Medicine': 'RACP', 'Obstetrics & Gynaecology': 'RANZCOG', 'Occupational Medicine': 'RACP', Oncology: 'RACP', Ophthalmology: 'RANZCO', Optometry: '',
  'Oral & Maxillofacial Surgery': 'RACS', Orthopaedics: 'RACS', 'Otolaryngology (ENT)': 'RACS', 'Paediatric Surgery': 'RACS', Paediatrics: 'RACP',
  'Pain Medicine': 'ANZCA', 'Palliative Care': 'RACP', Pathology: 'RCPA', Pharmacy: '', 'Plastic Surgery': 'RACS', Psychiatry: 'RANZCP', 'Public Health': 'RACP',
  'Radiation Oncology': 'RANZCR', Radiology: 'RANZCR', 'Rehabilitation Medicine': 'RACP', 'Reproductive Medicine': 'RANZCOG', Respiratory: 'RACP',
  Rheumatology: 'RACP', 'Sexual Health': 'RACP', 'Sleep Medicine': 'RACP', 'Spine Surgery': 'RACS', 'Sports Medicine': 'ACSEP', Surgery: 'RACS',
  Transplantation: 'RACP', Urology: 'RACS', 'Vascular Medicine': 'RACP', 'Vascular Surgery': 'RACS', 'Wound Care': ''
};
const COLLEGE_NZ = { 'General Practice': 'RNZCGP', 'Indigenous Health': 'RNZCGP', Dermatology: 'NZDS' };
/* country: 'AU', 'NZ', 'Australia' or 'New Zealand'; elsewhere no college is named (Australian and NZ colleges only) */
function collegeFor(specialty, country) {
  const c = String(country || 'AU'), nz = c === 'NZ' || c === 'New Zealand', sp = canon(specialty) || specialty;
  if (!nz && c !== 'AU' && c !== 'Australia') return '';
  return nz && Object.prototype.hasOwnProperty.call(COLLEGE_NZ, sp) ? COLLEGE_NZ[sp] : (COLLEGE[sp] || '');
}
/* home city and airport from the state or region chosen at sign-up (capital city); null when the place says nothing */
const HOME_AU = { NSW: ['Sydney', 'SYD'], VIC: ['Melbourne', 'MEL'], QLD: ['Brisbane', 'BNE'], WA: ['Perth', 'PER'], SA: ['Adelaide', 'ADL'], TAS: ['Hobart', 'HBA'], ACT: ['Canberra', 'CBR'], NT: ['Darwin', 'DRW'] };
const HOME_NZ = { Auckland: ['Auckland', 'AKL'], Wellington: ['Wellington', 'WLG'], Canterbury: ['Christchurch', 'CHC'], Otago: ['Dunedin', 'DUD'], Waikato: ['Hamilton', 'HLZ'], Nelson: ['Nelson', 'NSN'] };
function homeFor(country, region) {
  const c = String(country || ''), t = c === 'Australia' || c === 'AU' ? HOME_AU[region] : c === 'New Zealand' || c === 'NZ' ? HOME_NZ[region] : null;
  return t ? { city: t[0], airport: t[1] } : null;
}
const api = { DATA, CANON, canon, COLLEGE, COLLEGE_NZ, collegeFor, homeFor, HOME_AU, HOME_NZ };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HoggySpecialties = api;
})(typeof window !== 'undefined' ? window : globalThis);
