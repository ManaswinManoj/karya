// Tell Bing, Yandex, Seznam and Naver (IndexNow) that the site's pages changed. ChatGPT search and Copilot
// draw on Bing's index, so this is the fastest way to get new pages seen by AI answers.
// Needs: KARYA_PUBLIC_URL (https://your-domain) and INDEXNOW_KEY (8–128 chars, a-z A-Z 0-9 -).
// The server already serves the key file at /<INDEXNOW_KEY>.txt.
// Run after a deploy: npm run seo:indexnow
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const origin = (process.env.KARYA_PUBLIC_URL ?? '').replace(/\/$/, '');
const key = process.env.INDEXNOW_KEY ?? '';
if (!/^https:\/\//.test(origin) || !/^[a-zA-Z0-9-]{8,128}$/.test(key)) {
  console.error('Set KARYA_PUBLIC_URL (https://…) and INDEXNOW_KEY (8–128 letters, digits or dashes).');
  process.exit(1);
}
const sitemap = readFileSync(join(import.meta.dirname, 'dist/sitemap.xml'), 'utf8');
const urlList = [...sitemap.matchAll(/<loc>__ORIGIN__([^<]*)<\/loc>/g)].map((m) => origin + (m[1] || '/'));
const host = new URL(origin).host;
const check = await fetch(`${origin}/${key}.txt`);
if (!check.ok || (await check.text()).trim() !== key) { console.error(`${origin}/${key}.txt does not return the key. Deploy with INDEXNOW_KEY set first.`); process.exit(1); }
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host, key, keyLocation: `${origin}/${key}.txt`, urlList }),
});
console.log(`IndexNow: submitted ${urlList.length} URLs → ${res.status} ${res.statusText}`);
process.exit(res.ok || res.status === 202 ? 0 : 1);
