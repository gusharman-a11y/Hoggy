// Courses wave 18: list the ATLS India provider course calendar month by month (ASP.NET postback on www.atls.in/coursecalenders.aspx?type=prov).
// robots.txt is checked through tools/courses/http.js (the site has none: 404); >= 4 s between requests; generic User-Agent. Saves each month's HTML in OUTDIR; the detailscourse.aspx?id=N links go to courses18-atlsin.txt.
// Usage: NODE_USE_ENV_PROXY=1 node tools/courses/x10/courses18-atlsin-list.js OUTDIR
const fs = require('fs'), path = require('path');
const { makeClient } = require('../http');
const U = 'https://www.atls.in/coursecalenders.aspx?type=prov', UA = 'Mozilla/5.0 (compatible; course-dates-refresh/1.0)';
const sleep = ms => new Promise(r => setTimeout(r, ms)); let cookie = '';
const dec = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
async function req(body) {
  const r = await fetch(U, { method: body ? 'POST' : 'GET', headers: { 'User-Agent': UA, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, body });
  const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : []; if (sc.length) cookie = sc.map(c => c.split(';')[0]).join('; ');
  if (r.status !== 200) throw new Error('HTTP ' + r.status); return r.text();
}
const fields = h => { const f = []; for (const m of h.matchAll(/<input([^>]*)>/g)) { const n = (m[1].match(/\bname="([^"]*)"/) || [])[1], t = ((m[1].match(/\btype="([^"]*)"/) || [])[1] || 'text').toLowerCase(); if (n && t === 'hidden') f.push([dec(n), dec((m[1].match(/\bvalue="([^"]*)"/) || [])[1] || '')]); } return f; };
(async () => {
  if (!(await makeClient().allowed(U))) throw new Error('robots.txt disallows ' + U);
  const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
  let h = await req(); await sleep(4000);
  const months = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  const want = [[2026, 11]]; for (let m = 0; m < 12; m++) want.push([2027, m]);
  for (const [y, m] of want) {
    for (const [tgt, extra] of [['ctl00$ContentPlaceHolder1$drpyear', {}], ['ctl00$ContentPlaceHolder1$drpmonth', {}]]) {
      const p = new URLSearchParams(); for (const [k, v] of fields(h)) p.set(k, v);
      p.set('__EVENTTARGET', tgt); p.set('ctl00$ContentPlaceHolder1$drpsites', '0'); p.set('ctl00$ContentPlaceHolder1$drpcategory', 'Provider Course Calendar');
      p.set('ctl00$ContentPlaceHolder1$drpmonth', months[m]); p.set('ctl00$ContentPlaceHolder1$drpyear', String(y));
      h = await req(p.toString()); await sleep(4000);
    }
    const f = path.join(out, `${y}-${String(m + 1).padStart(2, '0')}.html`); fs.writeFileSync(f, h); console.log(f, h.length);
  }
})().catch(e => { console.error(e); process.exit(1); });
