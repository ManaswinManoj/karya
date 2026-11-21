// Homepage: a marketing page that proves itself. The hero shows a finished approval card (complete without
// JavaScript); the demo section plays real engine output on labelled samples once it is in view (home.js).
import { TEMPLATES, CATEGORIES, PLANS, LANGUAGES, type VoiceDemo } from '../../packages/core/src/index.ts';
import { CATEGORY_INTRO } from './content.ts';
import { esc, faqHtml } from './render.ts';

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

const FEATURED = ['follow-up', 'payment-reminders', 'invoice-automation', 'review-manager', 'appointment-scheduler', 'report-generator'];

/** The finished approval card for the hero: complete on first paint, with no JavaScript. */
function heroCard(d: CD) {
  const pick = ['name', 'phone', 'location', 'property_type', 'budget'];
  const fields = pick.map((k) => d.fields.find((f) => f.key === k)).filter(Boolean) as CD['fields'];
  const lines = d.sentences.slice(1, 3);
  return `<figure class="hero-card" aria-labelledby="hc-cap">
    <div class="hc-top"><span class="hc-chip">${esc(SAMPLES.ta.channel)} · ${esc(d.langName)} · ${mmss(d.secs)}</span><span class="sample-tag">Sample</span></div>
    <p class="hc-from">From <b>${esc(SAMPLES.ta.who)}</b> · ${esc(SAMPLES.ta.subject)}</p>
    <ol class="hc-lines">${lines.map((x) => `<li><span class="native" lang="ta">${esc(x.native)}</span><span class="english" lang="en">${esc(x.english)}</span></li>`).join('')}</ol>
    <p class="hc-label">New ${esc(d.object)} for ${esc(SAMPLES.ta.crm)}</p>
    <dl class="hc-fields">${fields.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}<div><dt>Stage</dt><dd class="hc-stage">${esc(d.stage)}</dd></div></dl>
    <div class="hc-actions" aria-hidden="true"><span class="hc-btn go">Approve and save</span><span class="hc-btn">Edit</span></div>
    <figcaption id="hc-cap">What you see in Karya when a voice note arrives. Nothing is saved until you tap Approve.</figcaption>
  </figure>`;
}

export function renderHome(demos: Record<'ta' | 'hi' | 'te', VoiceDemo>, opts: { faq: { q: string; a: string }[]; industries: { slug: string; name: string; who: string }[]; contactEmail: string; whatsapp: string }) {
  const data = Object.fromEntries(Object.entries(demos).map(([k, v]) => [k, clientData(v)])) as Record<string, CD>;
  const paid = PLANS.filter((p) => ['starter', 'growth', 'pro'].includes(p.id));
  const featured = FEATURED.map((id) => TEMPLATES.find((t) => t.id === id)!).filter(Boolean);
  const tabs = (['ta', 'hi', 'te'] as const).map((k, i) => `<button type="button" role="tab" id="tab-${k}" aria-controls="demo-panel" aria-selected="${i === 0}" data-sample="${k}"><b>${esc(data[k].langName)}</b><span>${esc(SAMPLES[k].subject)}</span></button>`).join('');
  const contact = [opts.whatsapp && `<a class="btn" href="https://wa.me/${esc(opts.whatsapp)}" rel="noopener">Chat on WhatsApp</a>`, opts.contactEmail && `<a class="btn" href="mailto:${esc(opts.contactEmail)}">Email us</a>`].filter(Boolean).join(' ');
  const body = `<section class="hero" aria-labelledby="hero-h">
  <div class="hero-copy">
    <p class="eyebrow"><span class="long">For Indian clinics, brokers, wholesalers and sales teams</span><span class="short">For Indian businesses on WhatsApp</span></p>
    <h1 id="hero-h">Turn WhatsApp voice notes into CRM leads, in any Indian language.</h1>
    <p class="hero-sub">A customer speaks in Tamil, Hindi or Telugu. Karya writes it down, translates it and fills your Zoho CRM or HubSpot fields. You check it and tap Approve. Nothing is saved or sent without you.</p>
    <div class="hero-cta"><a class="btn primary big" href="__APP__/signup">Start free, no card needed</a><a class="btn big" href="#demo">See a 30-second example</a></div>
    <p class="hero-meta">${PLANS[0].credits} free credits · Zoho CRM and HubSpot · Plans from ${inr(paid[0].priceInr)} a month + GST</p>
  </div>
  ${heroCard(data.ta)}
</section>

<section class="band how" aria-labelledby="how-h">
  <div class="wrap">
    <h2 id="how-h">How it works</h2>
    <ol class="how-steps">
      <li><b>Connect WhatsApp, email and your CRM</b><span>Sign in to Zoho CRM or HubSpot once. Karya reads your own fields and stages.</span></li>
      <li><b>Karya prepares the record or the reply</b><span>Voice notes are transcribed in the original language, translated, and mapped to your fields. Replies are drafted in your brand voice from your facts.</span></li>
      <li><b>You approve with one tap</b><span>Edit anything first. Karya learns from your edits, and routine work can run on its own only when you decide.</span></li>
    </ol>
  </div>
</section>

<section class="band demo" id="demo" aria-labelledby="demo-h">
  <div class="wrap">
    <div class="demo-head">
      <div><h2 id="demo-h">Watch one voice note become a lead</h2>
      <p class="muted">Real output from Karya's engine on three sample voice notes. The English is next to every line.</p></div>
      <div class="demo-controls" hidden><button type="button" class="ctl" data-play>Play the example</button></div>
    </div>
    <div class="demo-tabs" role="tablist" aria-label="Sample voice notes">${tabs}</div>
    <div class="surface" id="demo-panel" role="tabpanel" aria-labelledby="tab-ta" data-surface data-sample="ta">${surfaceInner('ta', data.ta)}</div>
    <p class="status" aria-live="polite" data-status></p>
  </div>
</section>

<section class="band control" aria-labelledby="control-h">
  <div class="wrap split">
    <div><h2 id="control-h">You stay in control</h2>
    <p class="muted">Karya is built for owners who can't afford a wrong message to a customer.</p>
    <p><a href="/security">How Karya keeps your data and customers safe</a></p></div>
    <ul class="points">
      <li><b>Approval first</b><span>Every reply and record waits for your tap until you choose otherwise.</span></li>
      <li><b>Hard limits</b><span>Payments, refunds and deletions always need a person. Discounts above your limit are blocked.</span></li>
      <li><b>A log of everything</b><span>See what came in, what Karya did and who approved it.</span></li>
      <li><b>Your own AI key, if you want</b><span>Use Karya's credits, or connect your own Anthropic or OpenAI key.</span></li>
    </ul>
  </div>
</section>

<section class="band" aria-labelledby="ind-h">
  <div class="wrap">
    <h2 id="ind-h">Made for how your business gets enquiries</h2>
    <ul class="tiles">${opts.industries.map((i) => `<li><a href="/industries/${i.slug}"><b>${esc(i.name)}</b><span>${esc(i.who)}</span></a></li>`).join('')}</ul>
  </div>
</section>

<section class="band" aria-labelledby="more-h">
  <div class="wrap">
    <h2 id="more-h">More than voice notes</h2>
    <p class="muted">${TEMPLATES.length} automations, each with the same approve-first flow.</p>
    <ul class="tiles small">${featured.map((t) => `<li><a href="/automations/${t.id}"><b>${esc(t.name)}</b><span>${esc(t.outcome)}</span></a></li>`).join('')}</ul>
    <p class="more-link"><a href="/automations">See all ${TEMPLATES.length} automations</a></p>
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
    <p>We are setting up our first businesses personally. You will talk to the people who build Karya, and we will help you connect your CRM and tune your first automations.</p>
    <p class="hero-cta">${contact}</p>
  </div>
</section>` : ''}

<section class="band" aria-labelledby="faq-h">
  <div class="wrap narrow">${faqHtml(opts.faq, 'Questions owners ask', 'faq-h').replace('<section class="faq" aria-labelledby="faq-h">', '<div class="faq">').replace(/<\/section>$/, '</div>')}
  <p class="more-link"><a href="/faq">All questions</a></p></div>
</section>

<section class="band close" id="start" aria-labelledby="start-h">
  <div class="wrap narrow">
    <h2 id="start-h">Run your first voice note today</h2>
    <form class="first-run" action="__APP__/signup" method="get">
      <label for="start-email">Your email</label>
      <div class="first-run-row"><input id="start-email" name="email" type="email" autocomplete="email" inputmode="email" required placeholder="you@yourbusiness.in"><button type="submit">Start free</button></div>
      <p class="muted">${PLANS[0].credits} credits to start, no card. Sample voice notes in Tamil, Hindi and Telugu are ready on your first screen.</p>
    </form>
  </div>
</section>
${(['ta', 'hi', 'te'] as const).map((k) => `<template id="surface-${k}" data-who="${esc(SAMPLES[k].who)}" data-lang="${esc(data[k].langName)}">${surfaceInner(k, data[k])}</template>`).join('')}`;
  const d = data.ta;
  const text = `Turn WhatsApp voice notes into CRM leads, in any Indian language. Sample Tamil voice note from Karthik:\n${d.sentences.map((s, i) => `${i + 1}. ${s.native} / ${s.english}`).join('\n')}\nRecord: ${d.fields.map((f) => `${f.label}: ${f.value}`).join('; ')}; Stage: ${d.stage}.\n\nKarya runs ${TEMPLATES.length} automations. ${CATEGORIES.map((c) => `${c}: ${CATEGORY_INTRO[c]}`).join(' ')}`;
  return { body, text, data };
}
