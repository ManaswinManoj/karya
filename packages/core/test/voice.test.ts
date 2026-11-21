import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFieldMap, defaultFieldMap, validateFieldMap, normalisePhone, parseMoney, amountHeard, crmPayload, schemaPrompt,
  transcribeAudio, detectScript, splitWav, wavSeconds, toWav16k, DEMO_SAMPLES, templateById, executeGraph, newRunState, runAiStep, type BrandProfile,
} from '../src/index.ts';

const brand: BrandProfile = { businessName: 'Acme', voice: 'Warm', language: 'english', signoff: 'Team Acme', banned: [], rules: [], facts: [], examples: [] };

test('phone and money normalisation', () => {
  assert.equal(normalisePhone('98400 12345'), '+919840012345');
  assert.equal(normalisePhone('+91-98400-12345'), '+919840012345');
  assert.equal(normalisePhone('12345'), '');
  assert.equal(parseMoney('85 lakh'), 8_500_000);
  assert.equal(parseMoney('1.2 crore'), 12_000_000);
  assert.equal(parseMoney('Rs 50,000'), 50_000);
  assert.ok(amountHeard(8_500_000, '8500000', 'Budget up to 85 lakh'));
  assert.ok(!amountHeard(9_000_000, '90 lakh', 'Budget up to 85 lakh'));
});

test('field map: cleans values, restricts choices, flags anything not heard, picks the stage', () => {
  const m = defaultFieldMap('real_estate_lead');
  const src = DEMO_SAMPLES.ta.native + ' ' + DEMO_SAMPLES.ta.english;
  const good = applyFieldMap(m, { name: 'Karthik', phone: '9840012345', budget: '85 lakh', property_type: '2bhk', timeline: 'This month', location: 'Anna Nagar' }, src);
  assert.equal(good.fields.phone, '+919840012345');
  assert.equal(good.fields.budget, 8_500_000);
  assert.equal(good.fields.property_type, '2BHK');
  assert.equal(good.stage, 'Hot');
  assert.deepEqual(good.issues, []);
  const bad = applyFieldMap(m, { name: '', phone: '9876543210', budget: '2 crore', property_type: 'Castle' }, src);
  assert.ok(bad.missing.includes('name'));
  assert.ok(bad.issues.some((i) => i.field === 'phone' && /not heard/.test(i.problem)), 'invented phone is flagged');
  assert.ok(bad.issues.some((i) => i.field === 'budget'), 'invented amount is flagged');
  assert.equal(bad.fields.property_type, '', 'value outside the CRM choices is never written');
  assert.ok(!bad.issues.some((i) => i.field === 'property_type'), 'an optional choice that was not heard is just left blank');
  assert.ok(applyFieldMap({ ...m, fields: m.fields.map((f) => (f.key === 'timeline' ? { ...f, required: true } : f)) }, { timeline: 'Someday' }, src).missing.includes('timeline'), 'a required choice that was not heard is flagged');
  // A person's correction is trusted.
  assert.deepEqual(applyFieldMap(m, { name: 'K', phone: '9876543210' }, '', true).issues, []);
});

test('field map validation and CRM field names', () => {
  assert.throws(() => validateFieldMap({ object: 'lead', fields: [] }), /between 1 and 40/);
  assert.throws(() => validateFieldMap({ object: 'lead', fields: [{ key: 'a', type: 'enum' }] }), /needs options/);
  assert.throws(() => validateFieldMap({ object: 'lead', fields: [{ key: 'a', type: 'text' }], destination: { type: 'webhook', url: 'http://x' } }), /https/);
  const m = validateFieldMap({ object: 'lead', fields: [{ key: 'Full Name', type: 'text', crmField: 'Last_Name' }], destination: { type: 'webhook', url: 'https://hooks.zapier.com/x' } });
  assert.equal(m.fields[0].key, 'full_name');
  assert.deepEqual(crmPayload(m, { full_name: 'Ravi' }), { Last_Name: 'Ravi' });
  assert.match(schemaPrompt(defaultFieldMap('real_estate_lead')), /property_type \(enum: one of 1BHK/);
});

test('speech: script detection, given transcripts and demo audio', async () => {
  assert.equal(detectScript(DEMO_SAMPLES.ta.native), 'ta-IN');
  assert.equal(detectScript(DEMO_SAMPLES.hi.native), 'hi-IN');
  assert.equal(detectScript(DEMO_SAMPLES.te.native), 'te-IN');
  assert.equal(detectScript('hello'), 'en-IN');
  const given = await transcribeAudio(null, { given: { transcript: DEMO_SAMPLES.hi.native } });
  assert.equal(given.languageName, 'Hindi');
  assert.match(given.english, /Priya Sharma/);
  const translated = await transcribeAudio(null, { given: { transcript: 'ಕನ್ನಡ ಪಠ್ಯ' }, translateText: async () => 'Kannada text' });
  assert.equal(translated.language, 'kn-IN'); assert.equal(translated.english, 'Kannada text');
  const demo = await transcribeAudio(Buffer.from('fake-audio'), { demoSample: 'te' });
  assert.equal(demo.provider, 'demo'); assert.equal(demo.language, 'te-IN');
  await assert.rejects(transcribeAudio(null, { sarvamKey: 'k' }), /no audio/);
});

test('speech: ffmpeg converts audio to 16 kHz WAV and long audio is split into 25 s chunks', async () => {
  // 1 s of 8 kHz silence as raw WAV, like a phone recording
  const pcm = Buffer.alloc(16000);
  const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(8000, 24); h.writeUInt32LE(16000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  const wav = await toWav16k(Buffer.concat([h, pcm]));
  assert.equal(wav.readUInt32LE(24), 16000);
  assert.ok(Math.abs(wavSeconds(wav) - 1) < 0.05);
  const long = Buffer.concat([wav.subarray(0, 44), Buffer.alloc(32000 * 60)]);
  const parts = splitWav(long, 25);
  assert.equal(parts.length, 3);
  assert.ok(parts.every((p) => p.readUInt32LE(40) === p.length - 44));
});

test('Voice Note to CRM runs end to end for Tamil, Hindi and Telugu notes', async () => {
  const t = templateById('voice-to-crm')!;
  const cases: [string, string, Record<string, unknown>][] = [
    ['ta', 'real_estate_lead', { name: 'Karthik', phone: '+919840012345', budget: 8_500_000, property_type: '2BHK', location: 'Anna Nagar', timeline: 'This month' }],
    ['hi', 'clinic_appointment', { name: 'Priya Sharma', phone: '+919820045678', preferred_time: 'tomorrow morning', urgency: 'Soon' }],
    ['te', 'order_intake', { name: 'Ravi', phone: '+919848012345', items: '20 bags of cement\n50 kg of steel', deliver_by: 'Thursday' }],
  ];
  for (const [lang, preset, expect] of cases) {
    const sent: any[] = [];
    const state = newRunState({ id: `vn-${lang}`, from: 'x', demoSample: lang });
    state.vars.__fieldMap = (await import('../src/index.ts')).defaultFieldMap(preset);
    const deps = {
      runAi: (node: any, input: string) => runAiStep(node, { brand, knowledge: [], memory: '', input, keys: {} }),
      doAction: async (name: string, args: any) => { sent.push({ name, args }); return { ok: true }; },
      createApproval: () => 'ap', policy: { tenant: { maxDiscount: 10, allowedDomains: [] }, autonomy: 0 as const }, save: () => {}, now: () => Date.now(),
    };
    let r = await executeGraph(t.graph, state, deps);
    assert.equal(r.status, 'waiting_approval', state.steps.map((s) => s.note).join(' | '));
    const crm = state.vars.crm as any;
    for (const [k, v] of Object.entries(expect)) assert.equal(crm.fields[k], v, `${lang}: ${k}`);
    assert.deepEqual(crm.issues, [], `${lang}: no grounding issues`);
    state.vars.__approval = { approved: true };
    r = await executeGraph(t.graph, state, deps);
    assert.equal(r.status, 'done');
    const save = sent.find((s) => s.name === 'crm.upsert_record');
    assert.equal(JSON.parse(save.args.fields).phone, expect.phone);
    assert.equal(save.args.language, DEMO_SAMPLES[lang].language);
    assert.ok(state.tainted, 'voice notes are outside content');
  }
});
