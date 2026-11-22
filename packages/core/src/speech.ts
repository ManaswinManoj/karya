// Speech service: audio in any Indian language -> transcript in the original language + English.
// Real provider: Sarvam Saaras v3 (/speech-to-text, mode=transcribe and mode=translate).
// The REST API takes up to ~30 s per request, so longer audio is split with ffmpeg into 25 s chunks.
// With no Sarvam key, a demo provider returns realistic sample transcripts so every path runs offline.
import { spawn } from 'node:child_process';
import { assertPublicUrl } from './connectors.ts';

export const LANGUAGES: Record<string, string> = {
  'hi-IN': 'Hindi', 'ta-IN': 'Tamil', 'te-IN': 'Telugu', 'kn-IN': 'Kannada', 'ml-IN': 'Malayalam', 'mr-IN': 'Marathi',
  'bn-IN': 'Bengali', 'gu-IN': 'Gujarati', 'pa-IN': 'Punjabi', 'od-IN': 'Odia', 'as-IN': 'Assamese', 'ur-IN': 'Urdu', 'en-IN': 'English',
};
export const languageName = (code: string) => LANGUAGES[code] ?? code;

// Script ranges, used when a transcript is supplied as text (e.g. from a call platform) to know its language.
const SCRIPTS: [string, RegExp][] = [
  ['ta-IN', /[஀-௿]/], ['te-IN', /[ఀ-౿]/], ['kn-IN', /[ಀ-೿]/], ['ml-IN', /[ഀ-ൿ]/],
  ['bn-IN', /[ঀ-৿]/], ['gu-IN', /[઀-૿]/], ['pa-IN', /[਀-੿]/], ['od-IN', /[଀-୿]/],
  ['ur-IN', /[؀-ۿ]/], ['hi-IN', /[ऀ-ॿ]/],
];
export const detectScript = (text: string): string => SCRIPTS.find(([, re]) => re.test(text))?.[0] ?? 'en-IN';

export interface SpeechResult {
  language: string;          // BCP-47, e.g. ta-IN
  languageName: string;
  native: string;            // transcript in the spoken language and script
  english: string;           // English translation
  sample?: boolean;          // a built-in sample note (onboarding, demo), not a customer's audio
  durationSec: number;
  provider: 'sarvam' | 'demo' | 'text';
  costInr: number;
  chunks: number;
  note?: string;
}

// ---------- demo samples (Tamil, Hindi, Telugu) ----------
export const DEMO_SAMPLES: Record<string, { language: string; native: string; english: string; durationSec: number }> = {
  ta: {
    language: 'ta-IN', durationSec: 24,
    native: 'வணக்கம், என் பெயர் கார்த்திக். அண்ணா நகர்ல ஒரு 2BHK வீடு வேணும். பட்ஜெட் 85 லட்சம் வரைக்கும். இந்த மாசத்துக்குள்ள வாங்கணும். என் நம்பர் 9840012345. சனிக்கிழமை சைட் விசிட் பண்ணலாமா?',
    english: 'Hello, my name is Karthik. I want a 2BHK house in Anna Nagar. Budget up to 85 lakh. I need to buy within this month. My number is 9840012345. Can we do a site visit on Saturday?',
  },
  hi: {
    language: 'hi-IN', durationSec: 17,
    native: 'नमस्ते, मैं प्रिया शर्मा बोल रही हूँ। मेरे दाँत में बहुत दर्द है, कल सुबह का अपॉइंटमेंट चाहिए। मेरा नंबर 9820045678 है।',
    english: 'Hello, this is Priya Sharma speaking. I have a lot of tooth pain and need an appointment tomorrow morning. My number is 9820045678.',
  },
  te: {
    language: 'te-IN', durationSec: 19,
    native: 'నమస్కారం, నా పేరు రవి. మాకు 20 బ్యాగుల సిమెంట్ మరియు 50 కిలోల స్టీల్ కావాలి. గురువారం లోపు డెలివరీ చేయండి. నా నంబర్ 9848012345.',
    english: 'Hello, my name is Ravi. We need 20 bags of cement and 50 kg of steel. Please deliver by Thursday. My number is 9848012345.',
  },
};

function demoPick(audio: Buffer | null, hint?: string): string {
  if (hint && DEMO_SAMPLES[hint]) return hint;
  if (!audio?.length) return 'ta';
  let h = 0; for (let i = 0; i < Math.min(audio.length, 4096); i++) h = (h * 31 + audio[i]) >>> 0;
  return Object.keys(DEMO_SAMPLES)[h % 3];
}

// ---------- audio helpers ----------
const run = (args: string[], input?: Buffer): Promise<Buffer> => new Promise((resolve, reject) => {
  const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args], { stdio: ['pipe', 'pipe', 'pipe'] });
  const out: Buffer[] = [], err: Buffer[] = [];
  p.stdout.on('data', (d) => out.push(d)); p.stderr.on('data', (d) => err.push(d));
  p.on('error', reject);
  p.on('close', (code) => (code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`ffmpeg: ${Buffer.concat(err).toString().slice(0, 200) || 'failed'}`))));
  if (input) p.stdin.end(input); else p.stdin.end();
});

/** Convert any audio (WhatsApp OGG/Opus, MP3, M4A, AMR, 8 kHz phone audio) to 16 kHz mono 16-bit WAV. */
export const toWav16k = (audio: Buffer) => run(['-i', 'pipe:0', '-ac', '1', '-ar', '16000', '-f', 'wav', 'pipe:1'], audio);

/** Duration of a 16 kHz mono 16-bit WAV, from its size. */
export const wavSeconds = (wav: Buffer) => Math.max(0, (wav.length - 44) / 32000);

/** Split a 16 kHz mono WAV into chunks of at most `seconds`, each a valid WAV. */
export function splitWav(wav: Buffer, seconds = 25): Buffer[] {
  const pcm = wav.subarray(44), per = seconds * 32000, out: Buffer[] = [];
  for (let i = 0; i < pcm.length; i += per) {
    const body = pcm.subarray(i, Math.min(pcm.length, i + per));
    const h = Buffer.from(wav.subarray(0, 44));
    h.writeUInt32LE(36 + body.length, 4); h.writeUInt32LE(body.length, 40);
    out.push(Buffer.concat([h, body]));
  }
  return out.length ? out : [wav];
}

/** Fetch audio from a public https URL (e.g. a WhatsApp media link), with the SSRF guard and a 25 MB cap. */
export async function fetchAudio(url: string, maxBytes = 25_000_000): Promise<Buffer> {
  await assertPublicUrl(url);
  const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(30_000) });
  if (r.status >= 300 && r.status < 400) throw new Error('the audio link redirected; use the final address');
  if (!r.ok) throw new Error(`could not download the audio (${r.status})`);
  const reader = r.body!.getReader(); const parts: Uint8Array[] = []; let size = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > maxBytes) { await reader.cancel(); throw new Error('audio is larger than 25 MB'); } parts.push(value); }
  return Buffer.concat(parts);
}

// ---------- Sarvam ----------
const SARVAM_URL = 'https://api.sarvam.ai/speech-to-text';
export const SARVAM_INR_PER_HOUR = 30;   // per mode; transcribe + translate = 2 calls

async function sarvamCall(key: string, wav: Buffer, mode: 'transcribe' | 'translate', model: string): Promise<{ transcript: string; language_code?: string }> {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'audio.wav');
  form.append('model', model);
  form.append('mode', mode);
  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = await fetch(SARVAM_URL, { method: 'POST', headers: { 'api-subscription-key': key }, body: form, signal: AbortSignal.timeout(60_000) });
    if (r.ok) return await r.json() as any;
    if (r.status === 429 || r.status >= 500) { await new Promise((res) => setTimeout(res, 500 * attempt)); continue; }
    throw new Error(`Sarvam ${mode} failed (${r.status}): ${(await r.text()).slice(0, 160)}`);
  }
  throw new Error(`Sarvam ${mode} is busy; try again shortly`);
}

export interface TranscribeOptions {
  sarvamKey?: string;
  model?: string;                                   // default saaras:v4
  demoSample?: string;                              // 'ta' | 'hi' | 'te' in demo mode
  given?: { transcript: string; language?: string; english?: string };   // transcript already available
  translateText?: (native: string, language: string) => Promise<string>; // used when only a native transcript is given
}

export async function transcribeAudio(audio: Buffer | null, o: TranscribeOptions = {}): Promise<SpeechResult> {
  if (o.given?.transcript) {
    const language = o.given.language ?? detectScript(o.given.transcript);
    const sample = Object.values(DEMO_SAMPLES).find((s) => s.native === o.given!.transcript);
    let english = o.given.english ?? (language === 'en-IN' ? o.given.transcript : sample?.english ?? '');
    let note: string | undefined;
    if (!english && o.translateText) english = await o.translateText(o.given.transcript, language);
    if (!english) { english = o.given.transcript; note = 'No translation available: add a Sarvam or AI key to translate.'; }
    return { language, languageName: languageName(language), native: o.given.transcript, english, durationSec: 0, provider: 'text', costInr: 0, chunks: 0, note };
  }
  if (!o.sarvamKey) {
    const s = DEMO_SAMPLES[demoPick(audio, o.demoSample)];
    return { ...s, languageName: languageName(s.language), provider: 'demo', costInr: 0, chunks: 1, sample: !!o.demoSample,
      // Owner-facing words; the setup detail (SARVAM_API_KEY) lives in the docs, not in the product.
      note: o.demoSample ? "This is a sample voice note. Your customers' real notes appear here." : 'This is a sample transcript. Connect Indian-language speech in Connections to transcribe your real audio.' };
  }
  if (!audio?.length) throw new Error('no audio was received');
  const wav = await toWav16k(audio);
  const durationSec = Math.round(wavSeconds(wav));
  if (durationSec > 15 * 60) throw new Error('audio is longer than 15 minutes; split it or use the batch flow');
  const chunks = splitWav(wav, 25);
  const model = o.model ?? 'saaras:v4';   // Sarvam's recommended model; v3 is legacy
  const native: string[] = [], english: string[] = []; let language = '';
  for (const c of chunks) {
    const [t, e] = await Promise.all([sarvamCall(o.sarvamKey, c, 'transcribe', model), sarvamCall(o.sarvamKey, c, 'translate', model)]);
    native.push(t.transcript?.trim() ?? ''); english.push(e.transcript?.trim() ?? '');
    language ||= t.language_code ?? '';
  }
  language ||= detectScript(native.join(' '));
  const costInr = Math.round(((durationSec / 3600) * SARVAM_INR_PER_HOUR * 2) * 100) / 100;
  return { language, languageName: languageName(language), native: native.filter(Boolean).join(' '), english: english.filter(Boolean).join(' '), durationSec, provider: 'sarvam', costInr, chunks: chunks.length };
}
