import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JOBS, BEHIND_THE_SCENES, TEMPLATES, searchTemplates, sampleNoun, jobOf, INDUSTRY_LEAD } from '../src/index.ts';

test('every automation belongs to exactly one job family or runs behind the scenes', () => {
  const seen = new Map<string, number>();
  for (const j of JOBS) for (const id of j.ids) seen.set(id, (seen.get(id) ?? 0) + 1);
  for (const id of BEHIND_THE_SCENES) seen.set(id, (seen.get(id) ?? 0) + 1);
  for (const t of TEMPLATES) assert.equal(seen.get(t.id), 1, `${t.id} appears ${seen.get(t.id) ?? 0} times`);
  assert.equal(seen.size, TEMPLATES.length);
  for (const j of JOBS) assert.ok(j.ids.includes(j.sample), `${j.slug} sample is in the job`);
  assert.equal(JOBS.length, 8);
});

test('owner words find the right automation: ledger / khata / udhaar → Payment Reminders first', () => {
  for (const q of ['ledger', 'khata', 'udhaar', 'outstanding']) assert.equal(searchTemplates(q)[0].id, 'payment-reminders', q);
  assert.equal(searchTemplates('invoice')[0].id, 'invoice-automation');
  assert.equal(searchTemplates('google review')[0].id, 'review-manager');
  assert.equal(searchTemplates('voice note')[0].id, 'voice-to-crm');
});

test('Skip shows a voice note only for the voice intent', () => {
  assert.equal(sampleNoun('voice-to-crm'), 'voice note');
  assert.equal(sampleNoun('invoice-automation'), 'invoice');
  assert.equal(sampleNoun('payment-reminders'), 'payment reminder');
  for (const t of TEMPLATES) if (t.id !== 'voice-to-crm') assert.notEqual(sampleNoun(t.id), 'voice note');
  assert.equal(sampleNoun('review-manager'), 'review reply');
  for (const id of Object.values(INDUSTRY_LEAD)) assert.ok(jobOf(id), id);
});
