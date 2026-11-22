import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { auditSite } from '../audit.ts';

const DIST = join(import.meta.dirname, '../dist');

test('the built site passes the OpenSEO-style audit with zero critical issues and zero warnings', () => {
  const { issues, pages } = auditSite(DIST);
  assert.ok(pages.length >= 60, `only ${pages.length} pages`);
  const bad = issues.filter((i) => i.severity !== 'info');
  assert.deepEqual(bad, []);
});

test('the audit really catches problems (broken site fixture)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'audit-'));
  cpSync(DIST, dir, { recursive: true });
  const page = join(dir, 'pricing/index.html');
  let html = readFileSync(page, 'utf8');
  html = html.replace(/<title>[^<]*<\/title>/, '<title>Hi</title>')
    .replace(/<link rel="canonical"[^>]*>/, '<link rel="canonical" href="__ORIGIN__/elsewhere">')
    .replace('<h1>', '<h1>Extra</h1><h1>').replace('</main>', '<p>A seamless thing — <a href="/nowhere">x</a></p><img src="/s/og.png"></main>');
  writeFileSync(page, html);
  mkdirSync(join(dir, 'orphan'), { recursive: true });
  writeFileSync(join(dir, 'orphan/index.html'), '<html><head><title>Orphan page title</title></head><body><main><div id="root"></div></main><script src="/x.js"></script></body></html>');
  writeFileSync(join(dir, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  const types = new Set(auditSite(dir).issues.map((i) => i.type));
  for (const t of ['title_too_short', 'conflicting_canonical', 'multiple_h1', 'broken_internal_link', 'images_missing_alt', 'em_dash', 'filler_word', 'orphan_page', 'javascript_shell', 'missing_meta_description', 'ai_crawler_blocked', 'missing_from_sitemap'])
    assert.ok(types.has(t), `audit missed ${t}`);
});

test('every page is server-rendered with real content (AEO/GEO: crawlers without JavaScript see it)', () => {
  const home = readFileSync(join(DIST, 'index.html'), 'utf8');
  for (const s of ['<h1 id="hero-h">Karya does the daily work of your business. You just <em>approve</em>.</h1>', 'id="dp-get-paid"', 'role="tabpanel" id="job-get-paid"', 'Get paid on time', 'A gentle reminder that invoice INV-1042 for ₹18,500', 'கார்த்திக்', 'Hello, my name is Karthik.', '+91 98400 12345', '₹85,00,000', 'How it works', 'See all 52 automations', 'Start free: 300 credits', 'No card needed']) assert.ok(home.includes(s), `home is missing ${s}`);
  const llms = readFileSync(join(DIST, 'llms.txt'), 'utf8');
  assert.match(llms, /^# Karya\n\n> /);
  assert.equal((llms.match(/^- \[/gm) ?? []).length >= 60, true);
  const robots = readFileSync(join(DIST, 'robots.txt'), 'utf8');
  for (const bot of ['OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) assert.match(robots, new RegExp(`User-agent: ${bot}`));
  assert.match(robots, /Sitemap: __ORIGIN__\/sitemap\.xml/);
});

test('no invented numbers: every rupee price on the pricing page comes from the plans table', async () => {
  const { PLANS } = await import('../../../packages/core/src/index.ts');
  const html = readFileSync(join(DIST, 'pricing/index.html'), 'utf8');
  const shown = new Set([...html.matchAll(/₹([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, ''))));
  const allowed = new Set([...PLANS.map((p) => p.priceInr), 500]);
  for (const n of shown) assert.ok(allowed.has(n), `₹${n} on the pricing page is not a real price`);
  assert.ok(!/aggregateRating|ratingValue/.test(html));
});

test('every one of the 8 jobs has a hub page, and every automation page links up to its job', async () => {
  const { JOBS, TEMPLATES } = await import('../../../packages/core/src/index.ts');
  for (const j of JOBS) {
    const html = readFileSync(join(DIST, 'automations', j.slug, 'index.html'), 'utf8');
    assert.ok(html.includes(`<h1>${j.label}</h1>`), j.slug);
    for (const id of j.ids) if (id !== 'voice-to-crm') assert.ok(readFileSync(join(DIST, 'automations', id, 'index.html'), 'utf8').includes(`href="/automations/${j.slug}"`), `${id} → ${j.slug}`);
  }
  assert.ok(!TEMPLATES.some((t) => JOBS.some((j) => j.slug === t.id)), 'no automation id equals a job slug');
  const pr = readFileSync(join(DIST, 'automations/payment-reminders/index.html'), 'utf8');
  assert.match(pr, /khata or udhaar dues/);
  assert.match(pr, /<title>Payment reminder automation on WhatsApp \| Karya<\/title>/);
});

test('every Start free link carries the visitor\'s intent', () => {
  const inv = readFileSync(join(DIST, 'automations/invoice-automation/index.html'), 'utf8');
  const head = inv.match(/<header class="site-head">[\s\S]*?<\/header>/)![0];
  assert.match(head, /href="__APP__\/signup\?automation=invoice-automation&amp;job=get-paid|href="__APP__\/signup\?automation=invoice-automation&job=get-paid/);
  const ind = readFileSync(join(DIST, 'industries/clinics/index.html'), 'utf8');
  assert.match(ind, /signup\?automation=appointment-scheduler&(amp;)?job=replies&(amp;)?industry=clinics|signup\?industry=clinics&(amp;)?automation=appointment-scheduler/);
});
