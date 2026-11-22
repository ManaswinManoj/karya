// The 51 automation templates. Each is metadata + a graph built from one of ten patterns
// on the shared engines (System Design v2: "Product: 50 automations on 12 engines").
import type { Graph, GraphNode } from './types.ts';

export type Category = 'Sales & CRM' | 'Customer comms' | 'Marketing' | 'Finance & orders' | 'HR & people' | 'Documents & knowledge' | 'Insights' | 'Platform';

export interface Template {
  id: string; num: number; name: string; category: Category; outcome: string;
  providers: string[]; wave: 1 | 2 | 3 | 4; pattern: Pattern; sample: Record<string, unknown>;
  settings: { key: string; label: string; default: string }[];
  graph: Graph;
}

type Pattern = 'respond' | 'capture' | 'remind' | 'monitor' | 'document' | 'report' | 'schedule' | 'transcribe' | 'publish' | 'campaign' | 'voice' | 'orchestrate';

const SEND: Record<string, { action: string; to: string }> = {
  email: { action: 'email.reply', to: '{{input.from}}' },
  whatsapp: { action: 'whatsapp.send', to: '{{input.from}}' },
  review: { action: 'review.reply', to: '{{input.reviewer}}' },
  ticket: { action: 'ticket.update', to: '{{input.ticketId}}' },
  chat: { action: 'whatsapp.send', to: '{{input.from}}' },
};

const ai = (id: string, task: GraphNode['task'], output: string[], next: string, instruction: string, extra: Partial<GraphNode> = {}): GraphNode =>
  ({ id, kind: 'ai_step', task, output, writes: id, next, instruction, ...extra });

function build(p: Pattern, o: { channel?: string; instruction?: string; action?: string; days?: number; preset?: string; noun?: string }): Graph {
  const ch = o.channel ?? 'email';
  switch (p) {
    case 'respond': return { start: 'in', nodes: [
      { id: 'in', kind: 'trigger', source: `${ch}.new_message`, next: 'classify' },
      ai('classify', 'classify', ['intent', 'priority', 'confidence'], 'route', 'Classify intent and priority.', { maxTurns: 1, budgetUsd: 0.002 }),
      { id: 'route', kind: 'branch', on: 'vars.classify.intent', cases: { spam: 'stop', default: 'draft' } },
      ai('draft', 'draft', ['reply', 'confidence'], 'gate', o.instruction ?? 'Write a helpful reply in the brand voice using only known facts.', { checks: ['brand', 'grounding', 'policy'], budgetUsd: 0.03 }),
      { id: 'gate', kind: 'approval', draftFrom: 'vars.draft.reply', next: 'send' },
      { id: 'send', kind: 'action', action: SEND[ch].action, inputs: { to: SEND[ch].to, body: '{{vars.draft.reply}}' }, idempotency: '{{input.id}}:reply' },
    ] };
    case 'capture': return { start: 'in', nodes: [
      { id: 'in', kind: 'trigger', source: `${ch}.new_lead`, next: 'extract' },
      ai('extract', 'extract', ['name', 'email', 'phone', 'score', 'summary'], 'band', o.instruction ?? 'Extract contact details and score the lead 0-100.', { maxTurns: 2 }),
      { id: 'band', kind: 'function', fn: 'score_band', writes: 'band', next: 'crm' },
      { id: 'crm', kind: 'action', action: o.action ?? 'crm.upsert_contact', inputs: { contact: '{{vars.extract.email}}', name: '{{vars.extract.name}}', score: '{{vars.extract.score}}', band: '{{vars.band}}' }, next: 'tell' },
      { id: 'tell', kind: 'action', action: 'notify.owner', inputs: { text: o.noun ? `New ${o.noun} from {{vars.extract.name}}: {{vars.extract.summary}}` : 'New {{vars.band}} lead: {{vars.extract.name}} ({{vars.extract.score}}/100). {{vars.extract.summary}}' } },
    ] };
    case 'remind': return { start: 'in', nodes: [
      { id: 'in', kind: 'trigger', source: 'schedule.daily', next: 'draft1' },
      ai('draft1', 'draft', ['reply', 'confidence'], 'gate1', o.instruction ?? 'Write a polite first reminder.', { checks: ['brand', 'grounding', 'policy'] }),
      { id: 'gate1', kind: 'approval', draftFrom: 'vars.draft1.reply', next: 'send1' },
      { id: 'send1', kind: 'action', action: o.action ?? 'whatsapp.send', inputs: { to: '{{input.to}}', body: '{{vars.draft1.reply}}' }, idempotency: '{{input.id}}:r1', next: 'wait' },
      { id: 'wait', kind: 'wait', seconds: (o.days ?? 3) * 86400, next: 'draft2' },
      ai('draft2', 'draft', ['reply', 'confidence'], 'gate2', `${o.instruction ?? 'Write a polite reminder.'} This is the second, shorter reminder.`, { checks: ['brand', 'policy'] }),
      { id: 'gate2', kind: 'approval', draftFrom: 'vars.draft2.reply', next: 'send2' },
      { id: 'send2', kind: 'action', action: o.action ?? 'whatsapp.send', inputs: { to: '{{input.to}}', body: '{{vars.draft2.reply}}' }, idempotency: '{{input.id}}:r2' },
    ] };
    case 'monitor': return { start: 'in', nodes: [
      { id: 'in', kind: 'trigger', source: 'web.schedule', next: 'diff' },
      { id: 'diff', kind: 'function', fn: 'diff_snapshot', writes: 'diff', next: 'changed' },
      { id: 'changed', kind: 'branch', on: 'vars.diff.changed', cases: { true: 'sum', default: 'stop' } },
      ai('sum', 'summarise', ['summary'], 'tell', o.instruction ?? 'Summarise what changed and why it matters.'),
      { id: 'tell', kind: 'action', action: 'notify.owner', inputs: { text: '{{vars.sum.summary}}' } },
    ] };
    case 'document': return { start: 'in', nodes: [
      { id: 'in', kind: 'trigger', source: 'document.uploaded', next: 'extract' },
      ai('extract', 'extract', ['name', 'email', 'amount', 'summary', 'record'], 'gate', `${o.instruction ?? 'Extract the key fields from the document.'} Put the fields in 'record' as a short labelled list, one "Label: value" per line.`),
      { id: 'gate', kind: 'approval', draftFrom: 'vars.extract.record', next: 'save' },
      { id: 'save', kind: 'action', action: o.action ?? 'sheet.append', inputs: { row: '{{vars.extract}}' } },
    ] };
    case 'report': return { start: 'in', nodes: [
      { id: 'in', kind: 'trigger', source: 'schedule.weekly', next: 'analyse' },
      ai('analyse', 'reason', ['summary', 'recommendation'], 'tell', o.instruction ?? 'Write a short report with the 3 things that matter most.', { maxTurns: 2, budgetUsd: 0.1 }),
      { id: 'tell', kind: 'action', action: 'notify.owner', inputs: { text: '{{vars.analyse.summary}}\n\nNext: {{vars.analyse.recommendation}}' } },
    ] };
    case 'schedule': return { start: 'in', nodes: [
      { id: 'in', kind: 'trigger', source: `${ch}.booking_request`, next: 'extract' },
      ai('extract', 'extract', ['name', 'email', 'phone', 'summary'], 'book', 'Extract who wants to meet and when.'),
      { id: 'book', kind: 'action', action: 'calendar.book', inputs: { who: '{{vars.extract.name}}', when: '{{input.when}}' }, writes: 'booking', next: 'draft' },
      ai('draft', 'draft', ['reply', 'confidence'], 'gate', o.instruction ?? 'Confirm the booking and offer two slots if needed.', { checks: ['brand', 'policy'] }),
      { id: 'gate', kind: 'approval', draftFrom: 'vars.draft.reply', next: 'send' },
      { id: 'send', kind: 'action', action: SEND[ch].action, inputs: { to: '{{input.from}}', body: '{{vars.draft.reply}}' }, idempotency: '{{input.id}}:confirm' },
    ] };
    case 'transcribe': return { start: 'in', nodes: [
      { id: 'in', kind: 'trigger', source: 'call.recording', next: 'sum' },
      ai('sum', 'summarise', ['summary', 'action_items'], 'save', o.instruction ?? 'Summarise the conversation and list action items.'),
      { id: 'save', kind: 'action', action: o.action ?? 'crm.update_deal', inputs: { note: '{{vars.sum.summary}}' }, next: 'tell' },
      { id: 'tell', kind: 'action', action: 'notify.owner', inputs: { text: 'Notes saved: {{vars.sum.summary}}' } },
    ] };
    // Voice note in any Indian language -> original transcript + English -> fields from the business's map -> CRM.
    case 'voice': return { start: 'in', nodes: [
      { id: 'in', kind: 'trigger', source: 'voice.note', next: 'hear' },
      { id: 'hear', kind: 'speech', writes: 'speech', next: 'extract' },
      { id: 'extract', kind: 'ai_step', task: 'extract', fieldMap: o.preset ?? 'sales_lead', inputFrom: 'vars.speech.english', output: ['confidence'], writes: 'extract', next: 'map' },
      { id: 'map', kind: 'function', fn: 'apply_field_map', writes: 'crm', next: 'gate' },
      { id: 'gate', kind: 'approval', draftFrom: 'vars.crm.text', next: 'save' },
      { id: 'save', kind: 'action', action: 'crm.upsert_record', idempotency: '{{input.id}}:record', next: 'tell', inputs: {
        object: '{{vars.crm.object}}', stage: '{{vars.crm.stage}}', fields: '{{vars.crm.fields}}', payload: '{{vars.crm.payload}}', dedupeBy: '{{vars.crm.dedupeBy}}',
        webhookUrl: '{{vars.crm.webhookUrl}}', provider: '{{vars.crm.provider}}', to: '{{vars.crm.fields.phone}}', email: '{{vars.crm.fields.email}}', language: '{{vars.speech.language}}', native: '{{vars.speech.native}}', english: '{{vars.speech.english}}' } },
      { id: 'tell', kind: 'action', action: 'notify.owner', inputs: { text: 'New {{vars.crm.object}} from a {{vars.speech.languageName}} voice note: {{vars.crm.fields.name}} · {{vars.crm.stage}}' } },
    ] };
    // Orchestrator: one model plans which of the installed automations should handle this; each runs as a worker.
    case 'orchestrate': return { start: 'in', nodes: [
      { id: 'in', kind: 'trigger', source: 'webhook.event', next: 'plan' },
      ai('plan', 'classify', ['targets', 'why', 'confidence'], 'pick', 'Decide which of the automations in the catalogue should handle this. Answer with "targets": a list of up to 3 ids from the catalogue, most important first, and "why": one sentence.', { catalogue: true, maxTurns: 2 }),
      { id: 'pick', kind: 'function', fn: 'pick_targets', writes: 'targets', next: 'work' },
      { id: 'work', kind: 'subflow', targetsFrom: 'vars.targets', writes: 'handoff', next: 'tell' },
      { id: 'tell', kind: 'action', action: 'notify.owner', inputs: { text: 'Orchestrator: {{vars.plan.why}} Handed off to {{vars.targets}}.' } },
    ] };
    case 'publish': return { start: 'in', nodes: [
      { id: 'in', kind: 'trigger', source: 'content.new', next: 'draft' },
      ai('draft', 'draft', ['reply', 'confidence'], 'gate', o.instruction ?? 'Turn this into a short social post in the brand voice.', { checks: ['brand', 'grounding'] }),
      { id: 'gate', kind: 'approval', draftFrom: 'vars.draft.reply', next: 'post' },
      { id: 'post', kind: 'action', action: 'social.post', inputs: { to: '{{input.channel}}', body: '{{vars.draft.reply}}' }, idempotency: '{{input.id}}:post' },
    ] };
    case 'campaign': return { start: 'in', nodes: [
      { id: 'in', kind: 'trigger', source: 'manual.campaign', next: 'draft' },
      ai('draft', 'draft', ['reply', 'confidence'], 'gate', o.instruction ?? 'Write the newsletter in the brand voice with one clear call to action.', { checks: ['brand', 'grounding', 'policy'] }),
      { id: 'gate', kind: 'approval', draftFrom: 'vars.draft.reply', next: 'each' },
      { id: 'each', kind: 'loop', over: 'input.subscribers', body: 'send', maxItems: 500 },
      { id: 'send', kind: 'action', action: 'email.send', inputs: { to: '{{vars.item}}', body: '{{vars.draft.reply}}' } },
    ] };
  }
}

const EMAIL_SAMPLE = { id: 'sample-1', from: 'anil.mehta@example.in', text: 'Hi, this is Anil Mehta. Is the 2BHK in Baner still available? What is the price?' };
const S = (n: string) => ({ key: 'tone', label: `How should ${n} sound?`, default: 'Use my brand voice' });

type Row = [num: number, id: string, name: string, cat: Category, pattern: Pattern, wave: 1 | 2 | 3 | 4, providers: string[], outcome: string, opts?: { noun?: string; channel?: string; instruction?: string; action?: string; days?: number; sample?: Record<string, unknown>; preset?: string }];

const ROWS: Row[] = [
  [1, 'lead-qualification', 'Lead Qualification', 'Sales & CRM', 'capture', 1, ['zoho_crm', 'meta'], 'Score every new lead and tell you which ones are hot', { channel: 'form', sample: { text: 'Name: Priya Shah, priya@shahco.in, 9876543210. Budget ₹50,000. Need this week, urgent.' } }],
  [4, 'follow-up', 'Follow-Up Automation', 'Sales & CRM', 'remind', 1, ['gmail', 'whatsapp', 'zoho_crm'], 'Follow up with every lead until they reply', { instruction: 'Write a friendly follow-up to a lead who went quiet.', days: 2, sample: { id: 'fu-1', to: '+919876543210', text: 'Lead Priya asked about pricing 3 days ago and has not replied.' } }],
  [5, 'proposal-generator', 'Proposal Generator', 'Sales & CRM', 'document', 2, ['zoho_crm', 'gdrive'], 'Turn a call or brief into a ready proposal', { action: 'file.move', sample: { text: 'Client Shah & Co wants a website redesign, budget ₹1,20,000, launch in 6 weeks.' } }],
  [17, 'crm-updater', 'CRM Updater', 'Sales & CRM', 'capture', 2, ['zoho_crm', 'gmail'], 'Keep the CRM updated from emails and calls automatically', { action: 'crm.update_deal', channel: 'email', sample: { text: 'From priya@shahco.in: we approved the quote of ₹1,20,000, please send the invoice.' } }],
  [18, 'pipeline-management', 'Pipeline Management', 'Sales & CRM', 'report', 2, ['zoho_crm', 'slack'], 'A weekly view of stuck deals and what to do next', { sample: { text: '12 open deals. 4 have had no activity for 14 days. Biggest is Shah & Co at ₹1,20,000.' } }],
  [24, 'sales-assistant', 'Sales Assistant', 'Sales & CRM', 'respond', 2, ['zoho_crm', 'gmail'], 'Answer buyer questions instantly with your real product facts', { sample: EMAIL_SAMPLE }],
  [25, 'upsell-recommender', 'Upsell Recommender', 'Sales & CRM', 'report', 3, ['shopify', 'zoho_crm'], 'Spot customers ready for an upgrade', { sample: { text: '38 customers bought the basic plan more than 6 months ago and use it daily.' } }],
  [26, 'churn-prediction', 'Churn Prediction', 'Sales & CRM', 'report', 3, ['zoho_crm', 'zoho_desk'], 'Warn you before a customer leaves', { sample: { text: '5 customers have not logged in for 30 days and opened 2+ support tickets.' } }],
  [2, 'appointment-scheduler', 'Appointment Scheduler', 'Customer comms', 'schedule', 1, ['gcal', 'whatsapp'], 'Book appointments from messages without back-and-forth', { channel: 'whatsapp', sample: { id: 'ap-1', from: '+919812345678', when: 'Sat 11:00', text: 'Hi, this is Ravi Kumar. Can I book a cleaning appointment this Saturday?' } }],
  [3, 'email-responder', 'Email Responder', 'Customer comms', 'respond', 1, ['gmail'], 'Draft replies to customer emails in your voice', { sample: EMAIL_SAMPLE }],
  [8, 'customer-onboarding', 'Customer Onboarding', 'Customer comms', 'remind', 2, ['gmail', 'whatsapp'], 'Welcome new customers and get them set up', { instruction: 'Write a warm welcome with the first step to get started.', action: 'email.send', days: 2, sample: { id: 'on-1', to: 'new@customer.in', text: 'New customer Meera just signed up for the Growth plan.' } }],
  [9, 'support-triage', 'Support Ticket Triage', 'Customer comms', 'respond', 1, ['zoho_desk', 'freshdesk'], 'Sort and answer support tickets by urgency', { channel: 'ticket', sample: { id: 't-1', ticketId: 'T-1042', from: 'meera@customer.in', text: 'This is terrible, I was charged twice and I want a refund immediately.' } }],
  [10, 'knowledge-assistant', 'Knowledge Base Assistant', 'Customer comms', 'respond', 1, ['gdrive', 'notion'], 'Answer questions from your own documents and website', { channel: 'chat', sample: { id: 'kb-1', from: 'visitor', text: 'What are your opening hours on Sunday?' } }],
  [41, 'voice-assistant', 'Voice Assistant', 'Customer comms', 'transcribe', 1, ['exotel', 'twilio', 'whatsapp'], 'Answer and summarise calls, in English and Hindi', { sample: { transcript: 'Caller Ravi wants to know clinic timings. Agent said 9am to 8pm. Ravi will visit on Saturday. Need to send location on WhatsApp.' } }],
  [46, 'client-hub', 'Client Communication Hub', 'Customer comms', 'respond', 2, ['gmail', 'whatsapp', 'slack'], 'One inbox for email, WhatsApp and Slack, with drafts ready', { channel: 'whatsapp', sample: { id: 'h-1', from: '+919800011122', text: 'Hi, can you share the invoice for last month?' } }],
  [11, 'social-scheduler', 'Social Media Scheduler', 'Marketing', 'publish', 2, ['meta', 'linkedin'], 'Plan and publish posts on schedule', { sample: { id: 'p-1', channel: 'instagram', text: 'We just opened our second branch in Kothrud with free check-ups this week.' } }],
  [12, 'content-repurposer', 'Content Repurposer', 'Marketing', 'publish', 1, ['meta', 'linkedin'], 'Turn one video or blog into posts for every channel', { sample: { id: 'p-2', channel: 'linkedin', text: 'Blog: 5 ways small clinics can cut no-shows using WhatsApp reminders.' } }],
  [13, 'review-manager', 'Review Manager', 'Marketing', 'respond', 1, ['gbp'], 'Reply to every Google review within the hour', { channel: 'review', instruction: 'Thank the reviewer; if negative, apologise and invite them to talk privately.', sample: { id: 'r-1', reviewer: 'Sunita P', text: 'Waited 40 minutes past my appointment. Disappointed.' } }],
  [28, 'survey-automation', 'Survey Automation', 'Marketing', 'remind', 2, ['whatsapp', 'gsheets'], 'Collect feedback after every visit', { instruction: 'Ask for a 1-5 rating in one short message.', days: 1, sample: { id: 's-1', to: '+919811122233', text: 'Customer Ravi visited today for a cleaning.' } }],
  [29, 'webinar-automation', 'Webinar Automation', 'Marketing', 'remind', 3, ['gmail', 'gcal'], 'Invite, remind and follow up webinar attendees', { action: 'email.send', instruction: 'Remind the registrant about the webinar tomorrow with the joining link from the facts.', days: 1, sample: { id: 'w-1', to: 'attendee@example.in', text: 'Webinar: Growing your clinic with WhatsApp, tomorrow 6pm.' } }],
  [42, 'competitor-monitor', 'Competitor Monitor', 'Marketing', 'monitor', 3, ['firecrawl'], 'Tell you when a competitor changes prices or offers', { sample: { previous: 'Cleaning ₹999', current: 'Cleaning ₹799 this month only' } }],
  [43, 'price-monitoring', 'Price Monitoring', 'Marketing', 'monitor', 3, ['firecrawl'], 'Track prices across marketplaces', { sample: { previous: '₹1,499 on Amazon', current: '₹1,299 on Amazon' } }],
  [44, 'local-seo', 'Local SEO Monitor', 'Marketing', 'monitor', 3, ['gbp', 'firecrawl'], 'Watch your Google ranking and profile health', { sample: { previous: 'Rank 4 for dentist in Baner', current: 'Rank 7 for dentist in Baner' } }],
  [45, 'ad-monitor', 'Ad Performance Monitor', 'Marketing', 'report', 3, ['meta'], 'Flag ads that waste money', { sample: { text: 'Ad set B spent ₹12,000 this week with 2 leads. Ad set A spent ₹8,000 with 19 leads.' } }],
  [6, 'invoice-automation', 'Invoice Automation', 'Finance & orders', 'document', 1, ['zoho_books', 'tally', 'razorpay'], 'Create GST-ready invoices from orders and approvals', { action: 'invoice.create', sample: { text: 'Invoice Ravi Cements, ravi@ravicements.in, 200 bags of cement, ₹76,000 plus GST.' } }],
  [7, 'payment-reminders', 'Payment Reminders', 'Finance & orders', 'remind', 1, ['razorpay', 'whatsapp', 'zoho_books'], 'Get paid on time without awkward calls', { instruction: 'Write a polite payment reminder with the amount and due date from the input. Never threaten.', days: 3, sample: { id: 'inv-1042', to: '+919876543210', text: 'Invoice INV-1042 for ₹18,500 was due on 10 Nov. Customer: Ravi Traders.' } }],
  [19, 'inventory-monitor', 'Inventory Monitor', 'Finance & orders', 'monitor', 3, ['shopify'], 'Warn before you run out of stock', { sample: { previous: 'SKU-22 stock 40', current: 'SKU-22 stock 6' } }],
  [20, 'order-processing', 'Order Processing', 'Finance & orders', 'capture', 3, ['shopify', 'whatsapp'], 'Confirm, record and route every new order', { action: 'sheet.append', channel: 'order', noun: 'order', sample: { text: 'Order #5521 from Meera, meera@customer.in, 9812312312, ₹2,450, COD.' } }],
  [21, 'shipping', 'Shipping Automation', 'Finance & orders', 'remind', 3, ['shopify', 'whatsapp'], 'Send tracking updates automatically', { instruction: 'Tell the customer their order has shipped with the tracking id from the input.', days: 2, sample: { id: 'sh-1', to: '+919812312312', text: 'Order #5521 shipped via Delhivery, tracking DL123456.' } }],
  [22, 'expense-categorizer', 'Expense Categorizer', 'Finance & orders', 'document', 2, ['zoho_books'], 'Sort receipts into the right expense heads', { sample: { text: 'Receipt: Uber, ₹420, 12 Nov, client visit.' } }],
  [30, 'job-screener', 'Job Application Screener', 'HR & people', 'capture', 3, ['gmail'], 'Shortlist applicants against your job description', { action: 'sheet.append', channel: 'email', noun: 'application (fit {{vars.extract.score}}/100)', sample: { text: 'Application from Arjun Rao, arjun@mail.com, 9898989898. 4 years React, ready to join this week.' } }],
  [31, 'interview-scheduler', 'Interview Scheduler', 'HR & people', 'schedule', 3, ['gcal', 'gmail'], 'Book interviews without email ping-pong', { channel: 'email', sample: { id: 'iv-1', from: 'arjun@mail.com', when: 'Tue 15:00', text: 'This is Arjun Rao, I am free Tuesday afternoon for the interview.' } }],
  [32, 'employee-onboarding', 'Employee Onboarding', 'HR & people', 'remind', 3, ['gmail', 'slack'], 'Give every new hire a smooth first week', { action: 'email.send', instruction: 'Welcome the new hire and list the first-day steps from the facts.', days: 1, sample: { id: 'eo-1', to: 'arjun@mail.com', text: 'Arjun joins Monday as Frontend Engineer.' } }],
  [33, 'timesheets', 'Timesheet Collector', 'HR & people', 'remind', 3, ['slack', 'gsheets'], 'Collect timesheets every Friday', { action: 'slack.post', instruction: 'Remind the team to submit this week\'s timesheet.', days: 1, sample: { id: 'ts-1', to: '#team', text: 'Weekly timesheet reminder.' } }],
  [14, 'data-entry', 'Data Entry Automation', 'Documents & knowledge', 'document', 2, ['gsheets', 'gmail'], 'Copy details from emails and PDFs into your sheets', { sample: { text: 'Vendor: Sharma Supplies, sharma@supplies.in, ₹34,000, due 30 Nov.' } }],
  [15, 'document-classifier', 'Document Classifier', 'Documents & knowledge', 'document', 2, ['gdrive'], 'File every document in the right folder', { action: 'file.move', sample: { text: 'GST invoice from Sharma Supplies for October.' } }],
  [16, 'meeting-notes', 'Meeting Notes Assistant', 'Documents & knowledge', 'transcribe', 1, ['gcal', 'zoho_crm'], 'Notes, decisions and action items from every meeting', { sample: { transcript: 'We agreed to launch the offer on 1 Dec. Priya will send the creatives by Friday. Budget stays at ₹50,000. Ravi should confirm the venue.' } }],
  [34, 'compliance-checker', 'Compliance Checker', 'Documents & knowledge', 'document', 4, ['gdrive'], 'Check documents against your policies', { sample: { text: 'Contract with Sharma Supplies: payment terms 90 days, no GST clause.' } }],
  [35, 'contract-analyzer', 'Contract Analyzer', 'Documents & knowledge', 'document', 3, ['gdrive'], 'Spot risky terms before you sign', { sample: { text: 'Agreement: auto-renews yearly, 6 month notice to cancel, penalty ₹2,00,000.' } }],
  [38, 'file-organizer', 'File Organizer', 'Documents & knowledge', 'document', 3, ['gdrive'], 'Keep shared drives tidy automatically', { action: 'file.move', sample: { text: 'File: scan_0042.pdf, a rental agreement for the Baner office.' } }],
  [39, 'transcription', 'Transcription Automation', 'Documents & knowledge', 'transcribe', 2, ['gdrive'], 'Turn recordings into searchable text', { action: 'sheet.append', sample: { transcript: 'Podcast episode: we discuss three ways to reduce no-shows. First, reminders. Second, deposits. Third, easy rescheduling.' } }],
  [40, 'translator', 'Language Translator', 'Documents & knowledge', 'publish', 2, ['whatsapp'], 'Translate messages and documents between English and Indian languages', { instruction: 'Translate the input into the customer\'s language keeping the brand voice.', sample: { id: 'tr-1', channel: 'whatsapp', text: 'Your appointment is confirmed for Saturday at 11am.' } }],
  [23, 'report-generator', 'Report Generator', 'Insights', 'report', 2, ['gsheets', 'zoho_books'], 'A clear weekly business report in your inbox', { sample: { text: 'This week: revenue ₹4,20,000 (+12%), 31 new leads, 6 overdue invoices worth ₹92,000.' } }],
  [27, 'feedback-analyzer', 'Feedback Analyzer', 'Insights', 'report', 2, ['gsheets', 'gbp'], 'Find the themes in reviews and surveys', { sample: { text: '42 reviews: 30 praise staff, 9 complain about waiting time, 3 about parking.' } }],
  [36, 'project-status', 'Project Status Reporter', 'Insights', 'report', 3, ['slack'], 'Weekly project updates without chasing people', { sample: { text: 'Website project: design done, development 60%, launch at risk by 1 week due to content delays.' } }],
  [50, 'business-insights', 'Business Insights Dashboard', 'Insights', 'report', 4, ['zoho_books', 'zoho_crm', 'gsheets'], 'One page that shows how the business is really doing', { sample: { text: 'Month: revenue ₹16,80,000, costs ₹11,20,000, 118 leads, conversion 14%, 3 churned customers.' } }],
  [37, 'task-automation', 'Task Automation', 'Platform', 'capture', 4, ['webhook'], 'Build your own automation from any trigger and action', { action: 'http.post', channel: 'webhook', sample: { text: 'Custom event: new signup meera@customer.in, plan Growth.' } }],
  [47, 'backup', 'Backup Automation', 'Platform', 'report', 4, ['gdrive'], 'Back up your CRM and sheets every night', { sample: { text: 'Nightly backup: 3 sources, 12,400 records, all succeeded.' } }],
  [48, 'system-health', 'System Health Monitor', 'Platform', 'monitor', 4, ['webhook'], 'Alert you when a connection or site breaks', { sample: { previous: 'Website up, 200 OK', current: 'Website down, 503' } }],
  [49, 'orchestrator', 'Workflow Orchestrator', 'Platform', 'orchestrate', 4, ['webhook'], 'Reads anything that comes in and hands it to the right automations', { sample: { id: 'or-1', from: 'meera@customer.in', text: 'Hi, I am Meera. Can you send me a quote for 3 laptops and book a demo next week? Also my last invoice looks wrong.' } }],
  [52, 'voice-to-crm', 'Voice Note to CRM', 'Sales & CRM', 'voice', 1, ['sarvam', 'whatsapp', 'zoho_crm', 'zoho_bigin', 'webhook'], 'Voice notes in Tamil, Hindi or any Indian language become English records in your CRM', { preset: 'real_estate_lead', sample: { id: 'vn-sample', from: '+919840012345', channel: 'whatsapp', demoSample: 'ta' } }],
  [51, 'email-campaigns', 'Email Campaigns', 'Marketing', 'campaign', 2, ['gmail'], 'Newsletters and offers to opted-in customers, with unsubscribe built in', { sample: { id: 'c-1', subscribers: ['meera@customer.in', 'ravi@traders.in'], text: 'November offer: free check-up with every cleaning booked this month.' } }],
];

export const TEMPLATES: Template[] = ROWS.map(([num, id, name, category, pattern, wave, providers, outcome, o = {}]) => ({
  id, num, name, category, outcome, providers, wave, pattern,
  sample: o.sample ?? EMAIL_SAMPLE,
  settings: [S(name.toLowerCase()), { key: 'approval', label: 'Who approves before anything is sent?', default: 'Me (owner)' }],
  graph: build(pattern, o),
})).sort((a, b) => a.num - b.num);

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id);
export const CATEGORIES: Category[] = ['Sales & CRM', 'Customer comms', 'Marketing', 'Finance & orders', 'HR & people', 'Documents & knowledge', 'Insights', 'Platform'];
