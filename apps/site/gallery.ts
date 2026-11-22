// One sample card, used by the homepage gallery and the job hubs: what came in, what Karya drafted or did,
// what Approve will do, and the apps it uses. Content is real engine output on labelled sample data.
import { PROVIDERS, LIVE_PROVIDERS, jobOf, type Template, type TemplateDemo, type Job } from '../../packages/core/src/index.ts';
import { esc } from './render.ts';

export const autoUrl = (t: Template) => (t.id === 'voice-to-crm' ? '/voice-notes-to-crm' : `/automations/${t.id}`);
export const signupUrl = (q: { automation?: string; job?: string; industry?: string; src?: string }) => {
  const p = Object.entries(q).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join('&');
  return `__APP__/signup${p ? `?${p}` : ''}`;
};
/** +919876543210 → +91 98765 43210 */
export const fmtTo = (to: string) => (/^\+91\d{10}$/.test(to) ? `+91 ${to.slice(3, 8)} ${to.slice(8)}` : to);
export const appName = (id: string) => (PROVIDERS.find((p) => p.id === id)?.name ?? id).replace(/ \(.*\)$/, '');

export function appBadges(t: Template) {
  return `<ul class="uses" aria-label="Apps it uses">${t.providers.map((id) => `<li>${esc(appName(id))} <span class="tag ${LIVE_PROVIDERS.has(id) ? 'live' : ''}">${LIVE_PROVIDERS.has(id) ? 'Live' : 'Preview'}</span></li>`).join('')}</ul>`;
}

/** What Karya produced, in the shape that fits the automation. */
export function output(d: TemplateDemo) {
  const body = d.drafted || d.actions.find((a) => a.body)?.body || '';
  if (d.record && Object.values(d.record).some((v) => v !== '')) {
    return `<dl class="kv">${Object.entries(d.record).filter(([, v]) => v !== '').slice(0, 6).map(([k, v]) => `<dt>${esc(k.replace(/_/g, ' '))}</dt><dd>${esc(fmtTo(String(v)))}</dd>`).join('')}</dl>`;
  }
  if (body) return `<pre class="draft">${esc(body)}</pre>`;
  return `<p class="muted">Karya ${esc(d.actions.map((a) => a.label.charAt(0).toLowerCase() + a.label.slice(1)).join(', then ') || 'prepares the work')}.</p>`;
}

/** The first thing Approve does, plus a note when the automation repeats (e.g. a second reminder). */
export function approveWill(t: Template, d: TemplateDemo) {
  const a = d.actions[0];
  if (!a) return 'Nothing is sent; it only prepares the work for you.';
  const gated = t.graph.nodes.some((n) => n.kind === 'approval');
  const repeat = d.actions.length > 1 && d.actions.every((x) => x.action === a.action);
  const wait = t.graph.nodes.find((n) => n.kind === 'wait');
  const days = wait ? Math.round((wait.seconds ?? 0) / 86400) : 0;
  return `${gated ? '' : 'Karya will: '}${a.label}${a.to ? ` to ${fmtTo(a.to)}` : ''}${repeat && days ? `. If there's no reply, a shorter second one is drafted after ${days} day${days === 1 ? '' : 's'}, for your approval again` : ''}.`;
}

export function sampleCard(t: Template, d: TemplateDemo, opts: { job?: Job; headingLevel?: 2 | 3 | 4; src: string; siblings?: Template[] }) {
  const h = `h${opts.headingLevel ?? 3}`;
  const gated = t.graph.nodes.some((n) => n.kind === 'approval');
  const job = opts.job ?? jobOf(t.id);
  const sib = opts.siblings ?? [];
  return `<div class="scard">
    <div class="scard-head"><${h} class="scard-title">${esc(t.name)} <span class="sample-tag">Sample</span></${h}><a class="quiet" href="${autoUrl(t)}">See how it works<span class="sr-only">: ${esc(t.name)}</span></a></div>
    <p class="scard-outcome">${esc(t.outcome)}.</p>
    <div class="scard-io">
      <div><p class="label">What came in</p><blockquote>${esc(d.input)}</blockquote></div>
      <div><p class="label">${d.drafted || d.actions.some((a) => a.body) ? "Karya's draft" : 'What Karya does'}</p>${output(d)}</div>
    </div>
    <p class="scard-will"><b>${gated ? 'Approve will:' : 'Then:'}</b> ${esc(approveWill(t, d))}</p>
    ${appBadges(t)}
    <div class="scard-foot"><a class="btn" href="${signupUrl({ automation: t.id, job: job?.slug, src: opts.src })}">Start with ${esc(t.name)}</a><span class="muted">About ${Math.max(1, d.credits)} credit${Math.max(1, d.credits) === 1 ? '' : 's'} a run</span></div>
    ${sib.length ? `<p class="also">Also in this job: ${sib.slice(0, 4).map((s) => `<a href="${autoUrl(s)}">${esc(s.name)}</a>`).join(', ')}${job ? `${sib.length > 4 ? `, <a href="/automations/${job.slug}">${sib.length - 4} more</a>` : ''} · <a href="/automations/${job.slug}">${esc(job.label)}: all ${job.ids.length}</a>` : ''}</p>` : ''}
  </div>`;
}
