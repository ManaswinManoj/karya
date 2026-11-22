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
export const LIVE_APPS = new Set(['zoho_crm', 'zoho_bigin', 'hubspot', 'slack', 'webhook', 'sarvam', 'firecrawl']);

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

// ---------- job hubs (/automations/<job>): titles and answer-first leads from the SEO/GEO plan ----------
export const HUBS: Record<string, { title: string; lead: string; faq: Faq[] }> = {
  'get-paid': {
    title: 'Get paid on time: payment and invoice automation | Karya',
    lead: 'Karya drafts WhatsApp payment reminders, GST-ready invoices and expense entries for Indian small businesses, and nothing goes out until you approve it.',
    faq: [
      { q: 'Can Karya send payment reminders on WhatsApp?', a: 'Yes. Karya drafts a polite reminder with the invoice number, amount and due date, and sends it on WhatsApp after you approve it. If there is no reply, it drafts a shorter second reminder a few days later, again for your approval. The WhatsApp Business connection is in Preview, so today you can set it up and test it with sample data.' },
      { q: 'Does it work with Tally or Zoho Books?', a: 'Tally and Zoho Books connections are in Preview. Until they are live, Karya works from the outstanding list or khata you already keep: paste it, upload it, or send it from any tool through a webhook.' },
      { q: 'Will reminders sound rude to my customers?', a: 'No. Reminders are written in your brand voice and are told never to threaten. You see every one before it goes, and you can edit the wording once so Karya learns your tone.' },
    ],
  },
  leads: {
    title: 'Lead follow-up automation for small businesses | Karya',
    lead: 'Karya follows up with every enquiry, scores new leads and keeps your CRM up to date, so no lead goes cold while you are busy.',
    faq: [
      { q: 'How fast does Karya follow up with a new lead?', a: 'It drafts the first follow-up as soon as a lead goes quiet for the number of days you choose, and the draft waits for your approval. You can let routine follow-ups send on their own after 20 approvals with few edits.' },
      { q: 'Which CRMs does it update?', a: 'Zoho CRM and HubSpot connect live with one sign-in. Any other CRM works through a webhook from Zapier, Make, n8n or your own system.' },
      { q: 'Can it read WhatsApp voice notes?', a: 'Yes. Voice Note to CRM transcribes voice notes in 22 Indian languages, translates them and fills your CRM fields. See /voice-notes-to-crm for how it works.' },
    ],
  },
  replies: {
    title: 'Customer reply automation for small businesses | Karya',
    lead: 'Karya drafts replies to customer emails, booking requests and support questions using only your own facts, and you approve each one before it is sent.',
    faq: [
      { q: 'Does Karya reply on its own?', a: 'Not at first. Every reply waits in your Approvals inbox. After 20 approvals with under 10% edits you can let routine replies send on their own, and one rejection moves it back to asking first.' },
      { q: 'Where do the facts in a reply come from?', a: 'From your Brand Card and the documents you add: prices, timings, policies. Every number in a reply must appear in your own facts, so Karya does not make up prices or dates.' },
      { q: 'Can it book appointments?', a: 'Yes. Appointment Scheduler reads booking requests, offers slots and drafts the confirmation for your approval. Google Calendar is in Preview.' },
    ],
  },
  orders: {
    title: 'Order and stock automation for small businesses | Karya',
    lead: 'Karya turns incoming orders into records, warns you before stock runs out and keeps customers updated on delivery.',
    faq: [
      { q: 'Can Karya take orders from WhatsApp messages?', a: 'Yes. Order Processing pulls the customer, items, amount and payment mode out of the message, adds a row to your sheet and tells you. Shopify and WhatsApp Business connections are in Preview.' },
      { q: 'How does the low-stock warning work?', a: 'Inventory Monitor checks your stock list on a schedule and tells you which items will run out first, so you can reorder in time.' },
      { q: 'Does it update customers on delivery?', a: 'Shipping Automation drafts tracking updates for your approval and can send them once you allow it.' },
    ],
  },
  marketing: {
    title: 'Review and marketing automation for small business | Karya',
    lead: 'Karya drafts replies to Google reviews, plans social posts and email offers, and watches competitor prices, with your approval on everything.',
    faq: [
      { q: 'Can Karya reply to Google reviews?', a: 'Yes. Review Manager drafts a reply to every new review in your brand voice, apologising and offering a fix for bad ones. You approve before it is posted.' },
      { q: 'Does it post to social media without me?', a: 'No. Posts are drafted and scheduled only after you approve them.' },
      { q: 'How does price monitoring work?', a: 'Competitor Monitor and Price Monitoring read the public pages you choose on a schedule and tell you when a price or offer changes.' },
    ],
  },
  paperwork: {
    title: 'Paperwork and data entry automation | Karya',
    lead: 'Karya pulls data from invoices, forms and documents, sorts files, checks contracts and writes meeting notes, so the paperwork leaves your desk.',
    faq: [
      { q: 'Which documents can Karya read?', a: 'Emails, PDFs, forms, contracts and meeting recordings. It pulls out the details you need and adds them to your sheet or folder after your approval.' },
      { q: 'Does it read Indian languages?', a: 'Language Translator handles English and Indian languages, and Transcription turns recordings in 22 Indian languages into text.' },
      { q: 'Where does extracted data go?', a: 'To a Google Sheet, a folder or your CRM, whichever you connect. Google Sheets and Drive are in Preview; a webhook works today.' },
    ],
  },
  staff: {
    title: 'Hiring and staff automation for small businesses | Karya',
    lead: 'Karya shortlists candidates, schedules interviews, onboards new staff and collects timesheets, and you decide on every step.',
    faq: [
      { q: 'How does Karya shortlist candidates?', a: 'Job Application Screener reads each application, scores the fit against your job description, adds it to your sheet and tells you. You decide who to call.' },
      { q: 'Does it decide who gets hired?', a: 'No. It only sorts and summarises. Every decision about a person is yours.' },
      { q: 'Can staff submit timesheets on WhatsApp?', a: 'Timesheet Collector reminds staff every Friday and collects the replies into your sheet. WhatsApp Business is in Preview.' },
    ],
  },
  numbers: {
    title: 'Automated business reports for small businesses | Karya',
    lead: 'Karya writes you a plain-language weekly report on your sales, customers and projects, so you know your numbers without opening a spreadsheet.',
    faq: [
      { q: 'What goes into the weekly report?', a: 'Revenue, new leads, overdue invoices and anything unusual, with one recommended next step. You choose which sources it reads.' },
      { q: 'Where does the data come from?', a: 'From the apps you connect, such as your CRM and sheets, and from Karya\'s own run history.' },
      { q: 'Can I get it on WhatsApp or email?', a: 'Yes. Reports arrive in Karya and as a notification on the channel you choose.' },
    ],
  },
};
