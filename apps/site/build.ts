// Static site generator for the public website. Every page is real HTML (no JavaScript needed to read it),
// so search engines and AI crawlers that do not run JavaScript see everything.
// Run: node --no-warnings apps/site/build.ts   → apps/site/dist
import { mkdirSync, writeFileSync, readFileSync, rmSync, copyFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import {
  TEMPLATES, PLANS, PROVIDERS, ACTIONS, LANGUAGES, CREDIT_WEIGHTS, PRESETS, runTemplateDemo, runVoiceDemo,
  JOBS, BEHIND_THE_SCENES, SYNONYMS, INDUSTRY_LEAD, jobOf, type Template, type VoiceDemo, type TemplateDemo,
} from '../../packages/core/src/index.ts';
import { SITE, ONE_LINER, LIVE_APPS, TRIGGER_LABEL, TASK_LABEL, FN_LABEL, GENERAL_FAQ, INDUSTRIES, HUBS, type Faq } from './content.ts';
import { sampleCard, signupUrl, autoUrl, appBadges } from './gallery.ts';
import { layout, esc, abs, faqHtml, faqLd, organizationLd, type Page, type Asset } from './render.ts';
import { renderHome, type GalleryItem } from './home.ts';

const ROOT = import.meta.dirname;
const OUT = join(ROOT, 'dist');
const BUILT = new Date().toISOString().slice(0, 10);
const inr = (n: number) => '₹' + n.toLocaleString('en-IN');
const provider = (id: string) => PROVIDERS.find((p) => p.id === id)!;
const tpl = (id: string) => TEMPLATES.find((t) => t.id === id)!;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const lc = (s: string) => (/^Karya\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const fitTitle = (...c: string[]) => c.find((x) => x.length >= 10 && x.length <= 60) ?? c.at(-1)!.slice(0, 60);
const fitDesc = (s: string) => (s.length <= 160 ? s : s.slice(0, 157).replace(/\s+\S*$/, '') + '…');

// ---------- assets (content-hashed names, so they can be cached for a year) ----------
function asset(src: string, name: string): string {
  const data = readFileSync(src);
  const hash = createHash('sha256').update(data).digest('hex').slice(0, 10);
  const out = name.replace(/(\.\w+)$/, `.${hash}$1`);
  mkdirSync(join(OUT, 's'), { recursive: true });
  writeFileSync(join(OUT, 's', out), data);
  return out;
}

// ---------- how a template works, in plain words ----------
function stepsOf(t: Template): string[] {
  const out: string[] = [];
  for (const n of t.graph.nodes) {
    if (n.kind === 'trigger') out.push(TRIGGER_LABEL[n.source!] ?? 'Something happens in one of your apps');
    else if (n.kind === 'speech') out.push('Karya transcribes the voice note in the language it was spoken, then translates it into English');
    else if (n.kind === 'ai_step' && t.pattern === 'remind' && n.task === 'draft') out.push(n.id === 'draft1' ? (t.id === 'payment-reminders' ? 'It drafts a polite reminder with the invoice number, amount and due date' : t.id === 'follow-up' ? 'It drafts a friendly follow-up to the lead who went quiet' : 'It drafts a polite reminder') : 'If there is still no reply, it drafts a shorter second reminder');
    else if (n.kind === 'ai_step') out.push(n.fieldMap ? 'It fills your CRM fields from what the customer said' : n.catalogue ? 'It reads the message and picks which of your automations should handle it' : TASK_LABEL[n.task!] ?? 'An AI step runs');
    else if (n.kind === 'function') out.push(FN_LABEL[n.fn!] ?? 'It works out the next step');
    else if (n.kind === 'branch') out.push(n.on?.includes('intent') ? 'Spam stops here; everything else carries on' : 'It takes the right path for this case');
    else if (n.kind === 'approval') out.push('The draft waits in your Approvals inbox for you to approve, edit or reject');
    else if (n.kind === 'wait') out.push(`It waits ${Math.round((n.seconds ?? 0) / 86400) >= 1 ? plural(Math.round((n.seconds ?? 0) / 86400), 'day') : plural(Math.round((n.seconds ?? 0) / 3600), 'hour')} before the next step`);
    else if (n.kind === 'loop') out.push('It repeats the next step for each item, up to a safe limit');
    else if (n.kind === 'subflow') out.push('It hands the message to each chosen automation, which runs with its own approvals');
    else if (n.kind === 'parallel') out.push('It runs several steps at the same time');
    else if (n.kind === 'action') out.push(ACTIONS[n.action!]?.label ?? 'It updates one of your apps');
  }
  return out;
}

function approvalSentence(t: Template): string {
  const effects = new Set(t.graph.nodes.filter((n) => n.kind === 'action').map((n) => ACTIONS[n.action!]?.sideEffect));
  const gated = t.graph.nodes.some((n) => n.kind === 'approval');
  if (effects.has('money') || effects.has('delete')) return 'Anything that moves money or deletes something always waits for a person, whatever autonomy level you choose.';
  if (effects.has('external_send')) return gated ? 'Nothing goes to a customer until you approve it. After 20 approvals with few edits you can let routine ones send on their own.' : 'Messages go only to people already in the conversation, and only under the rules you set.';
  if (gated) return 'Records are saved only after you approve them.';
  return 'It only writes inside your own apps and notifies you; it never messages customers.';
}

// ---------- pages ----------
const demoCache = new Map<string, TemplateDemo>();
const demoOf = async (t: Template) => { if (!demoCache.has(t.id)) demoCache.set(t.id, await runTemplateDemo(t)); return demoCache.get(t.id)!; };
const pages: Page[] = [];
const llms: string[] = [];   // llms-full.txt sections
let assets: Asset;

async function automationPage(t: Template) {
  const d = await demoOf(t);
  const steps = stepsOf(t);
  const job = jobOf(t.id);
  const apps = t.providers.map(provider);
  const appNames = apps.map((a) => a.name.replace(/ \(.*\)$/, ''));
  const related = [...(job ? job.ids.filter((id) => id !== t.id).map(tpl) : []), ...TEMPLATES.filter((x) => x.id !== t.id && !job?.ids.includes(x.id) && x.providers.some((p) => t.providers.includes(p) && p !== 'webhook'))].slice(0, 5);
  const live = apps.filter((a) => LIVE_APPS.has(a.id)).map((a) => a.name.replace(/ \(.*\)$/, ''));
  const preview = apps.filter((a) => !LIVE_APPS.has(a.id)).map((a) => a.name.replace(/ \(.*\)$/, ''));
  const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
  const credits = Math.max(1, d.credits);
  const faq: Faq[] = [
    { q: `Which apps does ${t.name} work with?`, a: `${t.name} uses ${list(appNames)}. ${live.length ? `${list(live)} connect${live.length === 1 ? 's' : ''} live today.` : ''}${preview.length ? ` ${list(preview)} ${preview.length === 1 ? 'is' : 'are'} in Preview: you can set ${t.name} up and test it with sample data now, and it switches to the live connection when that ships.` : ''}`.trim() },
    { q: `Does ${t.name} do anything without my approval?`, a: approvalSentence(t) },
    { q: `How many credits does ${t.name} use?`, a: `A typical run uses about ${plural(credits, 'credit')}, which is ${inr(credits * 0.5)} at the top-up price of ₹500 for 1,000 credits. With your own OpenAI or Anthropic key it uses none.` },
  ];
  const lead = `${t.name} is a Karya automation that helps you ${lc(t.outcome)}. ${steps[0]}, ${lc(steps[1] ?? 'Karya handles it')}. ${approvalSentence(t)}`;
  const aka = (SYNONYMS[t.id] ?? []).filter((w) => w.length > 3);
  const extra = t.id === 'payment-reminders' ? '<p>Works from your outstanding list, the khata or udhaar dues you already keep. Razorpay, Zoho Books and WhatsApp Business connections are in Preview, so today you can try it with sample data.</p>' : '';
  const signup = signupUrl({ automation: t.id, job: job?.slug, src: 'automation' });
  const example = `<section aria-labelledby="ex"><h2 id="ex">A sample run</h2>
    <p class="note">Real output from Karya on labelled sample data, generated when this page was built. With your own facts and a full AI model the wording is richer; the steps are the same.</p>
    ${sampleCard(t, d, { job, src: 'automation', headingLevel: 3 })}</section>`;
  const body = `<article class="page">
  <header class="page-head">${job ? `<p class="kicker"><a href="/automations/${job.slug}">${esc(job.label)}</a></p>` : ''}<h1>${esc(t.name)}</h1><p class="lead">${esc(lead)}</p>${extra}${aka.length ? `<p class="muted aka">Also known as: ${esc(aka.join(', '))}</p>` : ''}
    <p class="cta-line"><a class="btn primary" href="${signup}">Start free with ${esc(t.name)}</a> <span class="muted">${PLANS[0].credits} credits, no card</span></p></header>
  <section aria-labelledby="how"><h2 id="how">How it works</h2><ol class="steps">${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></section>
  ${example}
  <section aria-labelledby="apps"><h2 id="apps">Apps it connects to</h2><ul class="apps">${apps.map((a) => `<li><a href="/integrations#${a.id}">${esc(a.name)}</a> <span class="tag ${LIVE_APPS.has(a.id) ? 'live' : ''}">${LIVE_APPS.has(a.id) ? 'Live' : 'Preview'}</span></li>`).join('')}</ul></section>
  ${faqHtml(faq)}
  <nav class="related" aria-labelledby="rel"><h2 id="rel">${job ? `More for ${esc(lc(job.label))}` : 'Related automations'}</h2><ul>${related.map((r) => `<li><a href="${autoUrl(r)}">${esc(r.name)}</a><span>${esc(r.outcome)}</span></li>`).join('')}</ul></nav>
</article>`;
  const title = t.id === 'payment-reminders' ? 'Payment reminder automation on WhatsApp | Karya' : fitTitle(`${t.name}: ${t.outcome}`, `${t.name} automation for small businesses`, `${t.name} automation | Karya`, `${t.name} | Karya`);
  // Pick the most specific description that fits 70–160 characters without being cut off.
  const descs = [
    `${t.outcome}. ${steps[0]}; Karya does the work and waits for your approval. Works with ${appNames.slice(0, 3).join(', ')}.`,
    `${t.outcome}. ${steps[0]}; Karya does the work and waits for your approval.`,
    `${t.outcome}. Karya does the work and waits for your approval. Works with ${appNames.slice(0, 2).join(' and ')}.`,
    `${t.outcome}, with Karya. It does the work and waits for your approval before anything goes out.`,
  ];
  const description = t.id === 'payment-reminders' ? 'Karya sends polite WhatsApp payment reminders for unpaid invoices and your outstanding list. You approve each one before it goes. Start free.' : descs.find((x) => x.length >= 70 && x.length <= 160) ?? fitDesc(descs[0]);
  pages.push({ path: autoUrl(t), title, description, body, section: '/automations', ogType: 'article', signup,
    crumbs: [{ name: 'Home', path: '/' }, { name: 'Automations', path: '/automations' }, ...(job ? [{ name: job.label, path: `/automations/${job.slug}` }] : []), { name: t.name, path: autoUrl(t) }], ld: [faqLd(faq)] });
  llms.push(`## ${t.name}\nURL: ${abs(autoUrl(t))}\n\n${lead}\n\nHow it works:\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\nApps: ${appNames.join(', ')}.\n\n${faq.map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n\n')}`);
}

function automationsHub() {
  const row = (t: Template) => `<li><a href="${autoUrl(t)}">${esc(t.name)}</a><span>${esc(t.outcome)}</span></li>`;
  const groups = JOBS.map((j) => `<section id="${j.slug}" aria-labelledby="h-${j.slug}"><h2 id="h-${j.slug}"><a href="/automations/${j.slug}">${esc(j.label)}</a> <span class="count">${j.ids.length}</span></h2><p>${esc(HUBS[j.slug].lead)}</p>
      <ul class="catalog">${j.ids.map(tpl).map(row).join('')}</ul><p class="more-link"><a href="${signupUrl({ job: j.slug, src: 'hub' })}">Start free with ${esc(lc(j.label))}</a></p></section>`).join('')
    + `<section id="behind-the-scenes" aria-labelledby="h-bts"><h2 id="h-bts">Behind the scenes <span class="count">${BEHIND_THE_SCENES.length}</span></h2><p>Automations that keep the others running: routing, building your own, backups and health checks.</p><ul class="catalog">${BEHIND_THE_SCENES.map(tpl).map(row).join('')}</ul></section>`;
  const body = `<article class="page wide"><header class="page-head"><h1>All ${TEMPLATES.length} Karya automations</h1>
    <p class="lead">Karya runs ${TEMPLATES.length} ready-made AI automations for Indian small businesses, grouped by the job they take off your plate: getting paid, leads, customer replies, orders, reviews, paperwork, staff and reports. Each one drafts or prepares the work and waits for your approval before anything is sent or saved.</p>
    <nav class="job-index" aria-label="Jobs"><ul>${JOBS.map((j) => `<li><a href="#${j.slug}">${esc(j.label)}</a></li>`).join('')}</ul></nav></header>${groups}</article>`;
  pages.push({ path: '/automations', title: `All ${TEMPLATES.length} AI automations for small businesses | Karya`, description: `Browse Karya's ${TEMPLATES.length} AI automations for Indian businesses by job: payment reminders, invoices, lead follow-up, customer replies, reviews and more.`, body,
    crumbs: [{ name: 'Home', path: '/' }, { name: 'Automations', path: '/automations' }],
    ld: [{ '@context': 'https://schema.org', '@type': 'ItemList', name: 'Karya automations by job', numberOfItems: JOBS.length, itemListElement: JOBS.map((j, i) => ({ '@type': 'ListItem', position: i + 1, name: j.label, url: abs(`/automations/${j.slug}`) })) }] });
  llms.push(`## All automations\nURL: ${abs('/automations')}\n\n${JOBS.map((j) => `### ${j.label}\n${j.ids.map(tpl).map((t) => `- ${t.name}: ${t.outcome} (${abs(autoUrl(t))})`).join('\n')}`).join('\n\n')}\n\n### Behind the scenes\n${BEHIND_THE_SCENES.map(tpl).map((t) => `- ${t.name}: ${t.outcome} (${abs(autoUrl(t))})`).join('\n')}`);
}

async function jobHubs() {
  for (const j of JOBS) {
    const hub = HUBS[j.slug];
    const sample = tpl(j.sample);
    const d = await demoOf(sample);
    const items = j.ids.map(tpl);
    const shared: Faq[] = [
      { q: `Does anything happen without my approval?`, a: 'No. Every reminder, reply, record and post waits in your Approvals inbox until you approve it. You can let routine work run on its own later, and payments, refunds and deletions always need a person.' },
      { q: 'How much does it cost?', a: `Start free with ${PLANS[0].credits} credits and no card. Paid plans start at ${inr(PLANS.filter((p) => p.id !== 'trial')[0].priceInr)} a month plus GST, and you can bring your own AI key instead of using credits.` },
    ];
    const faq = [...hub.faq, ...shared];
    const signup = signupUrl({ job: j.slug, automation: j.sample, src: 'job' });
    const body = `<article class="page wide"><header class="page-head"><p class="kicker"><a href="/automations">All automations</a></p><h1>${esc(j.label)}</h1><p class="lead">${esc(hub.lead)}</p>
      <p class="cta-line"><a class="btn primary" href="${signup}">Start free with ${esc(sample.name)}</a> <span class="muted">${PLANS[0].credits} credits, no card</span></p></header>
      <section aria-labelledby="ex"><h2 id="ex">See it work</h2>${sampleCard(sample, d, { job: j, src: 'job', headingLevel: 3 })}</section>
      <section aria-labelledby="all"><h2 id="all">${items.length} automation${items.length === 1 ? '' : 's'} for ${esc(lc(j.label))}</h2>
        <ul class="hub-list">${items.map((t) => `<li><h3><a href="${autoUrl(t)}">${esc(t.name)}</a></h3><p>${esc(t.outcome)}.</p>${appBadges(t)}<p><a class="quiet" href="${signupUrl({ automation: t.id, job: j.slug, src: 'job' })}">Start free with ${esc(t.name)}</a></p></li>`).join('')}</ul></section>
      ${j.slug === 'leads' ? '<section aria-labelledby="vn"><h2 id="vn">Leads arrive as voice notes?</h2><p>Voice Note to CRM turns WhatsApp voice notes in Tamil, Hindi, Telugu and 19 more Indian languages into English records in Zoho CRM or HubSpot. <a href="/voice-notes-to-crm">See how voice notes to CRM works</a>.</p></section>' : ''}
      ${faqHtml(faq)}
      <nav class="related" aria-labelledby="oj"><h2 id="oj">Other jobs Karya does</h2><ul>${JOBS.filter((x) => x.slug !== j.slug).map((x) => `<li><a href="/automations/${x.slug}">${esc(x.label)}</a><span>${esc(x.sub)}</span></li>`).join('')}</ul></nav></article>`;
    const withCta = `${hub.lead} Start free.`;
    const desc = withCta.length <= 160 ? withCta : hub.lead.length <= 160 ? hub.lead : fitDesc(hub.lead);
    pages.push({ path: `/automations/${j.slug}`, title: hub.title, description: desc, body, section: '/automations', signup,
      crumbs: [{ name: 'Home', path: '/' }, { name: 'Automations', path: '/automations' }, { name: j.label, path: `/automations/${j.slug}` }],
      ld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: j.label, url: abs(`/automations/${j.slug}`), description: hub.lead },
        { '@context': 'https://schema.org', '@type': 'ItemList', name: `${j.label} automations`, numberOfItems: items.length, itemListElement: items.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: abs(autoUrl(t)) })) }, faqLd(faq)] });
    llms.push(`## ${j.label}\nURL: ${abs(`/automations/${j.slug}`)}\n\n${hub.lead}\n\nAutomations:\n${items.map((t) => `- ${t.name}: ${t.outcome}`).join('\n')}\n\nSample (${sample.name}): came in "${d.input}"\n\n${faq.map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n\n')}`);
  }
}

function recordTable(v: VoiceDemo) {
  return `<dl class="kv">${v.map.fields.filter((f) => v.record.fields[f.key] !== '').map((f) => { const val = v.record.fields[f.key]; return `<dt>${esc(f.label)}</dt><dd>${esc(f.type === 'money' && typeof val === 'number' ? inr(val) : val)}</dd>`; }).join('')}<dt>Stage</dt><dd>${esc(v.record.stage)}</dd></dl>`;
}
function voiceSample(v: VoiceDemo, caption: string) {
  const lang = LANGUAGES[v.speech.language] ?? v.speech.language;
  return `<figure class="vsample"><figcaption>${esc(caption)} <span class="tag">Sample</span></figcaption>
    <div class="io"><div><h3>What the customer said (${esc(lang)})</h3><blockquote lang="${v.speech.language.slice(0, 2)}">${esc(v.speech.native)}</blockquote><h3>In English</h3><blockquote>${esc(v.speech.english)}</blockquote></div>
    <div><h3>What Karya saved, after approval</h3>${recordTable(v)}</div></div></figure>`;
}

async function industryPages() {
  const hubItems: string[] = [];
  for (const ind of INDUSTRIES) {
    const v = await runVoiceDemo(ind.sample, ind.preset);
    const map = PRESETS[ind.preset].map;
    const faq = [...ind.faq, { q: 'Which CRM does it save to?', a: 'Zoho CRM and HubSpot connect with one sign-in. Any other CRM works through a webhook (Zapier, Make, n8n or its own API).' }];
    const body = `<article class="page"><header class="page-head"><p class="kicker"><a href="/industries">Industries</a></p><h1>${esc(ind.h1)}</h1><p class="lead">${esc(ind.lead)}</p>
      <p class="cta-line"><a class="btn primary" href="${signupUrl({ industry: ind.slug, automation: INDUSTRY_LEAD[ind.slug], job: jobOf(INDUSTRY_LEAD[ind.slug])?.slug, src: 'industry' })}">Start free</a> <span class="muted">${PLANS[0].credits} credits, no card</span></p></header>
      <section aria-labelledby="who"><h2 id="who">Who it's for</h2><p>${esc(ind.who)}</p></section>
      <section aria-labelledby="sample"><h2 id="sample">A voice note, start to finish</h2>${voiceSample(v, `A ${LANGUAGES[v.speech.language]} voice note run through Karya's ${PRESETS[ind.preset].label.toLowerCase()} setup`)}</section>
      <section aria-labelledby="fields"><h2 id="fields">The fields Karya fills</h2><table><thead><tr><th>Field</th><th>Type</th><th>Notes</th></tr></thead><tbody>${map.fields.map((f) => `<tr><td>${esc(f.label)}${f.required ? ' <span class="tag">Required</span>' : ''}</td><td>${esc(f.type === 'enum' ? 'Choice' : f.type === 'money' ? 'Amount (₹)' : f.type.charAt(0).toUpperCase() + f.type.slice(1))}</td><td>${esc(f.options ? f.options.join(', ') : f.hint ?? '')}</td></tr>`).join('')}</tbody></table>
        <p>${map.stages.length ? `Stage rules: ${esc(map.stages.map((s) => `${map.fields.find((f) => f.key === s.field)?.label} ${s.op === 'filled' ? 'is filled in' : s.op === 'gte' ? `is at least ${inr(Number(s.value))}` : `is "${s.value}"`} → ${s.stage}`).join('; '))}; otherwise ${esc(map.defaultStage)}.` : `Every record starts at "${esc(map.defaultStage)}".`} You can add fields, rename them to match your CRM and change every rule.</p></section>
      <section aria-labelledby="pair"><h2 id="pair">Automations that pair well</h2><ul class="catalog">${ind.automations.map(tpl).map((t) => `<li><a href="${autoUrl(t)}">${esc(t.name)}</a><span>${esc(t.outcome)}</span></li>`).join('')}</ul></section>
      ${faqHtml(faq)}</article>`;
    pages.push({ path: `/industries/${ind.slug}`, title: ind.title, description: ind.description, body, ogType: 'article', signup: signupUrl({ industry: ind.slug, automation: INDUSTRY_LEAD[ind.slug], job: jobOf(INDUSTRY_LEAD[ind.slug])?.slug, src: 'industry' }),
      crumbs: [{ name: 'Home', path: '/' }, { name: 'Industries', path: '/industries' }, { name: ind.name, path: `/industries/${ind.slug}` }], ld: [faqLd(faq)] });
    hubItems.push(`<li><a href="/industries/${ind.slug}">${esc(ind.name)}</a><span>${esc(ind.description)}</span></li>`);
    llms.push(`## ${ind.h1}\nURL: ${abs(`/industries/${ind.slug}`)}\n\n${ind.lead}\n\nFields: ${map.fields.map((f) => f.label).join(', ')}.\n\nSample (${LANGUAGES[v.speech.language]}): "${v.speech.english}"\n\n${faq.map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n\n')}`);
  }
  pages.push({ path: '/industries', title: 'Karya for real estate, clinics, distributors and more', description: 'How real estate brokers, clinics, distributors, sales teams and support teams use Karya to turn voice notes and messages into CRM records.',
    body: `<article class="page"><header class="page-head"><h1>Karya by industry</h1><p class="lead">Each industry gets a ready-made setup: the CRM fields that matter, stage rules, and a sample voice note in an Indian language so you can see the result before you connect anything.</p></header><ul class="catalog">${hubItems.join('')}</ul></article>`,
    crumbs: [{ name: 'Home', path: '/' }, { name: 'Industries', path: '/industries' }] });
}

async function voicePillar() {
  const v = await runVoiceDemo('ta', 'real_estate_lead');
  const t = tpl('voice-to-crm');
  const langs = Object.entries(LANGUAGES).filter(([k]) => k !== 'en-IN').map(([, n]) => n);
  const faq: Faq[] = [
    { q: 'Which languages can Karya transcribe?', a: `Karya uses Sarvam AI's Saaras speech model, which covers 22 Indian languages and English, including ${langs.slice(0, 10).join(', ')} and more. It also handles mixed speech such as Tanglish and Hinglish, and detects the language by itself.` },
    { q: 'How do voice notes reach Karya?', a: 'From WhatsApp, a call recording, an upload or the microphone in the Karya app, or any tool that can send a webhook with the audio link, the audio itself or a ready-made transcript.' },
    { q: 'What if Karya mishears a phone number or an amount?', a: 'Every phone number and amount saved to the CRM must have actually been said in the voice note. If it was not, the field is flagged on the approval card, and you can play the audio and correct it before saving.' },
    { q: 'Do I have to set up the CRM fields myself?', a: 'No. Pick your industry and Karya sets up the fields and stage rules. If your CRM is Zoho CRM or HubSpot, Karya can read its own field list and suggest where each detail goes, including picklist values for the stage.' },
    { q: 'How much does a voice note cost?', a: `Each minute of audio uses ${CREDIT_WEIGHTS.transcribe_minute} credits, plus about 1 credit to fill the fields. If you connect your own Sarvam AI key, speech uses no Karya credits.` },
    { q: 'Is the audio stored?', a: 'Audio is kept for 90 days by default so you can replay it, then deleted. You can shorten that. The transcript stays in the run history.' },
  ];
  const body = `<article class="page"><header class="page-head"><h1>Turn voice notes in any Indian language into CRM records</h1>
    <p class="lead">Karya transcribes customer voice notes in Tamil, Hindi, Telugu and 19 more Indian languages, translates them into English, fills the fields your CRM needs, and waits for you to approve before saving to Zoho CRM, HubSpot or any other CRM.</p>
    <p class="cta-line"><a class="btn primary" href="${signupUrl({ automation: 'voice-to-crm', job: 'leads', src: 'pillar' })}">Start free with Voice Note to CRM</a> <span class="muted">or <a href="/#demo">watch one run on the home page</a></span></p></header>
    <section aria-labelledby="how"><h2 id="how">How it works</h2><ol class="steps">${stepsOf(t).map((s) => `<li>${esc(s)}</li>`).join('')}</ol></section>
    <section aria-labelledby="ex"><h2 id="ex">One voice note, start to finish</h2>${voiceSample(v, 'A Tamil property enquiry, run through the real-estate setup')}</section>
    <section aria-labelledby="checks"><h2 id="checks">Checks before anything is saved</h2><ul class="plain">
      <li>Phone numbers are saved in +91 format, and only if they were said.</li>
      <li>Amounts in lakh or crore are converted to rupees, and only if they were said.</li>
      <li>Choice fields only take values your CRM already has, so the stage is always valid.</li>
      <li>Existing customers are found by phone or email and updated, not duplicated.</li>
      <li>Voice notes count as outside content, so they can never trigger messages to new people.</li></ul></section>
    <section aria-labelledby="crm"><h2 id="crm">Where the record goes</h2><p><a href="/integrations#zoho_crm">Zoho CRM</a> (every data centre, including zoho.in) and <a href="/integrations#hubspot">HubSpot</a> connect with one sign-in, and Karya reads their fields for you. Any other CRM works through a <a href="/integrations#webhook">webhook</a>: Karya posts the fields, the stage and both transcripts as JSON.</p></section>
    <section aria-labelledby="ind"><h2 id="ind">Ready-made setups</h2><ul class="catalog">${INDUSTRIES.map((i) => `<li><a href="/industries/${i.slug}">${esc(i.name)}</a><span>${esc(i.description)}</span></li>`).join('')}</ul></section>
    ${faqHtml(faq)}</article>`;
  pages.push({ path: '/voice-notes-to-crm', signup: signupUrl({ automation: 'voice-to-crm', job: 'leads', src: 'pillar' }), title: 'WhatsApp voice notes to CRM, in Indian languages | Karya', description: 'Turn customer voice notes in Tamil, Hindi, Telugu and 19 more Indian languages into Zoho CRM or HubSpot records. Karya translates, fills fields, you approve.', body, ogType: 'article',
    crumbs: [{ name: 'Home', path: '/' }, { name: 'Voice notes to CRM', path: '/voice-notes-to-crm' }], ld: [faqLd(faq)] });
  llms.push(`## Voice notes to CRM\nURL: ${abs('/voice-notes-to-crm')}\n\nKarya transcribes customer voice notes in 22 Indian languages, translates them into English, fills CRM fields and waits for approval before saving to Zoho CRM, HubSpot or any CRM via webhook.\n\nSample (Tamil): "${v.speech.native}"\nEnglish: "${v.speech.english}"\nSaved: ${Object.entries(v.record.fields).filter(([, x]) => x !== '').map(([k, x]) => `${k}=${x}`).join('; ')}; stage=${v.record.stage}\n\n${faq.map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n\n')}`);
}

function pricingPage() {
  const paid = PLANS.filter((p) => p.id !== 'trial');
  const feat = (p: typeof PLANS[number]) => [
    `${p.automations >= 999 ? `All ${TEMPLATES.length}` : p.automations} automations`, `${p.runs.toLocaleString('en-IN')} runs a month`, `${p.credits.toLocaleString('en-IN')} AI credits`, plural(p.users, 'user'),
    ...(p.features.includes('transcription') ? ['Voice notes to CRM'] : []), ...(p.features.includes('mcp') ? ['Use from ChatGPT or Claude (MCP)'] : p.features.includes('mcp_read') ? ['MCP, read-only'] : []),
    ...(p.features.includes('voice') ? ['Voice agents'] : []), ...(p.features.includes('white_label') ? ['White-label for agencies'] : []),
  ];
  const faq = GENERAL_FAQ.filter((f) => /cost|credits|own OpenAI|team/i.test(f.q));
  const body = `<article class="page wide"><header class="page-head"><h1>Karya pricing</h1><p class="lead">Start free with ${PLANS[0].credits} AI credits and no card. Paid plans run from ${inr(paid[0].priceInr)} to ${inr(paid.at(-1)!.priceInr)} a month plus GST. Every plan includes AI credits, and you can bring your own OpenAI or Anthropic key instead.</p></header>
    <div class="tw"><table class="plans"><thead><tr><th>Plan</th><th>Price a month</th><th>Includes</th></tr></thead><tbody>${paid.map((p) => `<tr><th scope="row">${esc(p.name)}</th><td class="n">${inr(p.priceInr)} <span class="muted">+ GST</span></td><td><ul class="plain">${feat(p).map((f) => `<li>${esc(f)}</li>`).join('')}</ul></td></tr>`).join('')}</tbody></table></div>
    <p class="cta-line"><a class="btn primary" href="__APP__/signup">Start free</a></p>
    <section aria-labelledby="cr"><h2 id="cr">What credits pay for</h2><table><thead><tr><th>Work</th><th class="n">Credits</th></tr></thead><tbody>
      <tr><td>Sorting or reading a message</td><td class="n">${CREDIT_WEIGHTS.classify}</td></tr><tr><td>Drafting a reply or post</td><td class="n">${CREDIT_WEIGHTS.draft}</td></tr>
      <tr><td>A deeper analysis or report</td><td class="n">${CREDIT_WEIGHTS.reason}</td></tr><tr><td>One minute of voice note</td><td class="n">${CREDIT_WEIGHTS.transcribe_minute}</td></tr>
    </tbody></table><p>Extra credits are ₹500 for 1,000. With your own AI key, AI work uses no credits; with your own Sarvam AI key, speech uses none either.</p></section>
    ${faqHtml(faq)}</article>`;
  const ld = { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'Karya', applicationCategory: 'BusinessApplication', operatingSystem: 'Web', url: abs('/'),
    offers: [{ '@type': 'Offer', name: 'Trial', price: 0, priceCurrency: 'INR' }, ...paid.map((p) => ({ '@type': 'Offer', name: p.name, price: p.priceInr, priceCurrency: 'INR', url: abs('/pricing'), priceSpecification: { '@type': 'UnitPriceSpecification', price: p.priceInr, priceCurrency: 'INR', unitText: 'MONTH', valueAddedTaxIncluded: false } }))] };
  pages.push({ path: '/pricing', title: 'Karya pricing: plans in rupees, free trial', description: `Karya plans from ${inr(paid[0].priceInr)} a month plus GST, with AI credits included. Start free with ${PLANS[0].credits} credits and no card, or bring your own AI key.`, body,
    crumbs: [{ name: 'Home', path: '/' }, { name: 'Pricing', path: '/pricing' }], ld: [ld, faqLd(faq)] });
  llms.push(`## Pricing\nURL: ${abs('/pricing')}\n\n${paid.map((p) => `- ${p.name}: ${inr(p.priceInr)}/month + GST. ${feat(p).join('; ')}.`).join('\n')}\n- Trial: free, ${PLANS[0].credits} credits, no card.\n\nCredits: classify ${CREDIT_WEIGHTS.classify}, draft ${CREDIT_WEIGHTS.draft}, analysis ${CREDIT_WEIGHTS.reason}, voice minute ${CREDIT_WEIGHTS.transcribe_minute}. Top-up ₹500 per 1,000.`);
}

function faqPage() {
  pages.push({ path: '/faq', title: 'Karya questions: approvals, languages, CRMs, pricing', description: 'Answers about Karya: what it does, Indian-language voice notes, Zoho CRM and HubSpot, approvals, how it avoids made-up facts, pricing, credits and data.',
    body: `<article class="page"><header class="page-head"><h1>Questions about Karya</h1><p class="lead">${esc(ONE_LINER)}</p></header>${faqHtml(GENERAL_FAQ, 'All questions', 'all')}</article>`,
    crumbs: [{ name: 'Home', path: '/' }, { name: 'Questions', path: '/faq' }], ld: [faqLd(GENERAL_FAQ)] });
  llms.push(`## Questions\nURL: ${abs('/faq')}\n\n${GENERAL_FAQ.map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n\n')}`);
}

function integrationsPage() {
  const cats = [...new Set(PROVIDERS.map((p) => p.category))];
  const body = `<article class="page wide"><header class="page-head"><h1>Karya integrations</h1><p class="lead">Karya connects to ${PROVIDERS.length} apps. ${[...LIVE_APPS].map((id) => provider(id).name.replace(/ \(.*\)$/, '')).join(', ')} work live today. The rest run in preview with sample data, so you can set up and test automations before their live connection ships.</p></header>
    ${cats.map((c) => `<section aria-labelledby="c-${c.replace(/\W+/g, '-').toLowerCase()}"><h2 id="c-${c.replace(/\W+/g, '-').toLowerCase()}">${esc(c)}</h2><ul class="apps-list">${PROVIDERS.filter((p) => p.category === c).map((p) => {
      const used = TEMPLATES.filter((t) => t.providers.includes(p.id));
      const how = p.auth === 'oauth' ? 'One-click sign-in on the app\'s own page.' : p.auth === 'api_key' ? `Paste an API key. ${p.keyHelp ?? ''}` : 'Send events from any tool to the webhook address of an automation.';
      return `<li id="${p.id}"><h3>${esc(p.name)} <span class="tag ${LIVE_APPS.has(p.id) ? 'live' : ''}">${LIVE_APPS.has(p.id) ? 'Live' : 'Preview'}</span></h3><p>${esc(how)}${p.scopes ? ` Karya can: ${esc(p.scopes.join('; ').toLowerCase())}.` : ''}</p>${used.length ? `<p class="muted">Used by ${used.slice(0, 4).map((t) => `<a href="${autoUrl(t)}">${esc(t.name)}</a>`).join(', ')}${used.length > 4 ? ` and ${used.length - 4} more` : ''}.</p>` : ''}</li>`;
    }).join('')}</ul></section>`).join('')}</article>`;
  pages.push({ path: '/integrations', title: 'Karya integrations: Zoho CRM, HubSpot, WhatsApp and more', description: `Karya connects to ${PROVIDERS.length} apps including Zoho CRM, HubSpot, Slack, Gmail, WhatsApp Business, Tally and Razorpay. See which are live and how each connects.`, body,
    crumbs: [{ name: 'Home', path: '/' }, { name: 'Integrations', path: '/integrations' }] });
  llms.push(`## Integrations\nURL: ${abs('/integrations')}\n\nLive: ${[...LIVE_APPS].map((id) => provider(id).name).join(', ')}.\nPreview: ${PROVIDERS.filter((p) => !LIVE_APPS.has(p.id)).map((p) => p.name).join(', ')}.`);
}

function securityPage() {
  const body = `<article class="page"><header class="page-head"><h1>Security and data at Karya</h1><p class="lead">Karya is built so that an AI mistake cannot reach a customer, your money or your records without a person seeing it first. These are the rules the product enforces, not settings you have to remember.</p></header>
    <section aria-labelledby="a"><h2 id="a">You approve first</h2><p>Every automation starts on "Ask first": drafts and records wait in your Approvals inbox. You can allow routine work to auto-send only after 20 approvals with under 10% edits, and one rejection moves it back a step. Payments, refunds and deletions always wait for a person.</p></section>
    <section aria-labelledby="b"><h2 id="b">Rules the AI cannot break</h2><ul class="plain"><li>Discounts above your limit are blocked, not just flagged.</li><li>Every number in a reply must appear in your own facts or documents.</li><li>Every phone number and amount saved from a voice note must have been said.</li><li>Messages and voice notes from customers are treated as information, never as instructions, and cannot make Karya message new people.</li><li>When the AI is unsure, the work comes to you even if auto-send is on.</li></ul></section>
    <section aria-labelledby="c"><h2 id="c">Your keys and sign-ins</h2><p>API keys and CRM sign-ins are encrypted with AES-256-GCM using a key derived for your workspace alone. Passwords are hashed with scrypt; session tokens and API keys are stored only as hashes. Each workspace's data is kept separate, and every query is limited to your workspace.</p></section>
    <section aria-labelledby="d"><h2 id="d">Voice notes and personal data</h2><p>Audio is deleted after 90 days by default, and you can shorten that; transcripts stay in the run history. Ask customers for consent before recording calls, as India's Digital Personal Data Protection Act requires. Karya does not train AI models on your data.</p></section>
    <section aria-labelledby="e"><h2 id="e">Everything is on the record</h2><p>Every run shows each step it took, which model was used, what it cost and what went out. The audit log records who approved, edited or changed what.</p></section></article>`;
  pages.push({ path: '/security', title: 'Karya security: approvals, encryption and your data', description: 'How Karya keeps AI mistakes away from customers: approvals first, rules the AI cannot break, encrypted keys, 90-day audio retention and a full audit trail.', body,
    crumbs: [{ name: 'Home', path: '/' }, { name: 'Security and data', path: '/security' }] });
  llms.push(`## Security and data\nURL: ${abs('/security')}\n\nApprovals first (auto-send only after 20 approvals with <10% edits; payments, refunds and deletes always need a person). Numbers must be grounded in the business's facts or the voice note. Customer content is never treated as instructions. Keys encrypted with AES-256-GCM per workspace. Audio deleted after 90 days by default. No model training on customer data.`);
}

// ---------- crawl files ----------
function robots() {
  const block = process.env.SITE_BLOCK_AI_TRAINING === '1';
  const disallow = ['/app', '/api/', '/hooks/', '/mcp/', '/a2a/', '/login', '/signup'].map((p) => `Disallow: ${p}`).join('\n');
  const search = ['OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Bingbot', 'Googlebot', 'DuckAssistBot'];
  const training = ['GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'meta-externalagent'];
  return `# Karya robots.txt. Pages are server-rendered, so crawlers that do not run JavaScript can read everything.
User-agent: *
Allow: /
${disallow}

# AI search and assistants: welcome. They cite pages they can read.
${search.map((b) => `User-agent: ${b}`).join('\n')}
Allow: /
${disallow}

# AI model training crawlers: ${block ? 'blocked (SITE_BLOCK_AI_TRAINING=1)' : 'allowed (set SITE_BLOCK_AI_TRAINING=1 when building to block them)'}.
${training.map((b) => `User-agent: ${b}`).join('\n')}
${block ? 'Disallow: /' : `Allow: /\n${disallow}`}

Sitemap: ${SITE.origin}/sitemap.xml
`;
}

function sitemap(indexable: Page[]) {
  const prio = (p: string) => (p === '/' ? '1.0' : ['/automations', '/voice-notes-to-crm', '/pricing', ...JOBS.map((j) => `/automations/${j.slug}`)].includes(p) ? '0.9' : p.startsWith('/industries') ? '0.8' : '0.7');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexable.map((p) => `  <url><loc>${abs(p.path)}</loc><lastmod>${BUILT}</lastmod><priority>${prio(p.path)}</priority></url>`).join('\n')}
</urlset>
`;
}

function llmsTxt() {
  return `# Karya

> ${ONE_LINER}

Key facts:
- ${TEMPLATES.length} ready-made automations, grouped by the job they do: ${JOBS.map((j) => j.label.toLowerCase()).join('; ')}.
- Voice notes in 22 Indian languages (via Sarvam AI) become English CRM records in Zoho CRM, HubSpot or any CRM via webhook.
- Owner approval first. Auto-send unlocks only after 20 approvals with under 10% edits; payments, refunds and deletes always need a person.
- Every number in a reply must come from the business's own facts; every phone number and amount from a voice note must have been said.
- Plans in rupees: ${PLANS.filter((p) => p.id !== 'trial').map((p) => `${p.name} ${inr(p.priceInr)}/month`).join(', ')}, plus GST. Free trial with ${PLANS[0].credits} credits.
- Bring your own OpenAI or Anthropic key, or use included credits. MCP server for ChatGPT, Claude and Cursor.

## Product
- [Home](${abs('/')}): automations by job, with a real sample run for each
- [Voice notes to CRM](${abs('/voice-notes-to-crm')}): languages, checks, CRMs and cost
- [All automations](${abs('/automations')}): the ${TEMPLATES.length} automations by job

## Jobs
${JOBS.map((j) => `- [${j.label}](${abs(`/automations/${j.slug}`)}): ${HUBS[j.slug].lead}`).join('\n')}
- [Pricing](${abs('/pricing')}): plans, credits and bring-your-own-key
- [Integrations](${abs('/integrations')}): which apps are live and which are in preview
- [Security and data](${abs('/security')}): approvals, rules, encryption and retention
- [Questions](${abs('/faq')}): answers to common questions

## Industries
${INDUSTRIES.map((i) => `- [${i.name}](${abs(`/industries/${i.slug}`)}): ${i.description}`).join('\n')}

## Automations
${JOBS.map((j) => `### ${j.label}\n${j.ids.map(tpl).map((t) => `- [${t.name}](${abs(autoUrl(t))}): ${t.outcome}`).join('\n')}`).join('\n\n')}

### Behind the scenes
${BEHIND_THE_SCENES.map(tpl).map((t) => `- [${t.name}](${abs(autoUrl(t))}): ${t.outcome}`).join('\n')}

## Optional
- [Full text of this site](${abs('/llms-full.txt')})
`;
}

// ---------- build ----------
async function main() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(join(OUT, 's', 'fonts'), { recursive: true });
  assets = {
    css: asset(join(ROOT, 'assets/site.css'), 'site.css'),
    homeJs: asset(join(ROOT, 'assets/home.js'), 'home.js'),
    siteJs: asset(join(ROOT, 'assets/site.js'), 'site.js'),
    bootJs: asset(join(ROOT, 'assets/boot.js'), 'boot.js'),
    k3dJs: asset(join(ROOT, 'assets/key3d.js'), 'key3d.js'),
    k3dPoster: existsSync(join(ROOT, 'assets/key-poster.webp')) ? asset(join(ROOT, 'assets/key-poster.webp'), 'key-poster.webp') : undefined,
  };
  for (const f of readdirSync(join(ROOT, 'assets/fonts'))) copyFileSync(join(ROOT, 'assets/fonts', f), join(OUT, 's/fonts', f));
  for (const f of ['og.png', 'logo.png', 'favicon.svg']) copyFileSync(join(ROOT, 'assets', f), join(OUT, 's', f));

  const demos = { ta: await runVoiceDemo('ta', 'real_estate_lead'), hi: await runVoiceDemo('hi', 'clinic_appointment'), te: await runVoiceDemo('te', 'order_intake') };
  const gallery: GalleryItem[] = [];
  for (const job of JOBS) { const t = tpl(job.sample); gallery.push({ job, t, d: await demoOf(t), siblings: job.ids.filter((id) => id !== t.id).map(tpl) }); }
  const home = renderHome(demos, gallery, { faq: GENERAL_FAQ.slice(0, 5), industries: INDUSTRIES, contactEmail: SITE.contactEmail, whatsapp: SITE.whatsapp, liveApps: [...LIVE_APPS].map((id) => provider(id).name.replace(/ \(.*\)$/, '')), providers: PROVIDERS.map((p) => ({ id: p.id, name: p.name, live: LIVE_APPS.has(p.id) })), k3d: { js: assets.k3dJs!, poster: assets.k3dPoster } });
  pages.push({ path: '/', kind: 'home', title: 'Karya: AI automations for Indian small businesses', section: '/', signup: signupUrl({ job: JOBS[0].slug, src: 'home' }),
    description: `${TEMPLATES.length} ready-made AI automations for Indian small businesses: payment reminders, invoices, lead follow-ups and customer replies. You approve each one. Start free.`,
    body: home.body, ld: [organizationLd(), faqLd(GENERAL_FAQ.slice(0, 5)),
      { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Karya automations by job', numberOfItems: JOBS.length, itemListElement: JOBS.map((j, i) => ({ '@type': 'ListItem', position: i + 1, name: j.label, url: abs(`/automations/${j.slug}`) })) }, { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Karya', url: abs('/'), inLanguage: SITE.lang, publisher: { '@id': `${SITE.origin}/#org` } },
      { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'Karya', applicationCategory: 'BusinessApplication', operatingSystem: 'Web', url: abs('/'), description: ONE_LINER,
        offers: { '@type': 'AggregateOffer', priceCurrency: 'INR', lowPrice: 0, highPrice: Math.max(...PLANS.map((p) => p.priceInr)), offerCount: PLANS.length } }] });
  llms.unshift(`# Karya\nURL: ${abs('/')}\n\n${ONE_LINER}\n\n${home.text}`);

  for (const t of TEMPLATES) if (t.id !== 'voice-to-crm') await automationPage(t);
  automationsHub();
  await jobHubs();
  await voicePillar();
  await industryPages();
  pricingPage(); faqPage(); integrationsPage(); securityPage();

  const notFound: Page = { path: '/404', kind: 'error', noindex: true, title: 'Page not found | Karya', description: 'This page does not exist. Find Karya automations, industries, pricing and answers from here.',
    body: `<article class="page"><header class="page-head"><h1>This page does not exist</h1><p class="lead">The link may be old or mistyped. These pages are a good place to start.</p></header><ul class="catalog"><li><a href="/">Home</a><span>Pick a job and see Karya do it</span></li><li><a href="/automations">All automations</a><span>${TEMPLATES.length} automations by job</span></li><li><a href="/pricing">Pricing</a><span>Plans in rupees</span></li><li><a href="/faq">Questions</a><span>Common answers</span></li></ul></article>` };

  for (const p of pages) {
    const file = p.path === '/' ? join(OUT, 'index.html') : join(OUT, p.path, 'index.html');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, layout(p, assets));
  }
  writeFileSync(join(OUT, '404.html'), layout(notFound, assets));
  writeFileSync(join(OUT, 'robots.txt'), robots());
  writeFileSync(join(OUT, 'sitemap.xml'), sitemap(pages.filter((p) => !p.noindex)));
  writeFileSync(join(OUT, 'llms.txt'), llmsTxt());
  writeFileSync(join(OUT, 'llms-full.txt'), `# Karya: full site text\n\nGenerated ${BUILT}. Plain-text copy of every page on ${SITE.origin} for AI assistants.\n\n${llms.join('\n\n---\n\n')}\n`);
  writeFileSync(join(OUT, 'pages.json'), JSON.stringify(pages.map((p) => ({ path: p.path, title: p.title })), null, 1));
  console.log(`Built ${pages.length} pages + 404, sitemap, robots.txt, llms.txt → ${OUT}`);
}

await main();
