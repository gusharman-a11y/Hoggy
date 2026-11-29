# Course refresh 2026-11-29

Run: `node tools/refresh-courses.js`. Sessions before: 3601, after: 3696. Added 3, updated 104, unchanged 438, removed 13, kept from failed sources 0.

check-courses: courses: 282, sessions: 3696, errors: 0, warnings: 25

## Sources

| Source | Status | Rows read | Sessions | URL |
|---|---|---|---|---|
| APLS Australia (Arlo API) | ok | 74 | 74 | <https://apls.arlo.co/api/2012-02-01/pub/resources/eventsearch/?fields=EventID,EventTemplateID,Name,Code,StartDateTime,EndDateTime,Location,IsFull,PlacesRemaining,AdvertisedOffers,RegistrationInfo,ViewUri,Summary&top=200> |
| ARC course-dates page | ok | 490 | 410 | <https://www.resus.org.au/training-and-education/advanced-life-support-courses/course-dates> |
| ACRRM als | ok | 20 | 20 | <https://www.acrrm.org.au/courses/face-to-face/als> |
| ACRRM rest | ok | 19 | 19 | <https://www.acrrm.org.au/courses/face-to-face/rest> |
| ACRRM paediatric-emergencies-for-rural-generalists | ok | 9 | 9 | <https://www.acrrm.org.au/courses/face-to-face/paediatric-emergencies-for-rural-generalists> |
| ACRRM advanced-neonatal-resuscitation | ok | 3 | 3 | <https://www.acrrm.org.au/courses/face-to-face/advanced-neonatal-resuscitation> |
| ACRRM reot | ok | 6 | 6 | <https://www.acrrm.org.au/courses/face-to-face/reot> |
| NZDA course portal (NZRC CORE) | ok | 4 | 4 | <https://www.nzda.org.nz/education/courses-events/search-events?title=core> |

## x10 source runs

| Source | Status | Sessions (new file / held) |
|---|---|---|
| resus | ok | 269 / 279 |
| womens-gp | ok | 527 / 536 |
| intl | ok | 2059 / 2072 |

merge-courses: conf-courses: +2 types, +2 sessions; resus: +23 types, +269 sessions, 75 updates; womens-gp: +60 types, +527 sessions; intl: +39 types, +1996 sessions, 44 duplicates, 19 refused; acco: +4 types, +4 sessions; alfred-icu: +7 types, +16 sessions; apls-nz: +0 types, +14 sessions; aunz-wave2: +6 types, +51 sessions, 1 duplicates; aunz-wave4: +2 types, +12 sessions; aunz-wave6: +2 types, +2 sessions; aunz-wave7: +26 types, +55 sessions; courses13: +41 types, +70 sessions, 22 on another source's course; emugs-nz: +1 types, +2 sessions; healthcert-aesthetic: +3 types, +6 sessions; healthcert-masterclass: +2 types, +2 sessions; lightbox-radiology: +5 types, +18 sessions; rmh-courses: +4 types, +12 sessions; scssc: +4 types, +16 sessions, 1 finished; swslhd-liverpool: +2 types, +2 sessions; ten360: +12 types, +27 sessions; zedu-ultrasound: +26 types, +101 sessions, 2 finished; fixes: 72 course patches, 53 length variants folded, 20 marked closed

### Rows not used

- ARC course-dates page: {"reason":"no start date","title":"Advanced Life Support Level 1 (1-Day Course) - Melbourne","dateCell":"Sunday 1 Nov"}

## Added (3: als2 1, nzrc-core-advanced 2)

- `als2-acrrm-qld-brisbane-2027-01-09` 2027-01-09 Brisbane QLD · ACRRM (Australian College of Rural and Remote Medicine)
- `nzrc-core-advanced-wellington-wellington-2026-12-05-triple-one-care-ltd` 2026-12-05 Wellington Wellington · Triple One Care Ltd
- `nzrc-core-advanced-waikato-bop-te-rapa-2026-12-12-emcare-services-limited` 2026-12-12 Te Rapa Waikato/Bop · Emcare Services Limited

## Updated (104)

- `apls-full-nsw-sydney-2027-02-17`: placesRemaining 11 → 9
- `apls-full-act-canberra-2027-02-25`: placesRemaining 16 → 15
- `apls-full-nsw-campbelltown-2027-03-02`: placesRemaining 17 → 16
- `apls-refresher-vic-melbourne-2027-03-23`: placesRemaining 6 → 2
- `apls-full-sa-adelaide-2027-04-07`: placesRemaining 17 → 16
- `apls-full-nt-darwin-2027-04-28`: placesRemaining 12 → 11
- `apls-full-qld-brisbane-2027-05-05`: placesRemaining 22 → 21
- `apls-full-wa-scarborough-2027-05-13`: placesRemaining 23 → 18
- `apls-full-qld-cairns-2027-06-17`: placesRemaining 21 → 20
- `apls-full-nsw-sydney-2027-07-23`: placesRemaining 19 → 18
- `als2-qld-townsville-2027-02-06-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als1-qld-townsville-2027-04-17-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-qld-townsville-2027-06-05-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-qld-townsville-2027-11-06-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als1-qld-townsville-2027-12-04-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-recert-sa-hindmarsh-2026-12-04-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als1-sa-hindmarsh-2026-12-05-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-sa-hindmarsh-2026-12-10-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als1-sa-hindmarsh-2027-02-03-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-sa-hindmarsh-2027-02-04-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als1-sa-hindmarsh-2027-02-26-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-recert-sa-hindmarsh-2027-02-27-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-sa-hindmarsh-2027-03-13-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als1-sa-hindmarsh-2027-03-19-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als1-sa-hindmarsh-2027-04-10-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-sa-hindmarsh-2027-04-29-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als1-sa-hindmarsh-2027-05-07-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-sa-hindmarsh-2027-05-29-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-recert-sa-hindmarsh-2027-06-18-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als1-sa-hindmarsh-2027-06-19-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-sa-hindmarsh-2027-06-24-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als1-sa-hindmarsh-2027-08-05-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-sa-hindmarsh-2027-08-12-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-recert-sa-hindmarsh-2027-09-03-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-sa-hindmarsh-2027-12-02-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als1-sa-hindmarsh-2027-12-09-advanced-resuscitation-training`: priceNote — → —; providerBookingUrl — → —
- `als2-wa-osborne-park-2026-11-28-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2026-12-01-medical-training-solutions-wa`: priceNote — → —; placesRemaining — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2026-12-10-medical-training-solutions-wa`: priceNote — → —; placesRemaining — → —; providerBookingUrl — → —
- `als2-wa-osborne-park-2026-12-12-medical-training-solutions-wa`: priceNote — → —; placesRemaining — → —; providerBookingUrl — → —
- `als2-wa-osborne-park-2027-01-16-medical-training-solutions`: priceNote — → —; placesRemaining — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-01-21-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-01-30-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-02-09-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-recert-wa-osborne-park-2027-02-13-medical-training-solutions`: priceNote — → —; placesRemaining — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-02-25-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-wa-osborne-park-2027-02-27-medical-training-solutions`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-03-10-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-wa-osborne-park-2027-03-20-medical-training-solutions`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-03-23-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-04-03-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-wa-osborne-park-2027-04-10-medical-training-solutions`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-04-13-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-04-29-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-wa-osborne-park-2027-05-01-medical-training-solutions`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-05-18-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-recert-wa-osborne-park-2027-05-22-medical-training-solutions`: priceNote — → —; placesRemaining — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-05-27-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-wa-osborne-park-2027-05-29-medical-training-solutions`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-06-10-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-recert-wa-osborne-park-2027-06-12-medical-training-solutions`: priceNote — → —; providerBookingUrl — → —
- `als2-wa-osborne-park-2027-06-26-medical-training-solutions`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-07-03-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-07-14-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-07-20-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-07-24-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-wa-osborne-park-2027-07-31-medical-training-solutions`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-08-05-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-08-10-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-08-21-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-08-25-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-08-31-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-wa-osborne-park-2027-09-04-medical-training-solutions`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-09-14-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-recert-wa-osborne-park-2027-09-18-medical-training-solutions`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-09-22-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-09-29-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-10-09-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-wa-osborne-park-2027-10-23-medical-training-solutions`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-10-28-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-11-09-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-11-13-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-wa-osborne-park-2027-11-20-medical-training-solutions`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-11-24-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-wa-osborne-park-2027-12-04-medical-training-solutions`: priceNote — → —; providerBookingUrl — → —
- `als1-wa-osborne-park-2027-12-11-medical-training-solutions-wa`: priceNote — → —; providerBookingUrl — → —
- `als2-acrrm-qld-brisbane-2027-01-10`: seatsStatus — → waitlist; placesRemaining — → 0; bookingUrl https://mycollege.acrrm.org.au/express-interest/express-interest-in-courses-als → https://mycollege.acrrm.org.au/search/find-college-event/details?ID=43558; datesQuote Sun, 10 Jan 2027 \| Advanced Life Support Level 2 (ALS2) \| Brisbane QLD \| CPD Hours 15 \|… → Sun, 10 Jan 2027 \| Advanced Life Support Level 2 (ALS2) \| Brisbane QLD \| CPD Hours 15 \|…
- `als2-acrrm-vic-melbourne-2027-02-07`: placesRemaining 4 → 1; datesQuote Sun, 07 Feb 2027 \| Advanced Life Support Level 2 (ALS2) \| Melbourne VIC \| CPD Hours 15 … → Sun, 07 Feb 2027 \| Advanced Life Support Level 2 (ALS2) \| Melbourne VIC \| CPD Hours 15 …
- `als2-acrrm-wa-perth-2027-02-19`: placesRemaining 16 → 14; datesQuote Fri, 19 Feb 2027 \| Advanced Life Support Level 2 (ALS2) \| Perth WA \| CPD Hours 15 \| Mem… → Fri, 19 Feb 2027 \| Advanced Life Support Level 2 (ALS2) \| Perth WA \| CPD Hours 15 \| Mem…
- `als2-acrrm-nt-darwin-2027-02-26`: placesRemaining 15 → 13; datesQuote Fri, 26 Feb 2027 \| Advanced Life Support Level 2 (ALS2) \| Darwin NT \| CPD Hours 15 \| Me… → Fri, 26 Feb 2027 \| Advanced Life Support Level 2 (ALS2) \| Darwin NT \| CPD Hours 15 \| Me…
- `als2-acrrm-sa-adelaide-2027-04-16`: placesRemaining 17 → 16; datesQuote Fri, 16 Apr 2027 \| Advanced Life Support Level 2 (ALS2) \| Adelaide SA \| CPD Hours 15 \| … → Fri, 16 Apr 2027 \| Advanced Life Support Level 2 (ALS2) \| Adelaide SA \| CPD Hours 15 \| …
- `als2-acrrm-qld-warwick-2027-05-08`: placesRemaining 20 → 19; datesQuote Sat, 08 May 2027 \| Advanced Life Support Level 2 (ALS2) \| Warwick QLD \| CPD Hours 15 \| … → Sat, 08 May 2027 \| Advanced Life Support Level 2 (ALS2) \| Warwick QLD \| CPD Hours 15 \| …
- `als2-acrrm-qld-brisbane-2027-05-21`: placesRemaining 11 → 10; datesQuote Fri, 21 May 2027 \| Advanced Life Support Level 2 (ALS2) \| Brisbane QLD \| CPD Hours 15 \|… → Fri, 21 May 2027 \| Advanced Life Support Level 2 (ALS2) \| Brisbane QLD \| CPD Hours 15 \|…
- `als2-acrrm-qld-dalby-2027-06-12`: placesRemaining 18 → 17; datesQuote Sat, 12 Jun 2027 \| Advanced Life Support Level 2 (ALS2) \| Dalby QLD \| CPD Hours 15 \| Me… → Sat, 12 Jun 2027 \| Advanced Life Support Level 2 (ALS2) \| Dalby QLD \| CPD Hours 15 \| Me…
- `als2-acrrm-vic-melbourne-2027-06-25`: placesRemaining 16 → 14; datesQuote Fri, 25 Jun 2027 \| Advanced Life Support Level 2 (ALS2) \| Melbourne VIC \| CPD Hours 15 … → Fri, 25 Jun 2027 \| Advanced Life Support Level 2 (ALS2) \| Melbourne VIC \| CPD Hours 15 …
- `acrrm-rest-qld-brisbane-2027-02-06`: placesRemaining 18 → 17; datesQuote Sat, 06 Feb 2027 \| Rural Emergency Skills Training (REST) \| Brisbane QLD \| CPD Hours 28… → Sat, 06 Feb 2027 \| Rural Emergency Skills Training (REST) \| Brisbane QLD \| CPD Hours 28…
- `acrrm-rest-qld-brisbane-2027-03-19`: placesRemaining 16 → 15; datesQuote Fri, 19 Mar 2027 \| Rural Emergency Skills Training (REST) \| Brisbane QLD \| CPD Hours 28… → Fri, 19 Mar 2027 \| Rural Emergency Skills Training (REST) \| Brisbane QLD \| CPD Hours 28…
- `acrrm-rest-qld-warwick-2027-03-20`: placesRemaining 20 → 18; datesQuote Sat, 20 Mar 2027 \| Rural Emergency Skills Training (REST) \| Warwick QLD \| CPD Hours 28 … → Sat, 20 Mar 2027 \| Rural Emergency Skills Training (REST) \| Warwick QLD \| CPD Hours 28 …
- `acrrm-rest-vic-melbourne-2027-04-23`: placesRemaining 18 → 16; datesQuote Fri, 23 Apr 2027 \| Rural Emergency Skills Training (REST) \| Melbourne VIC \| CPD Hours 2… → Fri, 23 Apr 2027 \| Rural Emergency Skills Training (REST) \| Melbourne VIC \| CPD Hours 2…
- `acrrm-paediatric-emergencies-wa-perth-2027-01-27`: placesRemaining 17 → 15; datesQuote Wed, 27 Jan 2027 \| Paediatric Emergencies for Rural Generalists - Perth 27-28 Jan 2027 … → Wed, 27 Jan 2027 \| Paediatric Emergencies for Rural Generalists - Perth 27-28 Jan 2027 …
- `acrrm-paediatric-emergencies-qld-dalby-2027-08-14`: placesRemaining 20 → 19; datesQuote Sat, 14 Aug 2027 \| Paediatric Emergencies for Rural Generalists - Dalby 14-15 August 20… → Sat, 14 Aug 2027 \| Paediatric Emergencies for Rural Generalists - Dalby 14-15 August 20…
- `acrrm-reot-qld-brisbane-2026-12-08`: seatsStatus — → open; placesRemaining — → 3; bookingUrl https://mycollege.acrrm.org.au/express-interest/express-interest-in-courses-reot → https://mycollege.acrrm.org.au/search/find-college-event/details?ID=41862; datesQuote Tue, 08 Dec 2026 \| Rural Emergency Obstetrics Training (REOT) \| Brisbane QLD \| CPD Hour… → Tue, 08 Dec 2026 \| Rural Emergency Obstetrics Training (REOT) \| Brisbane QLD \| CPD Hour…
- `acrrm-reot-qld-townsville-2027-05-08`: placesRemaining 20 → 19; datesQuote Sat, 08 May 2027 \| Rural Emergency Obstetrics Training (REOT) \| Townsville QLD \| CPD Ho… → Sat, 08 May 2027 \| Rural Emergency Obstetrics Training (REOT) \| Townsville QLD \| CPD Ho…
- `nzrc-core-advanced-otago-central-dunedin-2026-12-05-emcare-services-limited`: priceNote — → —; providerBookingUrl — → —

## Removed (13; logged in data/courses/removed-log.json)

- `als2-vic-fitzroy-2026-11-24-st-vincent-s-hospital-melbourne` 2026-11-24 Fitzroy VIC: finished
- `als2-vic-geelong-2026-11-24-revise-simulation-centre` 2026-11-24 Geelong VIC: finished
- `als1-sa-elizabeth-vale-2026-11-25-nalhn` 2026-11-25 Elizabeth Vale SA: finished
- `als1-vic-box-hill-2026-11-25-citi-medical` 2026-11-25 Box Hill VIC: finished
- `als2-nsw-sydney-2026-11-25-parasol-emt-pty-ltd` 2026-11-25 Sydney NSW: finished
- `als1-nsw-prestons-2026-11-26-code-blue-medical` 2026-11-26 Prestons NSW: finished
- `als1-nsw-greenwich-2026-11-27-code-blue-medical` 2026-11-27 Greenwich NSW: finished
- `als1-qld-brisbane-2026-11-27-parasol-emt-pty-ltd` 2026-11-27 Brisbane QLD: finished
- `nzrc-core-advanced-auckland-albany-2026-11-27-emcare-services-limited` 2026-11-27 Albany Auckland: finished
- `als1-nsw-north-sydney-2026-11-28-mater-hospital` 2026-11-28 North Sydney NSW: finished
- `als1-wa-belmont-2026-11-28-st-john-wa` 2026-11-28 Belmont WA: finished
- `nzrc-core-advanced-otago-palmerston-north-2026-11-28-emcare-services-limited` 2026-11-28 Palmerston North Otago: finished
- `apls-full-vic-melbourne-2026-12-11` 2026-12-11 Melbourne VIC: no longer listed on the source page (cancelled, moved or unlisted)
