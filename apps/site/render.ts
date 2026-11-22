// HTML rendering for the public site: one layout, SEO head, structured data. Pure functions, no framework.
import { SITE, INDUSTRIES } from './content.ts';
import { JOBS, PLANS } from '../../packages/core/src/index.ts';

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export const abs = (path: string) => `${SITE.origin}${path === '/' ? '/' : path}`;
/** JSON-LD as a data block. `<` is escaped so text can never close the script element. */
export const jsonLd = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

export interface Asset { css: string; homeJs: string; siteJs: string; bootJs: string; k3dJs?: string; k3dPoster?: string }
export interface Page {
  path: string; title: string; description: string; body: string;
  ld?: unknown[]; crumbs?: { name: string; path: string }[];
  /** Where this page's "Start free" goes, with the visitor's intent (automation, job, industry). */
  signup?: string;
  kind?: 'home' | 'doc' | 'error'; section?: string; noindex?: boolean; ogType?: 'website' | 'article';
  /** Plain-text version of the page's main content for llms-full.txt. */
  text?: string;
}

const NAV: [string, string][] = [['/voice-notes-to-crm', 'Voice notes'], ['/automations', 'Automations'], ['/industries', 'Industries'], ['/pricing', 'Pricing'], ['/faq', 'FAQ']];

export const organizationLd = () => ({
  '@context': 'https://schema.org', '@type': 'Organization', '@id': `${SITE.origin}/#org`, name: SITE.name, url: abs('/'),
  logo: abs('/s/logo.png'), description: 'AI automations for Indian businesses: customer messages and voice notes in Indian languages become replies and CRM records that the owner approves.',
  ...(SITE.contactEmail ? { email: SITE.contactEmail, contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: SITE.contactEmail, areaServed: 'IN', availableLanguage: ['English', 'Hindi'] } } : {}),
});
export const breadcrumbLd = (crumbs: { name: string; path: string }[]) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: abs(c.path) })),
});
export const faqLd = (faq: { q: string; a: string }[]) => ({
  '@context': 'https://schema.org', '@type': 'FAQPage',
  mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
});

export function faqHtml(faq: { q: string; a: string }[], heading = 'Questions people ask', id = 'questions') {
  return `<section class="faq" aria-labelledby="${id}"><h2 id="${id}">${esc(heading)}</h2>${faq.map((f) => `<details><summary><h3>${esc(f.q)}</h3></summary><p>${esc(f.a)}</p></details>`).join('')}</section>`;
}

// Website header: the marketing site's own bar (underline for the current page, not app-style tabs).
// "Sign in" and "Start free" go to the app (__APP__ is replaced when served: KARYA_APP_URL, or this server).
// site.js swaps them for "Open Karya" when the karya_signed_in flag cookie is present.
function chrome(p: Page) {
  const link = ([href, label]: [string, string]) => {
    const on = p.path === href || p.path.startsWith(href + '/');
    return `<li><a href="${href}"${on ? ' aria-current="page"' : ''}>${label}</a></li>`;
  };
  const nav = NAV.map(link).join('');
  return `<header class="site-head">
  <div class="site-head-in">
  <a class="mark" href="/"><span class="glyph" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 12.5l4 4 8-9" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></span>Karya</a>
  <nav class="site-nav" aria-label="Main"><ul>${nav}</ul></nav>
  <div class="head-cta" data-guest><a class="signin" href="__APP__/login">Sign in</a><a class="btn primary" data-intent-cta href="${p.signup ?? '__APP__/signup'}">Start free</a></div>
  <div class="head-cta" data-member hidden><a class="btn primary" href="__APP__/app">Open Karya</a></div>
  <details class="menu"><summary aria-label="Menu"><span class="burger" aria-hidden="true"></span>Menu</summary>
    <div class="menu-sheet"><ul>${nav}</ul><p class="menu-cta" data-guest><a class="btn primary" data-intent-cta href="${p.signup ?? '__APP__/signup'}">Start free, no card</a><a class="btn" href="__APP__/login">Sign in</a></p><p class="menu-cta" data-member hidden><a class="btn primary" href="__APP__/app">Open Karya</a></p></div>
  </details>
  </div>
</header>
<p class="notice" data-signed-out hidden role="status">You are signed out. <a href="__APP__/login">Sign in again</a></p>`;
}

function footer(p: Page) {
  const cats = JOBS.map((j) => `<li><a href="/automations/${j.slug}">${esc(j.label)}</a></li>`).join('');
  const inds = INDUSTRIES.map((i) => `<li><a href="/industries/${i.slug}">${esc(i.name)}</a></li>`).join('');
  const contact = [SITE.contactEmail && `<li><a href="mailto:${esc(SITE.contactEmail)}">${esc(SITE.contactEmail)}</a></li>`, SITE.whatsapp && `<li><a href="https://wa.me/${esc(SITE.whatsapp)}" rel="noopener">WhatsApp us</a></li>`].filter(Boolean).join('');
  const pre = `<section class="pre-foot" aria-labelledby="pf-h"><div class="pre-foot-in"><h2 id="pf-h">Take the first job off your plate</h2><p>${PLANS[0].credits} free credits. No card. Nothing goes to a customer until you approve.</p><p class="hero-cta" data-guest><a class="btn primary big" href="${p.signup ?? '__APP__/signup'}">Start free</a><a class="btn big" href="__APP__/login">Sign in</a></p><p class="hero-cta" data-member hidden><a class="btn primary big" href="__APP__/app">Open Karya</a></p></div></section>`;
  return `${p.kind === 'doc' ? pre : ''}
<footer class="foot">
  <div class="foot-cols">
    <div class="foot-brand"><a class="mark" href="/"><span class="glyph" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 12.5l4 4 8-9" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></span>Karya</a><p>AI automations for Indian businesses. Made in India.</p></div>
    <div><h2>Product</h2><ul><li><a href="/voice-notes-to-crm">Voice notes to CRM</a></li><li><a href="/automations">All automations</a></li><li><a href="/integrations">Integrations</a></li><li><a href="/pricing">Pricing</a></li></ul></div>
    <div><h2>Industries</h2><ul>${inds}</ul></div>
    <div><h2>Jobs</h2><ul>${cats}</ul></div>
    <div><h2>Company</h2><ul><li><a href="/security">Security and data</a></li><li><a href="/faq">FAQ</a></li>${contact}<li><a href="__APP__/login">Sign in</a></li></ul></div>
  </div>
  <p class="foot-note">© Karya · <a href="/sitemap.xml">Sitemap</a> · <a href="/llms.txt">llms.txt</a></p>
</footer>
<aside class="sticky-cta" data-guest hidden aria-label="Get started"><a class="btn primary" data-intent-cta href="${p.signup ?? '__APP__/signup'}">Start free</a>${SITE.whatsapp ? `<a class="btn" href="https://wa.me/${esc(SITE.whatsapp)}" rel="noopener">WhatsApp</a>` : `<a class="btn" href="__APP__/login">Sign in</a>`}</aside>`;
}

export function layout(p: Page, a: Asset) {
  const ld = [...(p.ld ?? [])];
  if (p.crumbs?.length) ld.push(breadcrumbLd(p.crumbs));
  const crumbs = p.crumbs && p.crumbs.length > 1
    ? `<nav class="crumbs" aria-label="Breadcrumb"><ol>${p.crumbs.map((c, i) => i === p.crumbs!.length - 1 ? `<li aria-current="page">${esc(c.name)}</li>` : `<li><a href="${c.path}">${esc(c.name)}</a></li>`).join('')}</ol></nav>` : '';
  const home = p.kind === 'home';
  return `<!doctype html>
<html lang="${SITE.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
${p.noindex ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">'}
${p.kind === 'error' ? '' : `<link rel="canonical" href="${abs(p.path)}">`}
<meta property="og:type" content="${p.ogType ?? 'website'}">
<meta property="og:site_name" content="${SITE.name}">
<meta property="og:locale" content="${SITE.locale}">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.description)}">
<meta property="og:url" content="${abs(p.path)}">
<meta property="og:image" content="${abs('/s/og.png')}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A Tamil voice note turned into a Zoho CRM lead in Karya">
<meta name="twitter:title" content="${esc(p.title)}"><meta name="twitter:description" content="${esc(p.description)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#123a26">
<link rel="icon" href="/s/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="text/plain" title="LLM summary" href="/llms.txt">
<link rel="preload" href="/s/fonts/Geist-Variable.woff2" as="font" type="font/woff2" crossorigin>
<script src="/s/${a.bootJs}"></script>
<link rel="stylesheet" href="/s/${a.css}">
${ld.map(jsonLd).join('\n')}
</head>
<body class="${home ? 'home' : p.kind === 'error' ? 'doc err' : 'doc'}">
<a class="skip" href="#main">Skip to content</a>
${chrome(p)}
<main id="main">
${crumbs}
${p.body}
</main>
${footer(p)}
<script src="/s/${a.siteJs}" defer></script>${home ? `<script src="/s/${a.homeJs}" defer></script>` : ''}
</body>
</html>
`;
}
