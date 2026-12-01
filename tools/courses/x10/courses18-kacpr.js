'use strict';
/* Courses wave 18: the Korean Association of Cardiopulmonary Resuscitation (KACPR) course schedule for health professionals
   (www.kacpr.org/education/application-list.php?gubun=1&s_date=YYYY-MM-DD&pgmd=l, one page per day, "보건의료인 교육과정 일정").
   Each day page lists the courses held that day: course code and name, time (two-day courses give both days, "12.12" / "12.13"),
   applied / places ("13명 /12명"), the training site with its region tag ("[서울] 강북삼성병원") and the button (교육신청 = open for
   registration, 교육마감 = registration closed). HTML comments (the page's own template rows) are ignored.
   The city is the site's tag when it is a metropolitan city (서울 Seoul, 부산 Busan, 대구 Daegu, 인천 Incheon, 광주 Gwangju,
   대전 Daejeon, 울산 Ulsan, 세종 Sejong); a province tag ([경기], [충남] ...) names no city. "[기타] KACPR" (courses at the association's
   own centre, often for a group another hospital chose) is left out.
   Used by courses18-groups.js (KALS / KPALS, KACPR's own courses) and courses14-groups.js (AHA ACLS / PALS provider courses,
   whose ids courses14 owns).
   Each course's own page (page.php?ins_code=N&mode=regist&step=2...) is then read for its dates (교육기간), audience (교육대상),
   venue (교육장소) and fee (교육비). Many runs are closed groups (a hospital's own staff, one college's students, "외부인 신청 불가"):
   a run is kept only when its audience names doctors (의사) and no restriction; see open().
   A site tagged with a province is kept only when its venue line gives a city we can name (PROV_CITY).
   Usage: rows({ html, lines, has, warn, from, to }) -> [{ code, name, start, end, city, cityKo, site, status, applied, places, quote, src, ref,
     detail: { url, quote, audience, venue, fee } | null }] */
const CITY = { 서울: 'Seoul', 부산: 'Busan', 대구: 'Daegu', 인천: 'Incheon', 광주: 'Gwangju', 대전: 'Daejeon', 울산: 'Ulsan', 세종: 'Sejong' };
const PROV_CITY = { '경기 부천시': 'Bucheon', '충남 아산시': 'Asan' };
const DET = ref => `https://www.kacpr.org/page/page.php?ins_code=${ref}&mode=regist&step=2&category_idx=1&category1_code=&category2_code=&page_idx=1164&pgmd=l`;
/* audience names doctors (의사, not only 치과의사) and does not restrict the run to one institution's staff or students */
const open = a => !!a && /(^|[^과])의사/.test(a) && !/외부인|교직원|우선|지정된|사전협의|타기관|정해져|소속|졸업예정|재직 중인|레지던트/.test(a.replace(/의대\(본과[^)]*\)[^,]*/g, ''));
const DAY = d => `https://www.kacpr.org/education/application-list.php?gubun=1&s_date=${d}&pgmd=l`;
const flat = s => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
function days(from, to) { const out = []; for (let t = Date.parse(from); t <= Date.parse(to); t += 864e5) out.push(new Date(t).toISOString().slice(0, 10)); return out; }
function rows({ html, lines, has, warn, from, to }) {
  const out = [], seen = new Set();
  for (const d of days(from, to)) {
    const u = DAY(d); if (!has(u)) { warn('kacpr: not cached ' + u); continue; }
    const h = html(u).replace(/<!--[\s\S]*?-->/g, '');
    const hd = flat(h).match(/(\d{4})\.(\d\d)\.(\d\d) \S+ - \d+건의 교육과정이 있습니다\./);
    if (!hd) continue; /* no course that day */
    if (`${hd[1]}-${hd[2]}-${hd[3]}` !== d) { warn(`kacpr: page ${d} shows ${hd[0]}`); continue; }
    for (const m of h.matchAll(/<li class="([^"]*)">([\s\S]*?)<\/li>/g)) {
      const li = m[2]; if (!/class="course-name"/.test(li)) continue;
      const code = flat((li.match(/<em[^>]*>([\s\S]*?)<\/em>/) || [])[1] || ''), name = flat((li.match(/class="course-name">[\s\S]*?<\/em>\s*<span>([\s\S]*?)<\/span>/) || [])[1] || '');
      const site = flat((li.match(/class="institution-name">([\s\S]*?)<\/span>/) || [])[1] || ''), ref = (li.match(/ins_code=(\d+)/) || [])[1] || null;
      const per = flat((li.match(/class="personnel">([\s\S]*?)<\/span>\s*<\/span>/) || [])[1] || ''), pm = per.match(/^(\d+)명 \/(\d+)명$/);
      const btn = flat((li.match(/<button[^>]*>([\s\S]*?)<\/button>/) || [])[1] || '');
      const tag = site.match(/^\[(\S+)\] (.+)$/); if (!tag || tag[1] === '기타') continue;
      let detail = null;
      if (ref && lines && has(DET(ref))) {
        const L = lines(DET(ref)), g = k => { const i = L.indexOf(k); return i >= 0 ? L[i + 1] : null; }, hl = L.find(x => /^\[\S+\] /.test(x));
        const per = g('교육기간'), aud = g('교육대상'), ven = g('교육장소'), fee = g('교육비');
        if (per && aud) detail = { url: DET(ref), quote: [hl, '교육기간', per, '교육대상', aud].join(' | '), period: per, audience: aud, venue: ven, fee: fee && /^[\d,]+원$/.test(fee) ? +fee.replace(/[^\d]/g, '') : null };
      }
      let city = CITY[tag[1]];
      if (!city && detail && detail.venue) { const k = Object.keys(PROV_CITY).find(x => detail.venue.startsWith(x) || detail.venue.includes(' ' + x)); if (k) city = PROV_CITY[k]; }
      if (!city) continue;
      const two = [...li.matchAll(/<em class="days">(\d\d)\.(\d\d)<\/em>/g)].map(x => [+x[1], +x[2]]);
      const y = +hd[1], pm0 = +hd[2];
      const iso = ([mo, da]) => `${mo < pm0 - 6 ? y + 1 : mo > pm0 + 6 ? y - 1 : y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
      const start = two.length ? iso(two[0]) : d, end = two.length ? iso(two[two.length - 1]) : d;
      const key = ref || [code, site, start].join('|'); if (seen.has(key)) continue; seen.add(key);
      const body = flat(li.replace(/<button[\s\S]*?<\/button>/, ''));
      out.push({ code, name, start, end, city, cityKo: tag[1], detail, site: tag[2], status: /교육신청/.test(btn) ? 'open' : /교육마감/.test(btn) ? 'closed' : null,
        applied: pm ? +pm[1] : null, places: pm ? +pm[2] : null, quote: `${hd[0]} | ${body}`, src: u, ref });
    }
  }
  return out;
}
module.exports = { rows, open, DAY, DET, CITY };
