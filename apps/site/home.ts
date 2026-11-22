// Homepage: a marketing page that proves itself. The hero shows a finished approval card (complete without
// JavaScript); the demo section plays real engine output on labelled samples once it is in view (home.js).
import { TEMPLATES, PLANS, LANGUAGES, type VoiceDemo, type Template, type TemplateDemo, type Job } from '../../packages/core/src/index.ts';
import { esc, faqHtml, abs } from './render.ts';
import { signupUrl, output, approveWill, autoUrl } from './gallery.ts';

const inr = (n: number) => '₹' + n.toLocaleString('en-IN');
const SAMPLES: Record<string, { who: string; channel: string; subject: string; crm: string }> = {
  ta: { who: 'Karthik', channel: 'WhatsApp voice note', subject: 'Property enquiry', crm: 'Zoho CRM' },
  hi: { who: 'Priya Sharma', channel: 'WhatsApp voice note', subject: 'Appointment request', crm: 'Zoho CRM' },
  te: { who: 'Ravi', channel: 'WhatsApp voice note', subject: 'Cement order', crm: 'Zoho CRM' },
};

/** The data the page script needs, small and explicit. */
function clientData(v: VoiceDemo) {
  const fmt = (f: { type: string }, val: unknown) => (f.type === 'money' && typeof val === 'number' ? inr(val)
    : typeof val === 'string' && /^\+91\d{10}$/.test(val) ? `+91 ${val.slice(3, 8)} ${val.slice(8)}` : String(val));
  return {
    lang: v.speech.language, langName: LANGUAGES[v.speech.language] ?? v.speech.language, secs: v.speech.durationSec,
    object: v.record.object, stage: v.record.stage,
    sentences: v.sentences,
    fields: v.map.fields.filter((f) => v.record.fields[f.key] !== '').map((f) => ({ key: f.key, label: f.label, value: fmt(f, v.record.fields[f.key]), from: v.evidence[f.key] ?? -1 })),
    // The rule that actually matched, evaluated the same way applyFieldMap does (first match wins).
    rule: v.map.stages.find((r) => { const x = v.record.fields[r.field]; return r.op === 'filled' ? x !== '' : r.op === 'eq' ? String(x).toLowerCase() === String(r.value).toLowerCase() : r.op === 'gte' ? Number(x) >= Number(r.value) : r.op === 'lte' ? x !== '' && Number(x) <= Number(r.value) : String(x).toLowerCase().includes(String(r.value).toLowerCase()); }),
    defaultStage: v.map.defaultStage,
  };
}
type CD = ReturnType<typeof clientData>;

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function checks(d: CD, key: string) {
  const phone = d.fields.find((f) => f.key === 'phone');
  const money = d.fields.find((f) => /budget|amount/.test(f.key));
  const items = [
    phone && `Phone ${phone.value} was said in sentence ${phone.from + 1}.`,
    money && `Budget ${money.value} was said in sentence ${money.from + 1}.`,
    d.rule ? `Stage rule: ${d.rule.field.replace(/_/g, ' ')} ${d.rule.op === 'filled' ? 'is filled in' : d.rule.op === 'gte' ? `is at least ${inr(Number(d.rule.value))}` : `is "${d.rule.value}"`}, so the stage is ${d.stage}.` : `No stage rule matched, so the stage is ${d.stage}.`,
    'Voice notes are outside content: Karya can only reply to this customer, never message anyone new.',
    `Saving to ${SAMPLES[key].crm} waits for you.`,
  ].filter(Boolean) as string[];
  return items.map((c) => `<li>${esc(c)}</li>`).join('');
}

/** The working surface for one sample. Also used by home.js as the template when the visitor switches samples. */
export function surfaceInner(key: string, d: CD) {
  const s = SAMPLES[key];
  const l2 = d.lang.slice(0, 2);
  return `<div class="surface-head">
      <p class="crumb"><span>${esc(s.channel)}</span> · <span>${esc(d.langName)}</span> · <span>${mmss(d.secs)}</span> · <span class="sample-tag">Sample</span></p>
      <ol class="progress" aria-label="Where this message is">
        <li data-stage="1">Heard</li><li data-stage="2">Understood</li><li data-stage="3">Checked</li><li data-stage="4">Waiting for you</li>
      </ol>
    </div>
    <div class="panes">
      <section class="pane transcript" aria-labelledby="t-h">
        <h2 id="t-h">What ${esc(s.who)} said</h2>
        <ol class="sentences">${d.sentences.map((x, i) => `<li data-i="${i}"><span class="native" lang="${l2}">${esc(x.native)}</span><span class="english" lang="en">${esc(x.english)}</span></li>`).join('')}</ol>
      </section>
      <section class="pane record" aria-labelledby="r-h">
        <h2 id="r-h">New ${esc(d.object)} for ${esc(s.crm)}</h2>
        <dl class="fields">${d.fields.map((f) => `<div class="field" data-key="${esc(f.key)}" data-from="${f.from}"><dt>${esc(f.label)}</dt><dd>${esc(f.value)}${f.from >= 0 ? ` <span class="heard">heard in sentence ${f.from + 1}</span>` : ''}</dd></div>`).join('')}
          <div class="field stage" data-from="-1"><dt>Stage</dt><dd>${esc(d.stage)}</dd></div></dl>
        <ul class="checks" aria-label="Checks before saving">${checks(d, key)}</ul>
        <div class="approve"><button type="button" class="go" data-approve>Approve and save to ${esc(s.crm)}</button><button type="button" class="quiet" data-approve>Edit</button>
          <p class="approve-note" hidden>This is a sample, so nothing was saved. In your workspace this lead goes to your own ${esc(s.crm)}. <a href="__APP__/signup">Start free</a></p></div>
      </section>
      <svg class="threads" aria-hidden="true" focusable="false"></svg>
    </div>`;
}

export interface GalleryItem { job: Job; t: Template; d: TemplateDemo; siblings: Template[] }

/** One icon per job, used on the site and in the app (outline, 1.75 stroke). */
export const JOB_ICON: Record<string, string> = {
  'get-paid': '<path d="M7 5h10M7 9h10M13 19 7 13h3a4 4 0 0 0 0-8"/>',
  leads: '<circle cx="10" cy="8" r="4"/><path d="M3 21a7 7 0 0 1 14 0M19 8v6M16 11h6"/>',
  replies: '<path d="M21 12a8 8 0 0 1-11.8 7L4 20l1.1-4.4A8 8 0 1 1 21 12Z"/><path d="M12 9 9 12l3 3M9 12h6"/>',
  orders: '<path d="m21 8-9-5-9 5 9 5 9-5ZM3 8v8l9 5 9-5V8M12 13v8"/>',
  marketing: '<path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7L12 3Z"/>',
  paperwork: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  staff: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  numbers: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
};
export const icon = (slug: string, size = 20) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${JOB_ICON[slug] ?? ''}</svg>`;
const SHORT: Record<string, string> = { 'get-paid': 'Get paid', leads: 'Leads', replies: 'Replies', orders: 'Orders', marketing: 'Reviews', paperwork: 'Paperwork', staff: 'Staff', numbers: 'Numbers' };
const CHANNEL: Record<string, string> = { whatsapp: 'WhatsApp', gmail: 'Email', email: 'Email', schedule: 'Scheduled check', form: 'Website form', gbp: 'Google review', review: 'Google review', webhook: 'From your app', file: 'Document', document: 'Document', drive: 'Document', crm: 'Your CRM', shopify: 'Online order', calendar: 'Calendar', meta: 'Social', web: 'Website' };
const channelOf = (t: Template) => { const src = String((t.graph.nodes[0] as any).source ?? ''); const k = Object.keys(CHANNEL).find((c) => src.startsWith(c)); return k ? CHANNEL[k] : 'Incoming'; };

/** The hero's "approval desk": one real sample run per job, waiting for a tap. Every panel is in the HTML. */
function desk(gallery: GalleryItem[]) {
  const chips = gallery.map((g, i) => `<button type="button" role="tab" id="dt-${g.job.slug}" aria-controls="dp-${g.job.slug}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-job="${g.job.slug}">${icon(g.job.slug, 16)}<span>${esc(SHORT[g.job.slug] ?? g.job.label)}</span></button>`).join('');
  const panels = gallery.map((g, i) => `<div class="desk-panel" role="tabpanel" id="dp-${g.job.slug}" aria-labelledby="dt-${g.job.slug}" data-job="${g.job.slug}"${i === 0 ? '' : ' hidden'}>
      <p class="desk-src">${esc(channelOf(g.t))} · <b>${esc(g.t.name)}</b></p>
      <div class="desk-in"><p class="label">Came in</p><p>${esc(g.d.input)}</p></div>
      <div class="desk-draft"><p class="label"><span class="wait-dot" aria-hidden="true"></span>Waiting for your approval</p><div class="desk-body">${output(g.d)}</div></div>
      <p class="desk-will">${esc(approveWill(g.t, g.d))}</p>
      <div class="desk-actions"><button type="button" class="btn primary" data-approve>Approve</button><button type="button" class="btn" data-edit>Edit</button><button type="button" class="btn quiet" data-skip>Skip</button></div>
      <p class="desk-done" hidden><span aria-hidden="true">✓</span> Approved. In Karya this would now go out. This is a sample, so nothing was sent.</p>
      <p class="desk-cap">Sample run · real Karya output on sample data · <a href="${autoUrl(g.t)}">${esc(g.t.name)}</a></p>
    </div>`).join('');
  return `<div class="desk" aria-label="Sample approvals, one for each job">
    <div class="desk-top"><div class="desk-chips" role="tablist" aria-label="Jobs">${chips}</div><button type="button" class="desk-pause" data-pause aria-label="Pause demo" hidden><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></button></div>
    <div class="desk-bar" aria-hidden="true"><span></span></div>
    ${panels}
    <p class="sr-only" aria-live="polite" data-desk-status></p>
  </div>`;
}

export function renderHome(demos: Record<'ta' | 'hi' | 'te', VoiceDemo>, gallery: GalleryItem[], opts: { faq: { q: string; a: string }[]; industries: { slug: string; name: string; who: string }[]; contactEmail: string; whatsapp: string; liveApps: string[]; providers: { id: string; name: string; live: boolean }[]; k3d?: { js: string; poster?: string } }) {
  const data = Object.fromEntries(Object.entries(demos).map(([k, v]) => [k, clientData(v)])) as Record<string, CD>;
  const paid = PLANS.filter((p) => ['starter', 'growth', 'pro'].includes(p.id));
  const trial = PLANS[0];
  const first = gallery[0];
  const tabs = (['ta', 'hi', 'te'] as const).map((k, i) => `<button type="button" role="tab" id="tab-${k}" aria-controls="demo-panel" aria-selected="${i === 0}" data-sample="${k}"><b>${esc(data[k].langName)}</b><span>${esc(SAMPLES[k].subject)}</span></button>`).join('');
  const contact = [opts.whatsapp && `<a class="btn" href="https://wa.me/${esc(opts.whatsapp)}" rel="noopener">Chat on WhatsApp</a>`, opts.contactEmail && `<a class="btn" href="mailto:${esc(opts.contactEmail)}">Email us</a>`].filter(Boolean).join(' ');
  const jobTabs = gallery.map((g, i) => `<a role="tab" id="tab-job-${g.job.slug}" href="#job-${g.job.slug}" aria-controls="job-${g.job.slug}" aria-selected="${i === 0}" data-job="${g.job.slug}">${icon(g.job.slug)}<b>${esc(g.job.label)}</b><span class="count">${g.job.ids.length}</span></a>`).join('');
  const panels = gallery.map((g, i) => `<section role="tabpanel" id="job-${g.job.slug}" aria-labelledby="tab-job-${g.job.slug}" tabindex="0" class="job-panel${i === 0 ? ' on' : ''}" data-job="${g.job.slug}">
      <h3 class="panel-job">${icon(g.job.slug)}<a href="/automations/${g.job.slug}">${esc(g.job.label)}</a> <span class="muted">${g.job.ids.length} automation${g.job.ids.length === 1 ? '' : 's'}</span></h3>
      <ul class="shelf-rows">${[g.t, ...g.siblings].map((t) => `<li><a href="${autoUrl(t)}"><b>${esc(t.name)}</b><span>${esc(t.outcome)}</span></a></li>`).join('')}</ul>
      <p class="more-link"><a href="/automations/${g.job.slug}">See ${esc(g.job.label.toLowerCase())} in action</a></p>
    </section>`).join('');
  const provs = [...opts.providers].sort((a, b) => Number(b.live) - Number(a.live));
  const planCard = (p: typeof PLANS[number], i: number) => `<li class="plan${i === 1 ? ' pick' : ''}">
      <h3>${esc(p.name)}</h3><p class="for">${p.id === 'trial' ? 'Try Karya on your own work' : p.id === 'starter' ? 'One owner, a few jobs' : p.id === 'growth' ? 'A small team, more jobs' : 'Every automation, larger teams'}</p>
      <p class="price">${p.priceInr === 0 ? '₹0' : inr(p.priceInr)}<small>${p.priceInr === 0 ? ' to start' : ' / month + GST'}</small></p>
      <p class="mono credits">${p.credits.toLocaleString('en-IN')} credits${p.priceInr === 0 ? ' · no card' : ' a month'}</p>
      <a class="btn${i === 0 ? ' primary' : ''} block" href="${p.priceInr === 0 ? signupUrl({ job: first.job.slug, src: 'pricing-home' }) : '/pricing'}">${p.priceInr === 0 ? 'Start free' : `See ${esc(p.name)}`}</a>
      <ul class="ticks"><li>${p.automations >= 999 ? 'All 52 automations' : `${p.automations} automations on`}</li><li>${p.users} ${p.users === 1 ? 'user' : 'users'}</li><li>${p.connections >= 999 ? 'Unlimited' : p.connections} connected apps</li>${p.features.includes('voice') || p.features.includes('transcription') ? '<li>Voice notes in Indian languages</li>' : ''}</ul>
    </li>`;
  const liveNames = opts.providers.filter((p) => p.live && ['zoho_crm', 'hubspot', 'slack'].includes(p.id)).map((p) => p.name.replace(/ \(.*\)$/, '')).join(', ').replace(/, ([^,]*)$/, ' and $1');
  const LAYERS = [
    ['Your approval', 'The glass cap. Nothing is sent, filed or charged until you tap.'],
    ['Your brand voice', 'Brand Brain keeps your tone, prices and rules in every draft.'],
    ['The AI draft', 'Reminders, replies and records, written from your own facts.'],
    [`${TEMPLATES.length} automations, 8 jobs`, 'From getting paid to knowing your numbers.'],
    ['Your apps', `${liveNames} connect in one click. More are in Preview.`],
  ];
  const k = opts.k3d;
  const body = `${k ? `<canvas id="k3d" class="k3d" aria-hidden="true" data-src="/s/${k.js}"></canvas><div class="k3d-labels" data-k3d-labels aria-hidden="true" data-layers="${esc(JSON.stringify(LAYERS))}"></div>` : ''}
<section class="hero hero3" aria-labelledby="hero-h">
  <div class="hero-top">
    <a class="pill" href="#demo"><span class="pill-new">New</span> WhatsApp voice notes in 22 Indian languages, straight into your CRM</a>
    <h1 id="hero-h">Karya does the daily work of your business. You just <em>approve</em>.</h1>
    <p class="hero-sub"><span class="long">${TEMPLATES.length} ready-made AI automations for Indian small businesses: payment reminders, invoices, follow-ups, replies and more. Each one drafts the work and waits for your tap.</span><span class="short">${TEMPLATES.length} ready-made automations for Indian small businesses. Karya drafts, you tap Approve.</span></p>
    <div class="hero-cta" data-guest><a class="btn primary big" data-intent-cta href="${signupUrl({ job: first.job.slug, src: 'home' })}">Start free: ${trial.credits} credits</a><a class="btn big" href="#jobs">See all ${TEMPLATES.length} automations</a></div>
    <div class="hero-cta" data-member hidden><a class="btn primary big" href="__APP__/app">Open Karya</a><a class="btn big" href="__APP__/app/automations?tab=store">Browse the Store</a></div>
    <p class="hero-meta">No card needed · Plans from ${inr(paid[0].priceInr)}/month + GST · Bring your own AI key</p>
  </div>
  <div class="stage">
    <div class="k3d-anchor" data-k3d-anchor aria-hidden="true"></div>
    ${k?.poster ? `<img class="k3d-poster" src="/s/${k.poster}" alt="" width="1100" height="620" decoding="async" fetchpriority="high">` : ''}
    <div class="gcard gin"><p class="label">Came in · ${esc(channelOf(first.t))}</p><p class="gtext">${esc(first.d.input)}</p></div>
    <div class="gcard gdraft" data-hold-card><p class="label wait"><span class="wait-dot" aria-hidden="true"></span>Karya's draft · waiting for you</p><div class="gbody">${output(first.d)}</div>
      <p class="gsent" hidden><span aria-hidden="true">✓</span> Approved. In Karya this ${esc(first.t.name.toLowerCase().replace(/s$/, ''))} would now go out. This is a sample, so nothing was sent.</p></div>
    <div class="hold-wrap">
      <button type="button" class="hold" data-hold aria-describedby="hold-hint"><svg viewBox="0 0 60 60" width="60" height="60" aria-hidden="true"><circle cx="30" cy="30" r="26" class="track"/><circle cx="30" cy="30" r="26" class="prog"/><path d="M20 31l7 7 13-15" class="tk"/></svg><span class="hold-label">Hold to approve</span></button>
      <p id="hold-hint" class="hold-hint">Press and hold, or hold the key itself. A sample: nothing is sent.</p>
      <button type="button" class="sound" data-sound aria-pressed="true">Sound on</button>
      <p class="sr-only" aria-live="polite" data-hold-status></p>
    </div>
  </div>
</section>

<section class="story" data-k3d-story aria-labelledby="how-h">
  <div class="beat" data-beat="close"><div class="beat-text">
    <p class="eyebrow">How it works</p>
    <h2 id="how-h">Karya drafts. You approve. It's done.</h2>
    <ol class="how-steps">
      <li><b>Connect your apps</b><span>${liveNames} connect in one click. WhatsApp, Gmail, Tally and more are in Preview: test them with sample data now.</span></li>
      <li><b>Karya drafts the work</b><span>Reminders, replies, records and reports, in your brand voice and from your own facts. It never makes up prices or dates.</span></li>
      <li><b>You tap Approve</b><span>Or edit first, or skip. Karya learns from your edits, and routine work runs on its own only when you decide.</span></li>
    </ol>
  </div></div>
  <div class="beat beat-apart" data-beat="apart"><div class="beat-text">
    <h2 id="apart-h">What is inside one tap</h2>
    <p>Five layers, from the apps you already use up to your approval.</p>
    <ol class="layers">${LAYERS.map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ol>
    <button type="button" class="btn quiet bp-btn" data-blueprint aria-pressed="false">See the blueprint</button>
  </div></div>
  <div class="beat beat-right" data-beat="around"><div class="beat-text">
    <h2 id="around-h">Works inside the tools you already use</h2>
    <p>${liveNames} are live today. WhatsApp, Gmail, Tally, Razorpay and more are in Preview, so you can try every automation with sample data before you connect anything.</p>
    <p><a href="/integrations">See every app and its status</a></p>
  </div></div>
  <div class="beat" data-beat="together"><div class="beat-text">
    <h2 id="together-h">Back together, and back to your day</h2>
    <p>After 20 approvals with few edits, you can let routine drafts send on their own. Anything that moves money or deletes something always waits for a person.</p>
    <p class="strip">Nothing is sent, filed or charged without your approval.</p>
    <div class="hero-cta" data-guest><a class="btn primary big" data-intent-cta href="${signupUrl({ job: first.job.slug, src: 'home-story' })}">Start free: ${trial.credits} credits</a></div>
  </div></div>
</section>

<section class="band try" id="try" aria-labelledby="try-h">
  <div class="wrap try-grid">
    <div class="try-copy"><p class="eyebrow">Try it</p><h2 id="try-h">Approve a real sample for any job</h2><p class="sub">Each card is real Karya output on sample data. Approve, edit or skip it: nothing is sent.</p></div>
    ${desk(gallery)}
  </div>
</section>

<section class="band shelf" id="jobs" aria-labelledby="g-h">
  <div class="wrap">
    <h2 id="g-h">${TEMPLATES.length} automations, in ${gallery.length} jobs you already do</h2>
    <p class="muted sub">Pick a job to see its automations. Each one has a page with a real sample run.</p>
    <div class="gallery-grid">
      <div class="job-tabs" role="tablist" aria-label="Jobs" aria-orientation="vertical">${jobTabs}</div>
      <div class="job-panels">${panels}</div>
    </div>
  </div>
</section>

<section class="band night demo" id="demo" aria-labelledby="demo-h">
  <div class="wrap">
    <div class="demo-head">
      <div><p class="eyebrow">Voice Note to CRM</p><h2 id="demo-h">Send a voice note in Tamil. Get an English CRM record.</h2>
      <p class="sub">A WhatsApp voice note in Tamil, Hindi, Telugu or 19 more Indian languages becomes a checked record in Zoho CRM or HubSpot, waiting for your approval. <a href="/voice-notes-to-crm">How voice notes to CRM works</a></p></div>
      <div class="demo-controls" hidden><button type="button" class="ctl" data-play>Play the example</button></div>
    </div>
    <div class="demo-tabs" role="tablist" aria-label="Sample voice notes">${tabs}</div>
    <div class="surface" id="demo-panel" role="tabpanel" aria-labelledby="tab-ta" data-surface data-sample="ta">${surfaceInner('ta', data.ta)}</div>
    <p class="status" aria-live="polite" data-status></p>
  </div>
</section>

<section class="band" aria-labelledby="ind-h">
  <div class="wrap">
    <h2 id="ind-h">Made for your kind of business</h2>
    <p class="muted sub">Clinics, brokers, wholesalers, sales and support teams each start with the automations that fit them.</p>
    <ul class="tiles">${opts.industries.map((i) => `<li><a href="/industries/${i.slug}"><b>${esc(i.name)}</b><span>${esc(i.who)}</span><span class="go-arrow" aria-hidden="true">→</span></a></li>`).join('')}</ul>
  </div>
</section>

<section class="band alt" aria-labelledby="int-h">
  <div class="wrap">
    <h2 id="int-h">Works with the tools you already use</h2>
    <p class="muted sub">Live: works today. Preview: set it up and test with sample data now; it goes live when the connection ships.</p>
    <ul class="int-grid">${provs.map((p) => `<li><a href="/integrations#${p.id}">${esc(p.name.replace(/ \(.*\)$/, ''))}</a><span class="tag ${p.live ? 'live' : 'pre'}">${p.live ? 'Live' : 'Preview'}</span></li>`).join('')}</ul>
  </div>
</section>

<section class="band" aria-labelledby="control-h">
  <div class="wrap">
    <h2 id="control-h">You stay in charge</h2>
    <ul class="trust">
      <li><b>Approval before anything goes out</b><span>Every reminder, reply and record waits for your tap until you choose otherwise. Payments, refunds and deletions always need a person.</span></li>
      <li><b>Facts, not guesses</b><span>Drafts use your own prices, timings and policies. Every number in a reply must appear in your facts.</span></li>
      <li><b>Bring your own AI key</b><span>Use Karya's credits, or connect your own Anthropic or OpenAI key and pay them directly.</span></li>
      <li><b>A log of everything</b><span>See what came in, what Karya did and who approved it. <a href="/security">Security and data</a></span></li>
    </ul>
    <p class="prelaunch"><span class="tag pre">Pre-launch</span> Karya is new. We're setting up our first businesses personally${contact ? `: ${contact}` : '.'}</p>
  </div>
</section>

<section class="band alt" aria-labelledby="price-h">
  <div class="wrap">
    <h2 id="price-h">Start free. Pay when it's working.</h2>
    <ul class="plans-row">${[trial, ...paid].map(planCard).join('')}</ul>
    <p class="more-link"><a href="/pricing">Compare every plan and credit cost</a></p>
  </div>
</section>

<section class="band" aria-labelledby="faq-h">
  <div class="wrap narrow">${faqHtml(opts.faq, 'Questions owners ask', 'faq-h').replace('<section class="faq" aria-labelledby="faq-h">', '<div class="faq">').replace(/<\/section>$/, '</div>')}
  <p class="more-link"><a href="/faq">All questions</a></p></div>
</section>

<section class="band close" id="start" aria-labelledby="start-h">
  <div class="wrap narrow">
    <h2 id="start-h">Clear today's pending work in five minutes</h2>
    <form class="first-run" action="__APP__/signup" method="get">
      <label for="start-email">Your email</label>
      <div class="first-run-row"><input id="start-email" name="email" type="email" autocomplete="email" inputmode="email" required placeholder="you@yourbusiness.in"><input type="hidden" name="job" value="${first.job.slug}" data-intent-job><input type="hidden" name="src" value="home"><button type="submit">Start free</button></div>
      <p class="muted">${trial.credits} credits to start, no card. A sample of the job you pick is ready on your first screen.</p>
    </form>
  </div>
</section>
${(['ta', 'hi', 'te'] as const).map((k) => `<template id="surface-${k}" data-who="${esc(SAMPLES[k].who)}" data-lang="${esc(data[k].langName)}">${surfaceInner(k, data[k])}</template>`).join('')}`;
  const text = `Karya does the daily work of your business. You just approve. ${TEMPLATES.length} ready-made AI automations for Indian small businesses.\n\nJobs:\n${gallery.map((g) => `- ${g.job.label} (${abs(`/automations/${g.job.slug}`)}): ${g.job.ids.length} automations. Sample, ${g.t.name}: came in "${g.d.input}"`).join('\n')}\n\nVoice notes: a Tamil voice note from Karthik becomes a Zoho CRM lead: ${data.ta.fields.map((f) => `${f.label}: ${f.value}`).join('; ')}; Stage: ${data.ta.stage}.`;
  return { body, text, data };
}
