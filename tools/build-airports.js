#!/usr/bin/env node
'use strict';
/* Builds data/airports.json (itinerary spec 4.5): the airports a doctor in Australia or New Zealand realistically flies
   through, each with its IANA time zone. Run by hand when the list needs a refresh; tests never call it.
     NODE_USE_ENV_PROXY=1 node tools/build-airports.js [airports.csv zone.tab]
   Sources, both public domain:
   - OurAirports airports.csv, https://davidmegginson.github.io/ourairports-data/airports.csv (released to the public domain;
     the repository's LICENSE is the Unlicense). Gives IATA code, name, town, country, region and coordinates. No time zones.
   - IANA tz zone.tab, https://raw.githubusercontent.com/eggert/tz/main/zone.tab ("This file is in the public domain").
     Gives each zone's country and principal location.
   Rows: every Australian and New Zealand airport with scheduled service and an IATA code; every large airport in the world
   with scheduled service; medium airports with scheduled service in the Pacific islands, which AU/NZ doctors fly to for
   meetings and outreach, and Christmas and Cocos islands; in Russia only Moscow's and St Petersburg's. Time zone:
   Australia and New Zealand by state (two airports by code), the US and Canada by state or province (a few airports by
   code, where a state is split), Spain, Papua New Guinea, Brazil, Indonesia, DR Congo and Chile by region, French Polynesia by code, Germany, China and Kosovo one zone each,
   everywhere else the zone of that country whose principal location is nearest. Every zone must be one Node's Intl accepts, and SPOT below must hold. */
const fs = require('node:fs'), path = require('node:path');
const OUT = path.join(__dirname, '..', 'data', 'airports.json');
const SRC = { airports: 'https://davidmegginson.github.io/ourairports-data/airports.csv', zones: 'https://raw.githubusercontent.com/eggert/tz/main/zone.tab' };

const AU = { 'AU-NSW': 'Australia/Sydney', 'AU-ACT': 'Australia/Sydney', 'AU-VIC': 'Australia/Melbourne', 'AU-QLD': 'Australia/Brisbane', 'AU-SA': 'Australia/Adelaide', 'AU-WA': 'Australia/Perth', 'AU-NT': 'Australia/Darwin', 'AU-TAS': 'Australia/Hobart' };
const AU_CODE = { BHQ: 'Australia/Broken_Hill', LDH: 'Australia/Lord_Howe' }; /* Broken Hill keeps South Australian time; Lord Howe its own */
const NZ_CODE = { CHT: 'Pacific/Chatham' };
const US = { AL: 'Chicago', AK: 'Anchorage', AZ: 'Phoenix', AR: 'Chicago', CA: 'Los_Angeles', CO: 'Denver', CT: 'New_York', DE: 'New_York', DC: 'New_York', FL: 'New_York', GA: 'New_York', ID: 'Boise', IL: 'Chicago', IN: 'Indiana/Indianapolis',
  IA: 'Chicago', KS: 'Chicago', KY: 'Kentucky/Louisville', LA: 'Chicago', ME: 'New_York', MD: 'New_York', MA: 'New_York', MI: 'Detroit', MN: 'Chicago', MS: 'Chicago', MO: 'Chicago', MT: 'Denver', NE: 'Chicago', NV: 'Los_Angeles', NH: 'New_York',
  NJ: 'New_York', NM: 'Denver', NY: 'New_York', NC: 'New_York', ND: 'Chicago', OH: 'New_York', OK: 'Chicago', OR: 'Los_Angeles', PA: 'New_York', RI: 'New_York', SC: 'New_York', SD: 'Chicago', TN: 'Chicago', TX: 'Chicago', UT: 'Denver',
  VT: 'New_York', VA: 'New_York', WA: 'Los_Angeles', WV: 'New_York', WI: 'Chicago', WY: 'Denver' };
const US_FULL = { HI: 'Pacific/Honolulu' };
const US_CODE = { ELP: 'America/Denver', PNS: 'America/Chicago', VPS: 'America/Chicago', ECP: 'America/Chicago', TYS: 'America/New_York', TRI: 'America/New_York', CHA: 'America/New_York', ADK: 'America/Adak' };
const CA = { BC: 'Vancouver', AB: 'Edmonton', SK: 'Regina', MB: 'Winnipeg', ON: 'Toronto', QC: 'Toronto', NS: 'Halifax', NB: 'Moncton', NL: 'St_Johns', PE: 'Halifax', YT: 'Whitehorse', NT: 'Edmonton', NU: 'Iqaluit' };
const CA_CODE = { YQT: 'America/Toronto', YXY: 'America/Whitehorse', YYR: 'America/Goose_Bay' };
/* one zone for the whole country: Busingen is a German enclave; airlines in China (Urumqi too) run on Beijing time; Kosovo is
   not in zone.tab */
const COUNTRY = { DE: 'Europe/Berlin', CN: 'Asia/Shanghai', XK: 'Europe/Belgrade' };
/* split countries where the nearest principal location picks the wrong side of a line: by region */
const REGION = { 'ES-CN': 'Atlantic/Canary', 'PG-NSB': 'Pacific/Bougainville', 'BR-MS': 'America/Campo_Grande', 'BR-MT': 'America/Cuiaba', 'BR-AM': 'America/Manaus', 'BR-RO': 'America/Porto_Velho', 'BR-RR': 'America/Boa_Vista', 'BR-AC': 'America/Rio_Branco' };
const REGION_ELSE = { ES: 'Europe/Madrid', PG: 'Pacific/Port_Moresby', BR: 'America/Sao_Paulo' }; /* the rest of Brazil keeps Brasília time */
/* review r1, fix 4: four more split countries by region or code, never by nearest location (that rule put Ambon,
   Kisangani, Puerto Montt, Fangatau and Hao in the wrong zone). An unknown region stops the build. */
const BY_REGION = {
  ID: { Jakarta: 'AC SU SB RI KR JA BE SS BB LA BT JK JB JT YO JI', Pontianak: 'KB KT', Makassar: 'BA NB NT KS KI KU SN ST SG SR SA GO', Jayapura: 'MA MU PA PB PT PS PD PE PP' },
  CD: { 'Africa/Kinshasa': 'KN BC KG KL MN EQ MO NU SU', 'Africa/Lubumbashi': 'KS KE LO SK TO HK HL LU TA BU HU IT MA NK SK' },
  CL: { 'America/Punta_Arenas': 'MA', 'America/Coyhaique': 'AI', 'America/Santiago': 'AN AP AR AT BI CO LI LL LR ML NB RM TA VS' }
};
const BY_CODE = { IPC: 'Pacific/Easter', NHV: 'Pacific/Marquesas', AUQ: 'Pacific/Marquesas', UAP: 'Pacific/Marquesas', UAH: 'Pacific/Marquesas', GMR: 'Pacific/Gambier' };
const CODE_ELSE = { PF: 'Pacific/Tahiti' }; /* French Polynesia: Marquesas and Gambier by code, the rest on Tahiti time */
/* Russia: only Moscow's and St Petersburg's airports; the rest sit in a patchwork of regional zones this rule cannot place */
const RU_KEEP = new Set(['SVO', 'DME', 'VKO', 'LED']);
const PACIFIC = new Set(['CX', 'CC', 'FJ', 'NC', 'VU', 'PG', 'SB', 'TO', 'WS', 'AS', 'CK', 'PF', 'NU', 'KI', 'TV', 'NR', 'FM', 'PW', 'MH', 'GU', 'MP', 'WF', 'NF', 'TL']);
/* known answers: a wrong zone for any of these stops the build */
const SPOT = { AMQ: 'Asia/Jayapura', FKI: 'Africa/Lubumbashi', PMC: 'America/Santiago', FGU: 'Pacific/Tahiti', HOI: 'Pacific/Tahiti', DJJ: 'Asia/Jayapura', PUQ: 'America/Punta_Arenas', IPC: 'Pacific/Easter', NHV: 'Pacific/Marquesas', GMR: 'Pacific/Gambier', PPT: 'Pacific/Tahiti', FIH: 'Africa/Kinshasa', GOM: 'Africa/Lubumbashi', KNO: 'Asia/Jakarta', SYD: 'Australia/Sydney', CBR: 'Australia/Sydney', BNE: 'Australia/Brisbane', OOL: 'Australia/Brisbane', CNS: 'Australia/Brisbane', MEL: 'Australia/Melbourne', MQL: 'Australia/Melbourne', ADL: 'Australia/Adelaide',
  PER: 'Australia/Perth', DRW: 'Australia/Darwin', ASP: 'Australia/Darwin', HBA: 'Australia/Hobart', LST: 'Australia/Hobart', BHQ: 'Australia/Broken_Hill', AKL: 'Pacific/Auckland', ZQN: 'Pacific/Auckland', CHC: 'Pacific/Auckland',
  WLG: 'Pacific/Auckland', LAX: 'America/Los_Angeles', SFO: 'America/Los_Angeles', JFK: 'America/New_York', ORD: 'America/Chicago', DFW: 'America/Chicago', DEN: 'America/Denver', PHX: 'America/Phoenix', HNL: 'Pacific/Honolulu',
  ELP: 'America/Denver', YVR: 'America/Vancouver', YYZ: 'America/Toronto', SIN: 'Asia/Singapore', HKG: 'Asia/Hong_Kong', NRT: 'Asia/Tokyo', HND: 'Asia/Tokyo', DXB: 'Asia/Dubai', DOH: 'Asia/Qatar', LHR: 'Europe/London',
  CDG: 'Europe/Paris', FRA: 'Europe/Berlin', AMS: 'Europe/Amsterdam', DPS: 'Asia/Makassar', CGK: 'Asia/Jakarta', NAN: 'Pacific/Fiji', NOU: 'Pacific/Noumea', POM: 'Pacific/Port_Moresby', MEX: 'America/Mexico_City', GRU: 'America/Sao_Paulo' };

function csv(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const head = rows.shift(); return rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
/* zone.tab coordinates: ±DDMM[SS]±DDDMM[SS] */
function coord(s) {
  const m = s.match(/^([+-]\d{4,6})([+-]\d{5,7})$/); if (!m) return null;
  const dm = (v, d) => { const sign = v[0] === '-' ? -1 : 1, x = v.slice(1); const deg = +x.slice(0, d), min = +x.slice(d, d + 2), sec = +(x.slice(d + 2) || 0); return sign * (deg + min / 60 + sec / 3600); };
  return [dm(m[1], 2), dm(m[2], 3)];
}
const km = (a, b) => { const r = Math.PI / 180, x = Math.sin((b[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };

async function get(src, local) { if (local) return fs.readFileSync(local, 'utf8'); const r = await fetch(src); if (!r.ok) throw new Error(src + ' ' + r.status); return r.text(); }

(async () => {
  const [a, z] = process.argv.slice(2);
  const rows = csv(await get(SRC.airports, a)), valid = { has: tz => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch (e) { return false; } } };
  const zones = (await get(SRC.zones, z)).split('\n').filter(l => l && l[0] !== '#').map(l => l.split('\t')).map(([cc, c, tz]) => ({ cc, at: coord(c), tz })).filter(x => x.at);
  const byCc = new Map(); for (const x of zones) (byCc.get(x.cc) || byCc.set(x.cc, []).get(x.cc)).push(x);
  const pick = r => {
    const cc = r.iso_country, code = r.iata_code, st = (r.iso_region || '').split('-')[1];
    if (cc === 'AU') return AU_CODE[code] || AU[r.iso_region];
    if (cc === 'NZ') return NZ_CODE[code] || 'Pacific/Auckland';
    if (cc === 'US' && (US_CODE[code] || US_FULL[st] || US[st])) return US_CODE[code] || US_FULL[st] || 'America/' + US[st];
    if (cc === 'CA' && (CA_CODE[code] || CA[st])) return CA_CODE[code] || 'America/' + CA[st];
    if (COUNTRY[cc]) return COUNTRY[cc];
    if (BY_CODE[code]) return BY_CODE[code];
    if (CODE_ELSE[cc]) return CODE_ELSE[cc];
    if (BY_REGION[cc]) { for (const [z, list] of Object.entries(BY_REGION[cc])) if (list.split(' ').includes(st)) return z.includes('/') ? z : 'Asia/' + z; return null; }
    if (REGION[r.iso_region]) return REGION[r.iso_region];
    if (REGION_ELSE[cc]) return REGION_ELSE[cc];
    if (cc === 'RU') return 'Europe/Moscow';
    const cand = byCc.get(cc); if (!cand) return null;
    const at = [+r.latitude_deg, +r.longitude_deg];
    return cand.slice().sort((x, y) => km(at, x.at) - km(at, y.at))[0].tz;
  };
  const keep = r => r.iata_code && /^[A-Z]{3}$/.test(r.iata_code) && r.scheduled_service === 'yes' && (
    ['AU', 'NZ'].includes(r.iso_country) ? /_airport$/.test(r.type) :
    (r.iso_country !== 'RU' || RU_KEEP.has(r.iata_code)) && (r.type === 'large_airport' || (r.type === 'medium_airport' && PACIFIC.has(r.iso_country))));
  const out = new Map(), problems = [];
  for (const r of rows.filter(keep)) {
    const tz = pick(r);
    if (!tz || !valid.has(tz)) { problems.push(`${r.iata_code} ${r.name} (${r.iso_country} ${r.iso_region}): no zone (${tz})`); continue; }
    if (out.has(r.iata_code)) { /* one IATA code, two rows: keep the larger airport */ const o = out.get(r.iata_code); if (o.rank >= (r.type === 'large_airport' ? 3 : r.type === 'medium_airport' ? 2 : 1)) continue; }
    const round = v => Math.round(+v * 1e4) / 1e4;
    out.set(r.iata_code, { rank: r.type === 'large_airport' ? 3 : r.type === 'medium_airport' ? 2 : 1, row: [r.iata_code, r.name.replace(/\s+/g, ' ').trim(), (r.municipality || '').trim(), r.iso_country, round(r.latitude_deg), round(r.longitude_deg), tz] });
  }
  for (const [code, tz] of Object.entries(SPOT)) { const x = out.get(code); if (!x) problems.push(`${code}: missing`); else if (x.row[6] !== tz) problems.push(`${code}: ${x.row[6]}, expected ${tz}`); }
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  const list = [...out.values()].map(x => x.row).sort((x, y) => x[0].localeCompare(y[0]));
  const doc = {
    source: `OurAirports airports.csv (${SRC.airports}), downloaded ${new Date().toISOString().slice(0, 10)}; time zones from IANA tz zone.tab (${SRC.zones}). Built by tools/build-airports.js, which says how each zone is chosen.`,
    licence: 'Public domain. OurAirports releases its data to the public domain (the Unlicense, in the ourairports-data repository); IANA tz zone.tab is in the public domain. Commercial use is allowed.',
    fields: ['iata', 'name', 'city', 'country', 'lat', 'lng', 'tz'],
    rows: list
  };
  fs.writeFileSync(OUT, '{\n' + ['source', 'licence', 'fields'].map(k => `  ${JSON.stringify(k)}: ${JSON.stringify(doc[k])},`).join('\n') + '\n  "rows": [\n' + list.map(r => '    ' + JSON.stringify(r)).join(',\n') + '\n  ]\n}\n');
  const n = c => list.filter(r => r[3] === c).length;
  console.log(`data/airports.json: ${list.length} airports (AU ${n('AU')}, NZ ${n('NZ')}, Pacific ${list.filter(r => PACIFIC.has(r[3])).length}, rest of the world ${list.length - n('AU') - n('NZ') - list.filter(r => PACIFIC.has(r[3])).length}), ${fs.statSync(OUT).size} bytes`);
})().catch(e => { console.error(e); process.exit(1); });
