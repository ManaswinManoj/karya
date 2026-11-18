// Knowledge: structure-aware chunking + BM25 keyword search. In production the same interface sits
// over pgvector hybrid search with a reranker (see System Design v2, Knowledge plane).

export interface Chunk { id: string; docId: string; text: string }

export function chunk(docId: string, text: string, maxChars = 1200): Chunk[] {
  const sections = text.split(/\n(?=#{1,3}\s)|\n{2,}/).map((s) => s.trim()).filter(Boolean);
  const out: Chunk[] = [];
  let buf = '';
  const flush = () => { if (buf.trim()) out.push({ id: `${docId}#${out.length + 1}`, docId, text: buf.trim() }); buf = ''; };
  for (const s of sections) {
    if ((buf + '\n' + s).length > maxChars) flush();
    if (s.length > maxChars) { for (let i = 0; i < s.length; i += maxChars) { buf = s.slice(i, i + maxChars); flush(); } }
    else buf += (buf ? '\n' : '') + s;
  }
  flush();
  return out;
}

const STOP = new Set('a an the and or of to in is are for on with at by from this that it be as was were will can you your we our i me my do does did have has what how when where which who'.split(' '));
const terms = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));

export function search(chunks: Chunk[], query: string, k = 5): (Chunk & { score: number })[] {
  const q = [...new Set(terms(query))];
  if (!q.length || !chunks.length) return [];
  const docs = chunks.map((c) => terms(c.text));
  const avg = docs.reduce((a, d) => a + d.length, 0) / docs.length;
  const df = new Map(q.map((t) => [t, docs.filter((d) => d.includes(t)).length]));
  const N = docs.length, k1 = 1.4, b = 0.75;
  return chunks
    .map((c, i) => {
      const d = docs[i];
      let score = 0;
      for (const t of q) {
        const f = d.filter((w) => w === t).length;
        if (!f) continue;
        const idf = Math.log(1 + (N - df.get(t)! + 0.5) / (df.get(t)! + 0.5));
        score += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.length / avg));
      }
      return { ...c, score };
    })
    .filter((c) => c.score > 0)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, k);
}
