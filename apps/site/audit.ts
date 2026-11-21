// Site audit for the built website. The checks and thresholds follow OpenSEO's site audit
// (src/server/lib/audit in github.com/every-app/open-seo, MIT), plus its AI-visibility access checks,
// plus scroll-craft's ship-blocking taste rules for visible copy.
// Run: node --no-warnings apps/site/audit.ts   (exits non-zero on any critical or warning issue)
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export type Severity = 'critical' | 'warning' | 'info';
export interface Issue { page: string; type: string; severity: Severity; detail: string }

// OpenSEO thresholds (page-reporters.ts)
const TITLE_MAX = 60, TITLE_MIN = 10, DESC_MAX = 160, DESC_MIN = 70, THIN_WORDS = 150, DEEP_DEPTH = 5;
// AI crawlers that OpenSEO's AI-visibility audit checks in robots.txt
const AI_SEARCH_BOTS = ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Claude-SearchBot', 'Bingbot', 'Googlebot'];
// scroll-craft refuse list (visible copy)
const FILLER = /\b(elevate|seamless(ly)?|unleash|next-gen|revolutioni[sz]e|supercharge|delve|tapestry|game[- ]changer)\b/i;
const SCROLL_CUE = /\bscroll (to explore|down)\b|↓\s*scroll/i;
const APP_ROUTES = new Set(['/login', '/signup', '/app']);

interface Parsed { path: string; html: string; title: string; desc: string; canonical: string; robots: string; h: number[]; h1: number; words: number; links: string[]; imgsNoAlt: number; ld: unknown[]; visible: string; jsShell: boolean }

const strip = (s: string) => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<template[\s\S]*?<\/template>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const attr = (tag: string, name: string) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? '';
const unesc = (s: string) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

function parse(path: string, html: string): Parsed {
  const head = html.slice(0, html.indexOf('</head>'));
  const main = html.match(/<main[^>]*>([\s\S]*?)<\/main>/)?.[1] ?? '';
  const body = html.slice(html.indexOf('<body'));
  const metas = head.match(/<meta [^>]*>/g) ?? [];
  const meta = (n: string) => unesc(attr(metas.find((m) => m.includes(`name="${n}"`)) ?? '', 'content'));
  const ld: unknown[] = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) { try { ld.push(JSON.parse(m[1])); } catch { ld.push(null); } }
  const visible = strip(body.replace(/<script[\s\S]*?<\/script>/g, ''));
  const mainText = strip(main);
  const words = mainText.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return {
    path, html, visible,
    title: unesc(head.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? ''),
    desc: meta('description'), robots: meta('robots'),
    canonical: attr(head.match(/<link rel="canonical"[^>]*>/)?.[0] ?? '', 'href'),
    h: [...main.replace(/<template[\s\S]*?<\/template>/g, '').matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1])),
    h1: (main.replace(/<template[\s\S]*?<\/template>/g, '').match(/<h1\b/g) ?? []).length,
    words,
    links: [...body.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => unesc(m[1])),
    imgsNoAlt: (body.match(/<img(?![^>]*\balt=)[^>]*>/g) ?? []).length,
    ld,
    jsShell: words < 20 && /<script/.test(html),
  };
}

function walk(dir: string, out: string[] = []) {
  for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) { if (f !== 's') walk(p, out); } else if (f === 'index.html') out.push(p); }
  return out;
}

export function auditSite(dist: string): { issues: Issue[]; pages: string[] } {
  const issues: Issue[] = [];
  const add = (page: string, type: string, severity: Severity, detail: string) => issues.push({ page, type, severity, detail });
  const files = walk(dist);
  const pages = files.map((f) => { const rel = '/' + relative(dist, f).replace(/\/?index\.html$/, ''); return parse(rel === '/' ? '/' : rel.replace(/\/$/, ''), readFileSync(f, 'utf8')); });
  const known = new Set(pages.map((p) => p.path));
  const titles = new Map<string, string[]>(), descs = new Map<string, string[]>();

  for (const p of pages) {
    const indexable = !/noindex/.test(p.robots);
    if (!p.title) add(p.path, 'missing_title', 'critical', 'no <title>');
    else if (p.title.length > TITLE_MAX) add(p.path, 'title_too_long', 'warning', `${p.title.length} chars: ${p.title}`);
    else if (p.title.length < TITLE_MIN) add(p.path, 'title_too_short', 'warning', p.title);
    if (!p.desc) add(p.path, 'missing_meta_description', 'warning', 'no meta description');
    else if (p.desc.length > DESC_MAX) add(p.path, 'meta_description_too_long', 'warning', `${p.desc.length} chars`);
    else if (p.desc.length < DESC_MIN) add(p.path, 'meta_description_too_short', 'warning', `${p.desc.length} chars`);
    else if (/…$/.test(p.desc)) add(p.path, 'meta_description_cut_off', 'info', p.desc);
    titles.set(p.title, [...(titles.get(p.title) ?? []), p.path]);
    descs.set(p.desc, [...(descs.get(p.desc) ?? []), p.path]);
    if (p.h1 === 0) add(p.path, 'missing_h1', 'warning', 'no <h1>');
    if (p.h1 > 1) add(p.path, 'multiple_h1', 'warning', `${p.h1} <h1>`);
    for (let i = 1; i < p.h.length; i++) if (p.h[i] > p.h[i - 1] + 1) { add(p.path, 'heading_level_skip', 'warning', `h${p.h[i - 1]} → h${p.h[i]}`); break; }
    if (indexable && p.words < THIN_WORDS) add(p.path, 'thin_content', 'warning', `${p.words} words in <main>`);
    if (p.jsShell) add(p.path, 'javascript_shell', 'critical', 'content may require JavaScript');
    if (p.imgsNoAlt) add(p.path, 'images_missing_alt', 'warning', `${p.imgsNoAlt} images`);
    const expected = `__ORIGIN__${p.path === '/' ? '/' : p.path}`;
    if (indexable && p.canonical !== expected) add(p.path, 'conflicting_canonical', 'critical', `canonical ${p.canonical || '(none)'} ≠ ${expected}`);
    if (!p.links.length) add(p.path, 'no_outgoing_links', 'warning', 'page links nowhere');
    for (const href of p.links) {
      if (/^(https?:|mailto:|#)/.test(href)) continue;
      if (href.startsWith('__APP__')) { if (!/^__APP__\/(login|signup|app)(\?|$|\/)/.test(href)) add(p.path, 'broken_app_link', 'critical', href); continue; }
      const path = href.split('#')[0].split('?')[0] || p.path;
      if (APP_ROUTES.has(path) || path.startsWith('/s/') || path === '/llms.txt' || path === '/sitemap.xml') continue;
      if (!known.has(path)) add(p.path, 'broken_internal_link', 'critical', href);
    }
    // JSON-LD must parse and be well-formed
    for (const o of p.ld) {
      if (!o || typeof o !== 'object') { add(p.path, 'invalid_structured_data', 'critical', 'JSON-LD does not parse'); continue; }
      const t = (o as any)['@type'];
      if ((o as any)['@context'] !== 'https://schema.org' || !t) add(p.path, 'invalid_structured_data', 'warning', 'missing @context/@type');
      if (t === 'FAQPage' && !((o as any).mainEntity?.length > 0 && (o as any).mainEntity.every((q: any) => q.name && q.acceptedAnswer?.text))) add(p.path, 'invalid_structured_data', 'warning', 'FAQPage without complete questions');
      if (t === 'BreadcrumbList' && !(o as any).itemListElement.every((x: any, i: number) => x.position === i + 1 && x.item && x.name)) add(p.path, 'invalid_structured_data', 'warning', 'BreadcrumbList positions');
      if (JSON.stringify(o).includes('aggregateRating')) add(p.path, 'unsupported_rating', 'critical', 'ratings without real reviews');
    }
    // AEO: an answer-first paragraph near the top of every indexable page
    if (indexable) {
      const firstPara = p.html.match(/<main[^>]*>[\s\S]*?<p class="(?:lead|answer)">([\s\S]*?)<\/p>/)?.[1];
      if (!firstPara && p.path !== '/') add(p.path, 'no_answer_first_paragraph', 'warning', 'no lead paragraph under the H1');
    }
    // scroll-craft taste floor, on visible copy
    if (/—/.test(p.visible)) add(p.path, 'em_dash', 'warning', p.visible.match(/.{0,40}—.{0,40}/)![0]);
    if (FILLER.test(p.visible)) add(p.path, 'filler_word', 'warning', p.visible.match(FILLER)![0]);
    if (SCROLL_CUE.test(p.visible)) add(p.path, 'scroll_cue', 'warning', 'remove scroll cues');
  }
  for (const [t, ps] of titles) if (ps.length > 1) add(ps.join(', '), 'duplicate_title', 'warning', t);
  for (const [d, ps] of descs) if (ps.length > 1 && d) add(ps.join(', '), 'duplicate_meta_description', 'warning', d);

  // Orphans and depth: breadth-first from the home page over internal links.
  const linksOf = new Map(pages.map((p) => [p.path, p.links.map((h) => h.split('#')[0].split('?')[0]).filter((h) => known.has(h))]));
  const depth = new Map<string, number>([['/', 0]]); const q = ['/'];
  while (q.length) { const cur = q.shift()!; for (const n of linksOf.get(cur) ?? []) if (!depth.has(n)) { depth.set(n, depth.get(cur)! + 1); q.push(n); } }
  for (const p of pages) {
    if (!depth.has(p.path)) add(p.path, 'orphan_page', 'warning', 'no internal link reaches this page');
    else if (depth.get(p.path)! >= DEEP_DEPTH) add(p.path, 'deep_page', 'info', `${depth.get(p.path)} clicks from home`);
  }

  // Crawl files
  const robots = existsSync(join(dist, 'robots.txt')) ? readFileSync(join(dist, 'robots.txt'), 'utf8') : '';
  if (!robots) add('/robots.txt', 'missing_robots', 'critical', 'no robots.txt');
  const groups = robots.split(/\n\s*\n/).map((g) => ({ agents: [...g.matchAll(/^User-agent:\s*(.+)$/gim)].map((m) => m[1].trim()), rules: g }));
  for (const bot of AI_SEARCH_BOTS) {
    const g = groups.find((x) => x.agents.includes(bot)) ?? groups.find((x) => x.agents.includes('*'));
    if (!g || /^Disallow:\s*\/\s*$/m.test(g.rules)) add('/robots.txt', 'ai_crawler_blocked', 'critical', `${bot} cannot read the site`);
  }
  if (!/^Sitemap:\s*\S+/m.test(robots)) add('/robots.txt', 'no_sitemap_reference', 'warning', 'robots.txt does not name the sitemap');
  if (!/^Disallow:\s*\/app$/m.test(robots)) add('/robots.txt', 'app_not_disallowed', 'warning', 'the signed-in app should not be crawled');
  const sm = existsSync(join(dist, 'sitemap.xml')) ? readFileSync(join(dist, 'sitemap.xml'), 'utf8') : '';
  const inSitemap = new Set([...sm.matchAll(/<loc>__ORIGIN__([^<]*)<\/loc>/g)].map((m) => m[1] || '/'));
  for (const p of pages) {
    const indexable = !/noindex/.test(p.robots);
    if (indexable && !inSitemap.has(p.path)) add(p.path, 'missing_from_sitemap', 'warning', 'indexable page not in sitemap.xml');
    if (!indexable && inSitemap.has(p.path)) add(p.path, 'noindex_in_sitemap', 'warning', 'noindex page listed in sitemap.xml');
  }
  for (const u of inSitemap) if (!known.has(u)) add(u, 'sitemap_broken_url', 'critical', 'sitemap lists a page that does not exist');
  const llms = existsSync(join(dist, 'llms.txt')) ? readFileSync(join(dist, 'llms.txt'), 'utf8') : '';
  if (!llms.startsWith('# ')) add('/llms.txt', 'missing_llms_txt', 'warning', 'no llms.txt summary for AI assistants');
  for (const m of llms.matchAll(/\]\(__ORIGIN__([^)]*)\)/g)) { const u = m[1] || '/'; if (!known.has(u) && u !== '/llms-full.txt') add('/llms.txt', 'llms_broken_link', 'warning', u); }
  return { issues, pages: pages.map((p) => p.path) };
}

if (import.meta.main) {
  const { issues, pages } = auditSite(join(import.meta.dirname, 'dist'));
  const by = (s: Severity) => issues.filter((i) => i.severity === s);
  console.log(`Audited ${pages.length} pages: ${by('critical').length} critical, ${by('warning').length} warnings, ${by('info').length} info`);
  for (const i of issues) console.log(`${i.severity.padEnd(8)} ${i.type.padEnd(28)} ${i.page}  ${i.detail}`);
  process.exit(by('critical').length + by('warning').length ? 1 : 0);
}
