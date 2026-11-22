// Job families: the 8 jobs an owner hires Karya for, in their own words. One list, used everywhere
// (website gallery, automations hub, signup intent, onboarding step 2, the app's Store), so labels and order
// never differ between the website and the app. See docs/JOURNEY.md.
import { TEMPLATES, type Template } from './templates.ts';

export interface Job {
  slug: string;
  label: string;          // owner words, used as the chip and card title
  sub: string;            // one line under the label
  ids: string[];          // automations in this job, most useful first
  sample: string;         // the automation shown in the gallery and used for Skip
  noun: string;           // "a sample <noun>" (Skip link, signup promise)
}

export const JOBS: Job[] = [
  { slug: 'get-paid', label: 'Get paid on time', sub: 'Payment reminders, invoices, expenses', ids: ['payment-reminders', 'invoice-automation', 'expense-categorizer'], sample: 'payment-reminders', noun: 'payment reminder' },
  { slug: 'leads', label: 'Never miss a lead', sub: 'Follow-ups, lead scoring, voice notes to CRM', ids: ['follow-up', 'lead-qualification', 'voice-to-crm', 'crm-updater', 'sales-assistant', 'proposal-generator', 'pipeline-management', 'upsell-recommender', 'churn-prediction'], sample: 'follow-up', noun: 'lead follow-up' },
  { slug: 'replies', label: 'Reply to customers faster', sub: 'Email, bookings, support, FAQs', ids: ['email-responder', 'appointment-scheduler', 'support-triage', 'knowledge-assistant', 'client-hub', 'customer-onboarding', 'voice-assistant'], sample: 'email-responder', noun: 'customer reply' },
  { slug: 'orders', label: 'Orders, stock and delivery', sub: 'New orders, low stock, tracking', ids: ['order-processing', 'inventory-monitor', 'shipping'], sample: 'order-processing', noun: 'order' },
  { slug: 'marketing', label: 'Reviews and marketing', sub: 'Google reviews, posts, offers', ids: ['review-manager', 'social-scheduler', 'email-campaigns', 'local-seo', 'content-repurposer', 'survey-automation', 'webinar-automation', 'competitor-monitor', 'price-monitoring', 'ad-monitor'], sample: 'review-manager', noun: 'review reply' },
  { slug: 'paperwork', label: 'Paperwork off my desk', sub: 'Data entry, documents, contracts', ids: ['data-entry', 'document-classifier', 'contract-analyzer', 'compliance-checker', 'meeting-notes', 'file-organizer', 'transcription', 'translator'], sample: 'data-entry', noun: 'extracted record' },
  { slug: 'staff', label: 'Hire and manage staff', sub: 'Shortlists, interviews, timesheets', ids: ['job-screener', 'interview-scheduler', 'employee-onboarding', 'timesheets'], sample: 'job-screener', noun: 'shortlist' },
  { slug: 'numbers', label: 'Know your numbers', sub: 'Weekly reports and insights', ids: ['report-generator', 'business-insights', 'feedback-analyzer', 'project-status'], sample: 'report-generator', noun: 'weekly report' },
];

/** Automations that run behind the others; not a job an owner picks. */
export const BEHIND_THE_SCENES = ['task-automation', 'orchestrator', 'backup', 'system-health'];

export const DEFAULT_JOB = 'get-paid';

export const jobBySlug = (slug: string | null | undefined): Job | undefined => JOBS.find((j) => j.slug === slug);
export const jobOf = (automationId: string): Job | undefined => JOBS.find((j) => j.ids.includes(automationId));

/** What a Skip or sample should show for an automation (voice notes only for the voice intent). */
const NOUN: Record<string, string> = {
  'voice-to-crm': 'voice note', 'invoice-automation': 'invoice', 'expense-categorizer': 'expense entry', 'lead-qualification': 'lead score',
  'appointment-scheduler': 'booking reply', 'inventory-monitor': 'low-stock alert', 'shipping': 'tracking update', 'proposal-generator': 'proposal',
  'social-scheduler': 'social post', 'email-campaigns': 'campaign email', 'interview-scheduler': 'interview invite', 'contract-analyzer': 'contract review',
};
export const sampleNoun = (automationId: string): string => NOUN[automationId] ?? jobOf(automationId)?.noun ?? 'result';

/** Integrations that work end to end today. Everything else is shown as "Preview", honestly. */
export const LIVE_PROVIDERS = new Set(['zoho_crm', 'zoho_bigin', 'hubspot', 'slack', 'webhook', 'sarvam', 'firecrawl']);

/** Words owners type that don't match an automation's name (Indian business terms included). */
export const SYNONYMS: Record<string, string[]> = {
  'payment-reminders': ['ledger', 'khata', 'udhaar', 'udhar', 'outstanding', 'dues', 'collection', 'credit', 'overdue', 'bakaya', 'tally'],
  'invoice-automation': ['bill', 'billing', 'gst', 'tax invoice', 'ledger', 'khata', 'tally'],
  'expense-categorizer': ['receipts', 'expenses', 'kharcha', 'accounts', 'ledger', 'tally'],
  'follow-up': ['lead', 'leads', 'enquiry', 'enquiries', 'inquiry', 'chase'],
  'voice-to-crm': ['voice note', 'whatsapp audio', 'tamil', 'hindi', 'telugu', 'audio'],
  'appointment-scheduler': ['booking', 'appointment', 'calendar', 'slot'],
  'review-manager': ['google review', 'reviews', 'rating', 'google business'],
  'order-processing': ['order', 'orders', 'cod'],
  'inventory-monitor': ['stock', 'inventory', 'godown', 'out of stock'],
  'email-responder': ['email', 'reply', 'inbox', 'gmail'],
  'job-screener': ['hiring', 'resume', 'cv', 'candidates'],
  'report-generator': ['report', 'mis', 'weekly report'],
};

/** Search automations by name, outcome, job and owner synonyms. Best match first. */
export function searchTemplates(query: string, templates: Template[] = TEMPLATES): Template[] {
  const q = query.trim().toLowerCase();
  if (!q) return templates;
  const words = q.split(/\s+/);
  const score = (t: Template) => {
    const job = jobOf(t.id);
    let s = 0;
    const name = t.name.toLowerCase(), outcome = t.outcome.toLowerCase();
    if (name.includes(q)) s += 10;
    if ((SYNONYMS[t.id] ?? []).some((w) => w === q)) s += 12 - Object.keys(SYNONYMS).filter((k) => SYNONYMS[k].includes(q)).indexOf(t.id);
    for (const w of words) {
      if (w.length < 2) continue;
      if (name.includes(w)) s += 4;
      if (outcome.includes(w)) s += 2;
      if (job && (job.label.toLowerCase().includes(w) || job.sub.toLowerCase().includes(w))) s += 1;
      if ((SYNONYMS[t.id] ?? []).some((x) => x.includes(w))) s += 3;
    }
    return s;
  };
  return templates.map((t) => [t, score(t)] as const).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).map(([t]) => t);
}

/** Where each industry page sends people: the automation it leads with. */
export const INDUSTRY_LEAD: Record<string, string> = {
  'real-estate': 'voice-to-crm',
  clinics: 'appointment-scheduler',
  'wholesale-orders': 'payment-reminders',
  'sales-teams': 'follow-up',
  'customer-support': 'email-responder',
};
