// npm run check:local: checks the keys in .env.local before you test with real accounts.
// Prints what works and what to fix; never prints the keys themselves.
import { spawnSync } from 'node:child_process';

const env = process.env;
const app = (env.KARYA_APP_URL || env.KARYA_PUBLIC_URL || 'http://localhost:8787').replace(/\/$/, '');
let bad = 0;
const ok = (m: string) => console.log(`  ✓ ${m}`);
const no = (m: string) => { bad++; console.log(`  ✗ ${m}`); };
const tail = (k?: string) => (k ? `…${k.slice(-4)}` : '');

async function main() {
  console.log('\nKarya local check\n');

  console.log('AI (fills the fields and writes drafts)');
  if (env.OPENAI_API_KEY) {
    const r = await fetch('https://api.openai.com/v1/models/gpt-6-luna', { headers: { authorization: `Bearer ${env.OPENAI_API_KEY}` } }).catch((e) => ({ ok: false, status: String(e.message) }) as any);
    r.ok ? ok(`OpenAI key ${tail(env.OPENAI_API_KEY)} works`) : typeof r.status === 'string' ? no(`Couldn't reach api.openai.com (${r.status}). Check your internet connection`) : no(`OpenAI key ${tail(env.OPENAI_API_KEY)} was refused (${r.status}). Check it at platform.openai.com → API keys, and that billing is set up`);
  }
  if (env.ANTHROPIC_API_KEY) {
    const r = await fetch('https://api.anthropic.com/v1/models', { headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' } }).catch((e) => ({ ok: false, status: String(e.message) }) as any);
    r.ok ? ok(`Anthropic key ${tail(env.ANTHROPIC_API_KEY)} works`) : no(`Anthropic key ${tail(env.ANTHROPIC_API_KEY)} was refused (${r.status})`);
  }
  if (!env.OPENAI_API_KEY && !env.ANTHROPIC_API_KEY) no('No OPENAI_API_KEY or ANTHROPIC_API_KEY: Karya will use its demo writer, which only understands its own sample notes');

  console.log('\nSpeech (Sarvam)');
  if (!env.SARVAM_API_KEY) no('No SARVAM_API_KEY: voice notes will show sample transcripts');
  else {
    // one second of silence, so the check costs almost nothing
    const rate = 16000, n = rate, buf = Buffer.alloc(44 + n * 2);
    buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
    const form = new FormData(); form.append('file', new Blob([new Uint8Array(buf)], { type: 'audio/wav' }), 'check.wav'); form.append('model', 'saaras:v4'); form.append('mode', 'transcribe');
    const r = await fetch('https://api.sarvam.ai/speech-to-text', { method: 'POST', headers: { 'api-subscription-key': env.SARVAM_API_KEY }, body: form }).catch((e) => ({ ok: false, status: String(e.message), text: async () => '' }) as any);
    r.ok ? ok(`Sarvam key ${tail(env.SARVAM_API_KEY)} works`) : typeof r.status === 'string' ? no(`Couldn't reach api.sarvam.ai (${r.status}). Check your internet connection`) : r.status === 401 || r.status === 403 ? no(`Sarvam key ${tail(env.SARVAM_API_KEY)} was refused (${r.status}). Check it at dashboard.sarvam.ai`) : no(`Sarvam answered ${r.status}: ${(await r.text()).slice(0, 160)}`);
  }
  const ff = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  ff.status === 0 ? ok(`ffmpeg installed (${ff.stdout.split('\n')[0].split(' ').slice(0, 3).join(' ')})`) : no('ffmpeg not found: run  winget install Gyan.FFmpeg  then close and reopen Cursor');

  console.log('\nZoho (Bigin and Zoho CRM sign-in)');
  if (!env.ZOHO_CLIENT_ID || !env.ZOHO_CLIENT_SECRET) no('ZOHO_CLIENT_ID or ZOHO_CLIENT_SECRET is empty');
  else {
    ok(`Client ID ${tail(env.ZOHO_CLIENT_ID)} and secret are set`);
    const acc = env.ZOHO_ACCOUNTS_URL || 'https://accounts.zoho.com';
    console.log(`    Sign-in goes to ${acc}. In the Zoho API console, Authorized Redirect URIs must include exactly:`);
    console.log(`      ${app}/api/oauth/zoho_bigin/callback`);
    console.log(`      ${app}/api/oauth/zoho_crm/callback   (only if you also test Zoho CRM)`);
  }

  console.log(bad ? `\n${bad} thing(s) to fix above, then run this again.\n` : `\nAll set. Start Karya with:  npm run start:local   and open ${app}\n`);
  process.exitCode = bad ? 1 : 0;
}
main();
