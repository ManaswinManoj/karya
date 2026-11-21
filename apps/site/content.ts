// Website copy. Rules (OpenSEO deslop + scroll-craft taste): answer first, specific facts only,
// no invented numbers, no em dashes, no filler verbs. Every figure here comes from the product itself.
import { PLANS, CREDIT_WEIGHTS, type Category } from '../../packages/core/src/index.ts';

export const SITE = {
  name: 'Karya',
  // Absolute URLs are written as __ORIGIN__ and filled in by the server from KARYA_PUBLIC_URL.
  origin: '__ORIGIN__',
  locale: 'en_IN',
  lang: 'en-IN',
  contactEmail: process.env.SITE_CONTACT_EMAIL ?? '',
  /** A staffed WhatsApp number in international format without +, e.g. 919876543210. Shown only when set. */
  whatsapp: (process.env.SITE_WHATSAPP ?? '').replace(/\D/g, ''),
};

export const ONE_LINER = 'Karya is an AI back office for Indian businesses. It reads customer emails, WhatsApp messages and voice notes in Tamil, Hindi and other Indian languages, drafts the reply or fills your CRM, and waits for you to approve before anything is sent or saved.';

export const CATEGORY_SLUG: Record<Category, string> = {
  'Sales & CRM': 'sales-crm', 'Customer comms': 'customer-comms', 'Marketing': 'marketing', 'Finance & orders': 'finance-orders',
  'HR & people': 'hr-people', 'Documents & knowledge': 'documents-knowledge', 'Insights': 'insights', 'Platform': 'platform',
};
export const CATEGORY_INTRO: Record<Category, string> = {
  'Sales & CRM': 'Score leads, follow up until they reply, keep the CRM current and turn calls into proposals.',
  'Customer comms': 'Answer email, WhatsApp and website questions in your voice, book appointments and handle reviews.',
  'Marketing': 'Draft posts, newsletters and offers from your own facts, for you to approve before they go out.',
  'Finance & orders': 'Create invoices, chase overdue payments politely and turn order messages into records.',
  'HR & people': 'Screen applications, answer staff questions from your policies and keep onboarding on track.',
  'Documents & knowledge': 'Read documents, contracts and recordings, then file, summarise or translate them.',
  'Insights': 'Weekly reports, review themes and business numbers in plain language.',
  'Platform': 'Connect any app by webhook, chain automations together and watch that every connection still works.',
};

/** Apps that send and save for real today; the rest connect in preview with sample data. */
export const LIVE_APPS = new Set(['zoho_crm', 'hubspot', 'slack', 'webhook', 'sarvam', 'firecrawl']);

export const TRIGGER_LABEL: Record<string, string> = {
  'form.new_lead': 'A lead fills in your website or ad form', 'whatsapp.booking_request': 'A customer asks to book on WhatsApp',
  'email.new_message': 'A customer email arrives', 'schedule.daily': 'Every morning, on schedule', 'schedule.weekly': 'Every week, on schedule',
  'document.uploaded': 'A document is uploaded', 'ticket.new_message': 'A support ticket comes in', 'chat.new_message': 'A website chat message arrives',
  'content.new': 'You add new content to publish', 'review.new_message': 'A customer leaves a review', 'call.recording': 'A call recording is ready',
  'email.new_lead': 'A new lead emails you', 'web.schedule': 'On schedule, Karya checks the web pages you choose', 'order.new_lead': 'An order enquiry arrives',
  'email.booking_request': 'A customer asks to book by email', 'webhook.new_lead': 'Another app sends a lead to Karya', 'whatsapp.new_message': 'A WhatsApp message arrives',
  'webhook.event': 'Another app or message arrives at Karya', 'manual.campaign': 'You start a campaign', 'voice.note': 'A customer sends a voice note',
};
export const TASK_LABEL: Record<string, string> = {
  classify: 'Karya works out what the message is about and how urgent it is', extract: 'It pulls out the details: name, phone, amounts, dates',
  draft: 'It drafts a reply in your brand voice, using only your facts', summarise: 'It summarises the content and lists action items',
  reason: 'It analyses the numbers and suggests what to do next', translate: 'It translates the text into English',
};
export const FN_LABEL: Record<string, string> = {
  score_band: 'It sorts the lead into hot, warm or cold', diff_snapshot: 'It compares the page with the last check',
  pick_targets: 'It keeps only automations you have switched on', apply_field_map: 'It checks every phone number and amount was really said, then sets the pipeline stage',
};

export interface Faq { q: string; a: string }

const plan = (id: string) => PLANS.find((p) => p.id === id)!;
const inr = (n: number) => '₹' + n.toLocaleString('en-IN');

export const GENERAL_FAQ: Faq[] = [
  { q: 'What is Karya?', a: ONE_LINER },
  { q: 'Who is Karya for?', a: 'Owner-run and small-team Indian businesses that get customer enquiries on WhatsApp, email and phone: real estate agents, clinics, distributors, service companies and agencies. It suits teams that keep a CRM such as Zoho CRM or HubSpot and lose time typing enquiries into it.' },
  { q: 'Can Karya understand voice notes in Tamil, Hindi and other Indian languages?', a: 'Yes. Karya uses Sarvam AI\'s Saaras speech model, which transcribes 22 Indian languages and English, including mixed speech such as Tanglish or Hinglish. Karya keeps the transcript in the original script, translates it to English and fills your CRM fields from it.' },
  { q: 'Does Karya work with Zoho CRM?', a: 'Yes. You click "Sign in with Zoho CRM", approve access on Zoho\'s own page, and Karya can read your Leads, Contacts and Deals fields. It works with every Zoho data centre, including zoho.in. Before saving, Karya looks for an existing record by phone or email so it updates instead of duplicating.' },
  { q: 'Which other CRMs and apps does Karya connect to?', a: 'HubSpot connects the same way as Zoho CRM. Slack and any app with a webhook (Zapier, Make, n8n or your own API) work today. Gmail, Outlook, WhatsApp Business, Google Sheets, Shopify, Razorpay and others are in preview.' },
  { q: 'Will Karya send messages or save records without my approval?', a: 'Not at first. Every automation starts on "Ask first", so each draft waits in your Approvals inbox. After 20 approvals with under 10% edits you can switch routine work to auto-send. Payments, refunds and deletions always wait for a person, and anything Karya is unsure about still comes to you.' },
  { q: 'How does Karya avoid making things up?', a: 'Every number in a reply must appear in your own facts or documents, and every phone number or amount in a CRM record must have been said in the voice note. Anything that fails these checks is flagged on the approval card instead of being sent.' },
  { q: 'How much does Karya cost?', a: `Karya starts free with ${plan('trial').credits} AI credits and no card. Paid plans are Starter at ${inr(plan('starter').priceInr)}, Growth at ${inr(plan('growth').priceInr)}, Pro at ${inr(plan('pro').priceInr)} and Agency at ${inr(plan('agency').priceInr)} a month, plus GST.` },
  { q: 'What are AI credits?', a: `Credits pay for the AI work. Sorting a message costs ${CREDIT_WEIGHTS.classify} credit, drafting a reply ${CREDIT_WEIGHTS.draft}, a deeper analysis ${CREDIT_WEIGHTS.reason}, and each minute of voice note ${CREDIT_WEIGHTS.transcribe_minute}. Every plan includes credits, and extra packs are ₹500 for 1,000.` },
  { q: 'Can I use my own OpenAI or Anthropic key?', a: 'Yes. Add your own key in Settings and Karya uses it for AI work, so credits are not used. The key is encrypted for your workspace only and only its last four characters are ever shown.' },
  { q: 'Is my business data used to train AI models?', a: 'Karya does not train models on your data. AI requests go through the providers\' business APIs, which do not use API data for training by default. Your keys and CRM sign-ins are encrypted with a key unique to your workspace.' },
  { q: 'How long does Karya keep voice notes?', a: 'Audio is deleted after 90 days by default, and you can shorten that. The transcript stays in the run history so you can see what was said and what Karya did with it.' },
  { q: 'Can my team use Karya?', a: 'Yes. Owners invite teammates with a one-time link. Teammates can review approvals and run automations; only owners manage billing and the team. Growth includes 5 users.' },
  { q: 'Can I use Karya from ChatGPT or Claude?', a: 'Yes, through MCP. From Starter you can search your knowledge and see pending approvals from Claude, ChatGPT or Cursor; from Growth you can also start automations. Anything they start still goes through your approval rules.' },
];

export interface Industry { slug: string; preset: string; sample: 'ta' | 'hi' | 'te'; name: string; title: string; h1: string; description: string; lead: string; who: string; automations: string[]; faq: Faq[] }

export const INDUSTRIES: Industry[] = [
  { slug: 'real-estate', preset: 'real_estate_lead', sample: 'ta', name: 'Real estate',
    title: 'Voice notes to CRM leads for real estate | Karya',
    h1: 'Turn buyer voice notes into qualified real-estate leads',
    description: 'Buyers send voice notes in Tamil, Hindi or Telugu. Karya fills name, phone, budget, location, BHK and timeline in Zoho CRM, and marks hot leads.',
    lead: 'Buyers rarely type. They send a voice note: the area, the BHK, the budget in lakh, when they want to move, and their number. Karya transcribes it, translates it, fills those fields in your CRM and marks buyers who want to buy this month as hot.',
    who: 'Brokers, builders\' sales teams and channel partners who get enquiries from portals, ads and WhatsApp.',
    automations: ['lead-qualification', 'follow-up', 'appointment-scheduler'],
    faq: [
      { q: 'Does Karya understand budgets said in lakh or crore?', a: 'Yes. "85 lakh" is saved as ₹85,00,000 and "1.2 crore" as ₹1,20,00,000. If the amount was not actually said in the voice note, the field is flagged for you to check.' },
      { q: 'Can site-visit requests go straight onto my calendar?', a: 'The voice note fills a "site visit request" field with the day the buyer asked for. Pair it with the Appointment Scheduler automation to offer slots and book them.' },
    ] },
  { slug: 'clinics', preset: 'clinic_appointment', sample: 'hi', name: 'Clinics',
    title: 'Patient voice notes to appointment requests | Karya',
    h1: 'Turn patient voice notes into appointment requests',
    description: 'Patients describe their problem and a preferred time in a voice note. Karya records name, phone, problem, time and urgency, and flags anything urgent.',
    lead: 'Patients explain what hurts and when they can come, often in Hindi or their own language. Karya turns the voice note into an appointment request with the problem, the preferred time and an urgency level, and puts urgent ones at the top of your approvals.',
    who: 'Dental, physiotherapy, dermatology and general clinics that take bookings on WhatsApp and phone.',
    automations: ['appointment-scheduler', 'payment-reminders', 'review-manager'],
    faq: [
      { q: 'Does Karya give medical advice to patients?', a: 'No. Karya records what the patient said and helps you book. Replies are drafted from your clinic\'s own facts, such as timings and fees, and wait for your approval.' },
      { q: 'How does Karya decide a request is urgent?', a: 'The clinic preset marks a request as an emergency when the patient mentions severe pain, bleeding or similar words, and moves it to "Call back now". You can change the rule.' },
    ] },
  { slug: 'wholesale-orders', preset: 'order_intake', sample: 'te', name: 'Wholesale and distribution',
    title: 'Order voice notes to sales orders for distributors | Karya',
    h1: 'Turn order voice notes into records your team can ship',
    description: 'Retailers send orders as voice notes. Karya lists each item and quantity, the delivery date and the customer, ready for your team to confirm in the CRM.',
    lead: 'Retailers and contractors order by voice: twenty bags of this, fifty kilos of that, before Thursday. Karya writes each item and quantity on its own line, records the delivery date and customer, and puts the order in your CRM for your team to confirm.',
    who: 'Distributors, wholesalers and building-material suppliers who take orders on WhatsApp.',
    automations: ['order-processing', 'invoice-automation', 'inventory-monitor'],
    faq: [
      { q: 'Will Karya confirm the order with the customer?', a: 'Not on its own. The order waits for your approval, and anything that would charge money, such as a payment link, always needs a person.' },
      { q: 'What if a quantity was not clear in the voice note?', a: 'Karya only records quantities that were said. If the order needs more detail, the record is flagged for you to check before it is saved.' },
    ] },
  { slug: 'sales-teams', preset: 'sales_lead', sample: 'ta', name: 'Sales teams',
    title: 'Voice notes and calls to CRM leads for sales teams | Karya',
    h1: 'Get every enquiry into the CRM, even the spoken ones',
    description: 'Salespeople and customers send voice notes all day. Karya turns each one into a lead with the need, budget and contact details, and qualifies big budgets.',
    lead: 'Half of a sales team\'s enquiries arrive as voice notes and calls that never reach the CRM. Karya turns each one into a lead with the customer\'s need, budget and contact details, and moves budgets above ₹1 lakh to "Qualified".',
    who: 'B2B and services sales teams using Zoho CRM or HubSpot.',
    automations: ['lead-qualification', 'follow-up', 'sales-assistant'],
    faq: [
      { q: 'Can my salespeople forward voice notes to Karya?', a: 'Yes. A voice note can arrive from WhatsApp, a call recording, an upload in the app, the microphone in the app, or any tool that can send a webhook.' },
      { q: 'Will it create duplicate leads?', a: 'Before saving, Karya looks for an existing record with the same phone number and updates it instead.' },
    ] },
  { slug: 'customer-support', preset: 'support_ticket', sample: 'hi', name: 'Customer support',
    title: 'Customer voice notes to support tickets | Karya',
    h1: 'Turn customer voice notes into support tickets',
    description: 'Customers explain problems in voice notes. Karya writes the issue, priority and contact into a ticket in English, so your team can act without listening first.',
    lead: 'Customers explain problems out loud, in their own language. Karya writes the issue in English, sets a priority, records who it is and how to reach them, and escalates urgent ones.',
    who: 'Service businesses and support teams that get complaints and requests on WhatsApp.',
    automations: ['support-triage', 'review-manager', 'knowledge-assistant'],
    faq: [
      { q: 'Can my team still listen to the original voice note?', a: 'Yes. The approval card plays the audio and shows the original-language transcript beside the English.' },
      { q: 'Which ticket fields can Karya fill?', a: 'The support preset fills customer name, phone, issue, priority and a one-line summary. You can add your own fields and map them to your CRM\'s field names.' },
    ] },
];
