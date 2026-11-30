'use strict';
/* Courses wave 14: page through the NAEMT public course directory (www.naemt.org/education/CourseDirectory, an ASP.NET grid
   paged with "Next Page" form posts) and write one JSON line per course: course number, program, course type, start, end,
   "open to public", city, state, country. Coordinator names are not kept. robots.txt is checked through tools/courses/http.js
   (www.naemt.org disallows only /2017/); >= 3.5 s between requests; generic User-Agent. The grid's order is not stable between
   posts, so a run sees most but not all courses; run it twice and merge (unique on course number).
   The PHTLS/AMLS course numbers open to the public that have not ended go to tools/courses/x10/courses14-naemt.txt; their
   detail pages are cached with tools/courses/x10/cache-fetch.js and read by courses14-groups.js.
   Usage: NODE_USE_ENV_PROXY=1 node tools/courses/x10/courses14-naemt-list.js OUT.jsonl */
const fs = require('fs');
const { text } = require('../util');
const { makeClient } = require('../http');
const URL_ = 'https://www.naemt.org/education/CourseDirectory', UA = 'Mozilla/5.0 (compatible; course-dates-refresh/1.0)';
const out = process.argv[2]; let cookie = '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dec = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
async function req(body) {
  const r = await fetch(URL_, { method: body ? 'POST' : 'GET', headers: { 'User-Agent': UA, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, body });
  const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : []; if (sc.length) cookie = sc.map(c => c.split(';')[0]).join('; ');
  if (r.status !== 200) throw new Error('HTTP ' + r.status); return r.text();
}
function fields(html) {
  const f = [];
  for (const m of html.matchAll(/<input([^>]*)>/g)) {
    const a = m[1], n = (a.match(/\bname="([^"]*)"/) || [])[1]; if (!n) continue;
    const t = ((a.match(/\btype="([^"]*)"/) || [])[1] || 'text').toLowerCase(); if (['submit', 'button', 'image', 'checkbox', 'radio'].includes(t)) continue;
    f.push([dec(n), dec((a.match(/\bvalue="([^"]*)"/) || [])[1] || '')]);
  }
  return f;
}
function rows(html) {
  const R = [];
  for (const tr of html.match(/<tr class="rg(Alt)?Row"[\s\S]*?<\/tr>/g) || []) {
    const num = (tr.match(/coursenumber=([^'"&]+)/) || [])[1];
    const td = (tr.match(/<td[\s\S]*?<\/td>/g) || []).map(x => text(x).replace(/\s+/g, ' ').trim());
    R.push({ num, program: td[1], type: td[2], start: td[4], end: td[5], pub: td[6], city: td[7], state: td[8], country: td[9] });
  }
  return R;
}
(async () => {
  if (!(await makeClient().allowed(URL_))) throw new Error('robots.txt disallows ' + URL_);
  let html = await req(); let page = 1; const all = [];
  const total = +((html.match(/items in <strong>(\d+)<\/strong> pages/) || [])[1] || 1);
  while (true) {
    const r = rows(html); all.push(...r); console.error(`page ${page}/${total}: ${r.length}`);
    if (page >= total) break;
    const f = fields(html).filter(([n]) => n !== '__EVENTTARGET' && n !== '__EVENTARGUMENT');
    const nb = (html.match(/name="([^"]+)"[^>]*title="Next Page"/) || [])[1]; if (!nb) throw new Error('no next button');
    f.push(['__EVENTTARGET', dec(nb)], ['__EVENTARGUMENT', '']);
    await sleep(3500);
    html = await req(new URLSearchParams(f).toString()); page++;
  }
  fs.writeFileSync(out, all.map(x => JSON.stringify(x)).join('\n') + '\n');
  console.error('rows', all.length);
})().catch(e => { console.error(e); process.exit(1); });
