// Homepage: a marketing page that proves itself. The hero shows a finished approval card (complete without
// JavaScript); the demo section plays real engine output on labelled samples once it is in view (home.js).
import { TEMPLATES, PLANS, LANGUAGES, type VoiceDemo, type Template, type TemplateDemo, type Job } from '../../packages/core/src/index.ts';
import { esc, faqHtml, abs } from './render.ts';
import { sampleCard, signupUrl } from './gallery.ts';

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

export function renderHome(demos: Record<'ta' | 'hi' | 'te', VoiceDemo>, gallery: GalleryItem[], opts: { faq: { q: string; a: string }[]; industries: { slug: string; name: string; who: string }[]; contactEmail: string; whatsapp: string; liveApps: string[] }) {
  const data = Object.fromEntries(Object.entries(demos).map(([k, v]) => [k, clientData(v)])) as Record<string, CD>;
  const paid = PLANS.filter((p) => ['starter', 'growth', 'pro'].includes(p.id));
  const first = gallery[0];
  const tabs = (['ta', 'hi', 'te'] as const).map((k, i) => `<button type="button" role="tab" id="tab-${k}" aria-controls="demo-panel" aria-selected="${i === 0}" data-sample="${k}"><b>${esc(data[k].langName)}</b><span>${esc(SAMPLES[k].subject)}</span></button>`).join('');
  const contact = [opts.whatsapp && `<a class="btn" href="https://wa.me/${esc(opts.whatsapp)}" rel="noopener">Chat on WhatsApp</a>`, opts.contactEmail && `<a class="btn" href="mailto:${esc(opts.contactEmail)}">Email us</a>`].filter(Boolean).join(' ');
  const jobTabs = gallery.map((g, i) => `<a role="tab" id="tab-job-${g.job.slug}" href="#job-${g.job.slug}" aria-controls="job-${g.job.slug}" aria-selected="${i === 0}" data-job="${g.job.slug}"><b>${esc(g.job.label)}</b><span>${esc(g.job.sub)}</span></a>`).join('');
  const panels = gallery.map((g, i) => `<section role="tabpanel" id="job-${g.job.slug}" aria-labelledby="tab-job-${g.job.slug}" tabindex="0" class="job-panel${i === 0 ? ' on' : ''}" data-job="${g.job.slug}">
      <h3 class="panel-job"><a href="/automations/${g.job.slug}">${esc(g.job.label)}</a> <span class="muted">${g.job.ids.length} automation${g.job.ids.length === 1 ? '' : 's'}</span></h3>
      ${sampleCard(g.t, g.d, { job: g.job, src: 'home', siblings: g.siblings, headingLevel: 4 })}
    </section>`).join('');
  const body = `<section class="hero hero-stacked" aria-labelledby="hero-h">
  <div class="hero-copy">
    <h1 id="hero-h">Karya does the daily work of your business. You just approve.</h1>
    <p class="hero-sub"><span class="long">${TEMPLATES.length} ready-made AI automations for Indian small businesses: payment reminders, invoices, lead follow-ups, customer replies, reviews and more. Each one drafts the work and waits for your one tap. Nothing is sent without you.</span><span class="short">${TEMPLATES.length} ready-made automations for Indian small businesses. Nothing is sent without your tap.</span></p>
    <div class="hero-cta" data-guest><a class="btn primary big" data-intent-cta href="${signupUrl({ job: first.job.slug, src: 'home' })}">Start free, no card needed</a><a class="btn big" href="/automations">See all ${TEMPLATES.length} automations</a></div>
    <div class="hero-cta" data-member hidden><a class="btn primary big" href="__APP__/app">Open Karya</a><a class="btn big" href="__APP__/app/automations?tab=store">Browse the Store</a></div>
    <p class="hero-meta">${PLANS[0].credits} free credits · Plans from ${inr(paid[0].priceInr)} a month + GST · Use your own AI key if you like</p>
  </div>
</section>

<section class="gallery" aria-labelledby="g-h">
  <div class="wrap">
    <h2 id="g-h">Pick a job. See Karya do it.</h2>
    <p class="muted g-sub">Each sample is real output from Karya on labelled sample data. Nothing here is a mock-up.</p>
    <div class="gallery-grid">
      <div class="job-tabs" role="tablist" aria-label="Jobs Karya does" aria-orientation="vertical">${jobTabs}</div>
      <div class="job-panels">${panels}</div>
    </div>
  </div>
</section>

<section class="band how" aria-labelledby="how-h">
  <div class="wrap">
    <h2 id="how-h">How it works</h2>
    <ol class="how-steps">
      <li><b>Pick the jobs and connect your apps</b><span>Switch on the automations you need. Connect Zoho CRM, HubSpot or Slack in one click, or start with sample data.</span></li>
      <li><b>Karya drafts the work</b><span>Reminders, replies, records and reports, written in your brand voice from your own facts. It never makes up prices or dates.</span></li>
      <li><b>You approve with one tap</b><span>Edit anything first. Karya learns from your edits, and routine work can run on its own only when you decide.</span></li>
    </ol>
  </div>
</section>

<section class="band demo" id="demo" aria-labelledby="demo-h">
  <div class="wrap">
    <div class="demo-head">
      <div><h2 id="demo-h">Customers send voice notes? Karya turns them into CRM leads.</h2>
      <p class="muted">A WhatsApp voice note in Tamil, Hindi, Telugu or 19 more Indian languages becomes an English record in Zoho CRM or HubSpot. Real output from Karya's engine on three samples. <a href="/voice-notes-to-crm">How voice notes to CRM works</a></p></div>
      <div class="demo-controls" hidden><button type="button" class="ctl" data-play>Play the example</button></div>
    </div>
    <div class="demo-tabs" role="tablist" aria-label="Sample voice notes">${tabs}</div>
    <div class="surface" id="demo-panel" role="tabpanel" aria-labelledby="tab-ta" data-surface data-sample="ta">${surfaceInner('ta', data.ta)}</div>
    <p class="status" aria-live="polite" data-status></p>
  </div>
</section>

<section class="band" aria-labelledby="ind-h">
  <div class="wrap">
    <h2 id="ind-h">Ready-made for your kind of business</h2>
    <ul class="tiles">${opts.industries.map((i) => `<li><a href="/industries/${i.slug}"><b>${esc(i.name)}</b><span>${esc(i.who)}</span></a></li>`).join('')}</ul>
  </div>
</section>

<section class="band control" aria-labelledby="control-h">
  <div class="wrap split">
    <div><h2 id="control-h">You stay in control</h2>
    <p class="muted">Karya is built for owners who can't afford a wrong message to a customer.</p>
    <p><a href="/security">How Karya keeps your data and customers safe</a></p></div>
    <ul class="points">
      <li><b>Approval first</b><span>Every reminder, reply and record waits for your tap until you choose otherwise.</span></li>
      <li><b>Hard limits</b><span>Payments, refunds and deletions always need a person. Discounts above your limit are blocked.</span></li>
      <li><b>A log of everything</b><span>See what came in, what Karya did and who approved it.</span></li>
      <li><b>Your own AI key, if you want</b><span>Use Karya's credits, or connect your own Anthropic or OpenAI key.</span></li>
    </ul>
  </div>
</section>

<section class="band" aria-labelledby="int-h">
  <div class="wrap">
    <h2 id="int-h">Works with the apps you use</h2>
    <p class="muted">Live today: ${esc(opts.liveApps.join(', '))}. WhatsApp Business, Gmail, Tally, Zoho Books, Razorpay and more are in Preview: set them up and test with sample data now. <a href="/integrations">See every integration</a></p>
  </div>
</section>

<section class="band" aria-labelledby="price-h">
  <div class="wrap">
    <h2 id="price-h">Simple pricing in rupees</h2>
    <p class="muted">Start with ${PLANS[0].credits} free credits. No card. Upgrade when it is saving you time.</p>
    <ul class="price-row">${paid.map((p) => `<li><b>${esc(p.name)}</b><span class="amt">${inr(p.priceInr)}<small> / month + GST</small></span><span>${p.credits.toLocaleString('en-IN')} credits a month</span></li>`).join('')}</ul>
    <p class="more-link"><a href="/pricing">Compare plans and credit costs</a></p>
  </div>
</section>
${contact ? `<section class="band new" aria-labelledby="new-h">
  <div class="wrap narrow">
    <h2 id="new-h">Karya is new</h2>
    <p>We are setting up our first businesses personally. You will talk to the people who build Karya, and we will help you connect your apps and tune your first automations.</p>
    <p class="hero-cta">${contact}</p>
  </div>
</section>` : ''}
<section class="band" aria-labelledby="faq-h">
  <div class="wrap narrow">${faqHtml(opts.faq, 'Questions owners ask', 'faq-h').replace('<section class="faq" aria-labelledby="faq-h">', '<div class="faq">').replace(/<\/section>$/, '</div>')}
  <p class="more-link"><a href="/faq">All questions</a></p></div>
</section>

<section class="band close" id="start" aria-labelledby="start-h">
  <div class="wrap narrow">
    <h2 id="start-h">Take the first job off your plate today</h2>
    <form class="first-run" action="__APP__/signup" method="get">
      <label for="start-email">Your email</label>
      <div class="first-run-row"><input id="start-email" name="email" type="email" autocomplete="email" inputmode="email" required placeholder="you@yourbusiness.in"><input type="hidden" name="job" value="${first.job.slug}" data-intent-job><input type="hidden" name="src" value="home"><button type="submit">Start free</button></div>
      <p class="muted">${PLANS[0].credits} credits to start, no card. A sample of the job you pick is ready on your first screen.</p>
    </form>
  </div>
</section>
${(['ta', 'hi', 'te'] as const).map((k) => `<template id="surface-${k}" data-who="${esc(SAMPLES[k].who)}" data-lang="${esc(data[k].langName)}">${surfaceInner(k, data[k])}</template>`).join('')}`;
  const text = `Karya does the daily work of your business. You just approve. ${TEMPLATES.length} ready-made AI automations for Indian small businesses.\n\nJobs:\n${gallery.map((g) => `- ${g.job.label} (${abs(`/automations/${g.job.slug}`)}): ${g.job.ids.length} automations. Sample, ${g.t.name}: came in "${g.d.input}"`).join('\n')}\n\nVoice notes: a Tamil voice note from Karthik becomes a Zoho CRM lead: ${data.ta.fields.map((f) => `${f.label}: ${f.value}`).join('; ')}; Stage: ${data.ta.stage}.`;
  return { body, text, data };
}
