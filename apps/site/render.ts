// HTML rendering for the public site: one layout, SEO head, structured data. Pure functions, no framework.
import { SITE, CATEGORY_SLUG, INDUSTRIES } from './content.ts';
import { CATEGORIES } from '../../packages/core/src/index.ts';

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export const abs = (path: string) => `${SITE.origin}${path === '/' ? '/' : path}`;
/** JSON-LD as a data block. `<` is escaped so text can never close the script element. */
export const jsonLd = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

export interface Asset { css: string; homeJs: string; engineJs: string; engineCss: string }
export interface Page {
  path: string; title: string; description: string; body: string;
  ld?: unknown[]; crumbs?: { name: string; path: string }[];
  kind?: 'home' | 'doc' | 'error'; section?: string; noindex?: boolean; ogType?: 'website' | 'article';
  /** Plain-text version of the page's main content for llms-full.txt. */
  text?: string;
}

const NAV: [string, string][] = [['/', 'Live demo'], ['/automations', 'Automations'], ['/industries', 'Industries'], ['/voice-notes-to-crm', 'Voice notes'], ['/pricing', 'Pricing'], ['/faq', 'Questions']];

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

function chrome(p: Page) {
  const tab = ([href, label]: [string, string]) => {
    const on = href === '/' ? p.path === '/' : p.path === href || p.path.startsWith(href + '/');
    return `<a href="${href}"${on ? ' aria-current="page"' : ''}>${label}</a>`;
  };
  return `<header class="chrome">
  <a class="mark" href="/" aria-label="Karya home"><span class="glyph" aria-hidden="true">क</span>Karya</a>
  <nav class="tabs" aria-label="Main">${NAV.map(tab).join('')}</nav>
  <a class="account" href="/login">Sign in</a>
</header>`;
}

function footer() {
  const cats = CATEGORIES.map((c) => `<li><a href="/automations#${CATEGORY_SLUG[c]}">${esc(c)}</a></li>`).join('');
  const inds = INDUSTRIES.map((i) => `<li><a href="/industries/${i.slug}">${esc(i.name)}</a></li>`).join('');
  return `<footer class="foot">
  <div class="foot-cols">
    <div><h2>Automations</h2><ul>${cats}</ul></div>
    <div><h2>Industries</h2><ul>${inds}</ul></div>
    <div><h2>Product</h2><ul><li><a href="/voice-notes-to-crm">Voice notes to CRM</a></li><li><a href="/integrations">Integrations</a></li><li><a href="/pricing">Pricing</a></li><li><a href="/security">Security and data</a></li><li><a href="/faq">Questions</a></li></ul></div>
    <div><h2>Account</h2><ul><li><a href="/signup">Start free</a></li><li><a href="/login">Sign in</a></li></ul></div>
  </div>
  <p class="foot-note">Karya · AI automations for Indian businesses · <a href="/llms.txt">llms.txt</a></p>
</footer>`;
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
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#123a26">
<link rel="icon" href="/s/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="text/plain" title="LLM summary" href="/llms.txt">
<link rel="preload" href="/s/fonts/Geist-Variable.woff2" as="font" type="font/woff2" crossorigin>
${home ? `<link rel="stylesheet" href="/s/${a.engineCss}">` : ''}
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
${footer()}
${home ? `<script src="/s/${a.engineJs}" defer></script><script src="/s/${a.homeJs}" defer></script>` : ''}
</body>
</html>
`;
}
