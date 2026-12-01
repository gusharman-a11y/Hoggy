'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { robotsRules, robotsAllows, robotsCrawlDelay, makeClient, BlockedError, UA } = require('./http');

test('robots: * and Claude/Anthropic groups apply; others do not', () => {
  const r = robotsRules('User-agent: SemrushBot\nDisallow: /\n\nUser-agent: *\nDisallow: /calendar/action~*/\nAllow: /calendar/action~agenda/ok\n\nUser-agent: ClaudeBot\nUser-agent: anthropic-ai\nDisallow: /private\n');
  assert.ok(robotsAllows(r, '/courses/face-to-face/rest'));
  assert.ok(!robotsAllows(r, '/calendar/action~month/'));
  assert.ok(robotsAllows(r, '/calendar/action~agenda/ok'), 'longer Allow wins');
  assert.ok(!robotsAllows(r, '/private/x'));
  assert.ok(robotsAllows(robotsRules('User-agent: *\nDisallow:\n'), '/anything'), 'empty Disallow allows all');
});

test('client: generic UA, robots honoured, Cloudflare challenge reported not retried', async () => {
  const calls = [];
  const fake = async (url, o) => {
    calls.push([url, o.headers['User-Agent']]);
    if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nDisallow: /no\n');
    if (url.includes('/cf')) return new Response('<title>Just a moment...</title>', { status: 403, headers: { 'cf-mitigated': 'challenge' } });
    return new Response('ok');
  };
  const c = makeClient({ gapMs: 0, fetchImpl: fake });
  assert.equal(await c.get('https://h.example/yes'), 'ok');
  await assert.rejects(c.get('https://h.example/no'), e => e instanceof BlockedError && e.code === 'robots');
  await assert.rejects(c.get('https://h.example/cf'), e => e instanceof BlockedError && e.code === 'challenge');
  await assert.rejects(c.get('http://h.example/yes'), e => e.code === 'not-https');
  assert.equal(calls.filter(c => c[0].includes('/cf')).length, 1, 'no retry on a challenge');
  assert.equal(calls.filter(c => c[0].endsWith('robots.txt')).length, 1, 'robots.txt fetched once per host');
  assert.ok(calls.every(c => c[1] === UA) && !/@/.test(UA));
});

test('a redirect to another host is refused when that host\'s robots.txt disallows it (wave 5)', async () => {
  const { makeClient } = require('./http');
  const fetchImpl = async u => {
    const x = new URL(u);
    if (x.pathname === '/robots.txt') return { ok: true, status: 200, headers: { get: () => null }, text: async () => (x.host === 'b.example' ? 'User-agent: *\nDisallow: /' : ''), url: u };
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => 'page', url: 'https://b.example/page' };
  };
  const c = makeClient({ gapMs: 0, fetchImpl });
  await require('node:assert').rejects(() => c.get('https://a.example/x'), e => e.code === 'robots');
});

test('wave 15: the body is decoded by its declared charset (Shift-JIS from the header or a meta tag); UTF-8 stays as it was', async () => {
  const sjis = Buffer.from([0x93, 0xfa, 0x96, 0x7b]); /* 日本 in Shift-JIS */
  const fetchImpl = async u => {
    if (u.endsWith('/robots.txt')) return new Response('');
    if (u.endsWith('/hdr')) return new Response(sjis, { headers: { 'content-type': 'text/html; charset=Shift_JIS' } });
    if (u.endsWith('/meta')) return new Response(Buffer.concat([Buffer.from('<meta http-equiv="Content-Type" content="text/html; charset=x-sjis">'), sjis]), { headers: { 'content-type': 'text/html' } });
    return new Response('Größe 日本', { headers: { 'content-type': 'text/html; charset=utf-8' } });
  };
  const c = makeClient({ gapMs: 0, fetchImpl });
  assert.equal(await c.get('https://j.example/hdr'), '日本');
  assert.ok((await c.get('https://j.example/meta')).endsWith('日本'));
  assert.equal(await c.get('https://j.example/utf8'), 'Größe 日本');
});

test('wave 17: Crawl-delay from a group that applies to us is honoured; other groups\' delays are not ours', () => {
  assert.equal(robotsCrawlDelay('User-agent: *\nCrawl-delay: 10\nDisallow: /x\n'), 10);
  assert.equal(robotsCrawlDelay('User-agent: bingbot\nCrawl-delay: 30\n\nUser-agent: *\nDisallow:\n'), 0);
  assert.equal(robotsCrawlDelay('User-agent: ClaudeBot\nCrawl-delay: 5\n\nUser-agent: *\nCrawl-delay: 2\n'), 5);
});
