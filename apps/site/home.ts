// Homepage: a live surface (scroll-craft grammar 2.3). The product's own inbox and approval card, computed from
// real engine output on labelled samples. Server-rendered in its finished state; home.js adds the scroll story.
import { TEMPLATES, CATEGORIES, PLANS, LANGUAGES, type VoiceDemo } from '../../packages/core/src/index.ts';
import { CATEGORY_SLUG, CATEGORY_INTRO } from './content.ts';
import { esc } from './render.ts';

const inr = (n: number) => '₹' + n.toLocaleString('en-IN');
const SAMPLES: Record<string, { who: string; channel: string; subject: string; crm: string }> = {
  ta: { who: 'Karthik', channel: 'WhatsApp voice note', subject: 'Property enquiry', crm: 'Zoho CRM' },
  hi: { who: 'Priya Sharma', channel: 'WhatsApp voice note', subject: 'Appointment request', crm: 'Zoho CRM' },
  te: { who: 'Ravi', channel: 'WhatsApp voice note', subject: 'Cement order', crm: 'Zoho CRM' },
};

/** The data the page script needs, small and explicit. */
function clientData(v: VoiceDemo) {
  const fmt = (f: { type: string }, val: unknown) => (f.type === 'money' && typeof val === 'number' ? inr(val) : String(val));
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
          <p class="approve-note" hidden>This is a sample, so nothing was saved. In your workspace this lead goes to your own ${esc(s.crm)}. <a href="#start">Start free</a></p></div>
      </section>
      <svg class="threads" aria-hidden="true" focusable="false"></svg>
    </div>`;
}

export function renderHome(demos: Record<'ta' | 'hi' | 'te', VoiceDemo>) {
  const data = Object.fromEntries(Object.entries(demos).map(([k, v]) => [k, clientData(v)])) as Record<string, CD>;
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, TEMPLATES.filter((t) => t.category === c).length]));
  const paid = PLANS.filter((p) => p.id !== 'trial');
  const inbox = (['ta', 'hi', 'te'] as const).map((k, i) => {
    const s = SAMPLES[k], d = data[k];
    return `<li><button type="button" class="msg" data-sample="${k}" aria-pressed="${i === 0}"><b>${esc(s.who)}</b><span>${esc(s.subject)}</span><small>${esc(d.langName)} voice note · ${mmss(d.secs)}</small></button></li>`;
  }).join('');
  const body = `<section class="live" data-sc-act="pin" data-sc-span="3.6" aria-label="Live demo of Karya on sample messages">
  <div class="live-stage" data-sc-stage>
    <div class="app">
      <aside class="inbox" aria-labelledby="inbox-h">
        <h2 id="inbox-h">Inbox</h2>
        <p class="inbox-note">Sample messages. Pick one.</p>
        <ul>${inbox}</ul>
        <p class="inbox-more">Karya also reads email, website chats, reviews and call recordings.</p>
      </aside>
      <div class="work">
        <header class="work-head">
          <h1>Customer voice notes in, CRM records out. You approve each one.</h1>
          <p class="status" aria-live="polite" data-status>A ${esc(data.ta.langName)} voice note from ${esc(SAMPLES.ta.who)} is waiting.</p>
        </header>
        <div class="surface" data-surface data-sample="ta">${surfaceInner('ta', data.ta)}</div>
      </div>
    </div>
  </div>
</section>

<section class="help" aria-labelledby="help-h">
  <div class="help-inner">
    <h2 id="help-h">What Karya does</h2>
    <p class="answer">Karya is an AI back office for Indian businesses. It reads customer emails, WhatsApp messages and voice notes in Tamil, Hindi, Telugu and 19 more Indian languages, then drafts the reply or fills your CRM. Nothing is sent or saved until you approve it.</p>
    <dl class="facts">
      <div><dt>Automations</dt><dd><a href="/automations">${TEMPLATES.length} ready to switch on</a>, from email replies to payment reminders</dd></div>
      <div><dt>Languages</dt><dd><a href="/voice-notes-to-crm">22 Indian languages</a> for voice notes, with Tamil, Hindi and Telugu samples on this page</dd></div>
      <div><dt>CRMs</dt><dd><a href="/integrations#zoho_crm">Zoho CRM</a> and <a href="/integrations#hubspot">HubSpot</a> with one sign-in; any other through a webhook</dd></div>
      <div><dt>Control</dt><dd>Ask-first by default; <a href="/security">payments and deletions always wait for you</a></dd></div>
      <div><dt>Price</dt><dd><a href="/pricing">Free to start</a>, then from ${inr(paid[0].priceInr)} a month plus GST</dd></div>
    </dl>
  </div>
</section>

<section class="runs" aria-labelledby="runs-h">
  <h2 id="runs-h">What else it runs</h2>
  <ul class="areas">${CATEGORIES.map((c) => `<li><a href="/automations#${CATEGORY_SLUG[c]}"><b>${esc(c)}</b><span>${esc(CATEGORY_INTRO[c])}</span><em>${counts[c]} automations</em></a></li>`).join('')}</ul>
</section>

<section class="start" id="start" aria-labelledby="start-h">
  <h2 id="start-h">Run your first voice note</h2>
  <form class="first-run" action="/signup" method="get">
    <label for="start-email">Work email</label>
    <div class="first-run-row"><input id="start-email" name="email" type="email" autocomplete="email" inputmode="email" required placeholder="you@yourbusiness.in"><button type="submit">Start free</button></div>
    <p class="muted">${PLANS[0].credits} credits to start, no card. Sample voice notes in Tamil, Hindi and Telugu are ready on your first screen.</p>
  </form>
</section>
${(['hi', 'te'] as const).map((k) => `<template id="surface-${k}" data-who="${esc(SAMPLES[k].who)}" data-lang="${esc(data[k].langName)}">${surfaceInner(k, data[k])}</template>`).join('')}
<template id="surface-ta" data-who="${esc(SAMPLES.ta.who)}" data-lang="${esc(data.ta.langName)}">${surfaceInner('ta', data.ta)}</template>`;
  const d = data.ta;
  const text = `Live demo, sample Tamil voice note from Karthik:\n${d.sentences.map((s, i) => `${i + 1}. ${s.native} / ${s.english}`).join('\n')}\nRecord: ${d.fields.map((f) => `${f.label}: ${f.value}`).join('; ')}; Stage: ${d.stage}.\n\nKarya runs ${TEMPLATES.length} automations. ${CATEGORIES.map((c) => `${c}: ${CATEGORY_INTRO[c]}`).join(' ')}`;
  return { body, text, data };
}
