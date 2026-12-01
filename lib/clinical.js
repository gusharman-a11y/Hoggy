'use strict';
/* Patient mail (itinerary review r5, fix 6; spec Q5). A doctor forwards work mail, and an admission letter or a discharge
   summary can carry a "check-in", a "booking number" or a flight in the history. A document that reads as being about a
   patient creates nothing, and its original is not kept.
   Conservative on purpose: a false alarm costs the doctor a typed booking; a miss keeps a patient's details. So one strong
   marker (a record number, a date of birth, "Patient:", "discharge summary", an admission) is enough, and so are four
   different clinical words. Every pattern is bounded (no two open-ended runs side by side), so a hostile text costs linear
   time. */
const STRONG = [
  /\b(?:MRN|URN|IHI)\b/,                                                    /* record numbers, upper case only */
  /\bU\.?R\.?[ \t]{0,3}(?:number|no\.?|#)/i, /\bUR[ \t]{0,3}:[ \t]{0,3}\d/i,
  /\bNHI(?:[ \t]{0,3}(?:number|no\.?))?[ \t]{0,3}:?[ \t]{0,3}[A-Z]{3}[ \t]?\d{4}\b/i,   /* NZ National Health Index */
  /\bmedicare[ \t]{0,3}(?:card[ \t]{0,3})?(?:number|no\.?|#)/i,
  /\bD\.?O\.?B\b/, /\bdate of birth\b/i,
  /\bdischarge[ \t]{1,3}(?:summary|letter|date|plan|instructions)\b/i, /\bdischarged (?:home|from|on)\b/i,
  /\bpatient(?:'s)?(?:[ \t]{1,3}(?:name|details|id|number|no\.?))?[ \t]{0,3}:/i, /\bdear (?:patient|parent or guardian)\b/i,
  /\badmission[ \t]{1,3}(?:letter|confirmed|confirmation|details|date|time|number|instructions)\b/i, /\badmitted (?:under|to|on|for|via)\b/i,
  /\b(?:clinical (?:notes?|summary|history|details)|presenting complaint|history of presenting|past medical history|medical history|social history)\b/i,
  /^[ \t]{0,3}(?:diagnos[ie]s|allergies|medications?|procedure|operation|anaesthetic|impression|plan)[ \t]{0,3}:/im,
  /\breferral[ \t]{1,3}(?:letter|for|to)\b/i, /\breferring[ \t]{1,3}(?:doctor|practitioner|GP|clinician)\b/i,
  /\b(?:pathology|radiology|imaging)[ \t]{1,3}(?:results?|reports?)\b/i, /\bfasting from\b/i, /\bnil by mouth\b/i, /\bnext of kin\b/i
];
const WEAK = /\b(patients?|admitted|admission|allerg(?:y|ies)|procedures?|diagnos[ie]s|discharged?|wards?|theatre|surgeon|an(?:a)?esthe(?:tic|tist|sia)|hospital|clinic|referral|medications?|prognosis|fasting|inpatient|outpatient|pathology|radiology|treatment|symptoms?|GP)\b/gi;
function clinical(text) {
  const t = String(text || '').slice(0, 300000);
  if (STRONG.some(r => r.test(t))) return true;
  const seen = new Set(); let n = 0;
  for (const m of t.matchAll(WEAK)) { seen.add(m[1].toLowerCase().replace(/s$/, '').replace(/ies$/, 'y')); if (seen.size >= 4) return true; if (++n > 2000) break; }
  return false;
}
module.exports = { clinical };
