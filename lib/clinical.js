'use strict';
/* Patient mail (itinerary review r5 fix 6, reshaped by review r5b fix 2 and decision 1). A doctor forwards work mail;
   a referral or a discharge summary can carry a "check-in", a booking number or a flight in the history.
   Words alone cannot tell a patient's letter from a doctor's booking: a doctor's own mail is full of clinical words, and
   every international booking mentions a date of birth. So the rule has three parts:
   (a) here: drop, and keep nothing, only on markers that travel mail never carries (record numbers, a "Patient:" label,
       a discharge summary, a pathology report);
   (b) in the readers: everything else is judged as a booking (a whole booking, both flight times, valid dates, whose
       name is on it), so a letter does not become one;
   (c) what still gets through waits in review, never files itself, and "Not mine" deletes it.
   Every pattern is bounded (no two open-ended runs side by side), so a hostile text costs linear time. */
const MARKERS = [
  /\b(?:MRN|URN|IHI)\b/,                                                     /* record numbers, upper case only */
  /\bNHI\b/,                                                                 /* NZ National Health Index */
  /\bUR(?:[ \t]{0,3}(?:number|no\b\.?|#|:)|[ \t]{1,3}\d)/,                   /* "UR number", "UR no.", "UR:", "UR 4471882" */
  /\bmedicare[ \t]{1,3}(?:card[ \t]{1,3})?(?:number|no\b\.?|#)/i,
  /^[ \t]{0,3}patient(?:'s)?(?:[ \t]{1,3}(?:name|details|id))?[ \t]{0,3}:/im, /\bdear patient\b/i, /\bdiagnosis[ \t]{0,3}:/i, /* "Patient:" only as a label at the start of a line (slice 4 B) */
  /\bdischarge[ \t]{1,3}(?:summary|letter)\b/i, /\breferral[ \t]{1,3}letter\b/i,
  /\b(?:pathology|radiology)[ \t]{1,3}(?:reports?|results?)\b/i,
  /\bnil by mouth\b/i /* "next of kin" is gone: international bookings ask for one (slice 4 A) */
];
/* Rule C (slice 4): the drop does not apply when the reading is plainly the doctor's own booking: a passenger or guest
   with the account holder's surname, or a multi-day event from a calendar file (a conference whose programme names
   "pathology reports"). The caller (lib/itinerary-ingest.js) decides with the readings in hand. */
function clinical(text) { const t = String(text || '').slice(0, 300000); return MARKERS.some(r => r.test(t)); }
module.exports = { clinical, MARKERS };
