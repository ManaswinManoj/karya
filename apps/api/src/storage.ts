// File storage for voice notes: local disk (default) or any S3-compatible bucket:
// Cloudflare R2 (10 GB free) or Oracle Cloud Object Storage (S3 compatibility API).
// No SDK: requests are signed with AWS Signature V4 using node:crypto.
import { createHash, createHmac } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync, unlinkSync, existsSync } from 'node:fs';
import { join, dirname, resolve, sep } from 'node:path';

export interface Storage { kind: 'local' | 's3'; put(key: string, data: Buffer, mime: string): Promise<void>; get(key: string): Promise<Buffer | null>; del(key: string): Promise<void> }

export class LocalStorage implements Storage {
  kind = 'local' as const;
  root: string;
  constructor(root: string) { this.root = resolve(root); }
  private path(key: string) {
    const p = resolve(this.root, key);
    if (!p.startsWith(this.root + sep)) throw new Error('bad storage key');
    return p;
  }
  async put(key: string, data: Buffer) { const p = this.path(key); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data, { mode: 0o600 }); }
  async get(key: string) { const p = this.path(key); return existsSync(p) ? readFileSync(p) : null; }
  async del(key: string) { try { unlinkSync(this.path(key)); } catch { /* already gone */ } }
}

// ---------- AWS Signature V4 ----------
const sha256hex = (d: string | Buffer) => createHash('sha256').update(d).digest('hex');
const hmac = (k: Buffer | string, d: string) => createHmac('sha256', k).update(d).digest();
const encodeSegment = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

export interface S3Config { endpoint: string; bucket: string; accessKeyId: string; secretAccessKey: string; region: string }

/** Headers for a signed S3 request (path-style URL: endpoint/bucket/key). Exported for tests. */
export function signS3(c: S3Config, method: string, key: string, body: Buffer | null, extra: Record<string, string> = {}, when = new Date()) {
  const url = new URL(c.endpoint.replace(/\/$/, ''));
  const path = `/${encodeSegment(c.bucket)}/${key.split('/').map(encodeSegment).join('/')}`;
  const amzDate = when.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = amzDate.slice(0, 8);
  const payloadHash = sha256hex(body ?? '');
  const headers: Record<string, string> = { host: url.host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate, ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k.toLowerCase(), v])) };
  const names = Object.keys(headers).sort();
  const canonical = [method, path, '', names.map((n) => `${n}:${headers[n].trim()}\n`).join(''), names.join(';'), payloadHash].join('\n');
  const scope = `${day}/${c.region}/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256hex(canonical)].join('\n');
  const kSigning = hmac(hmac(hmac(hmac('AWS4' + c.secretAccessKey, day), c.region), 's3'), 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(toSign).digest('hex');
  return { url: `${url.origin}${path}`, headers: { ...headers, authorization: `AWS4-HMAC-SHA256 Credential=${c.accessKeyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}` } };
}

export class S3Storage implements Storage {
  kind = 's3' as const;
  c: S3Config;
  constructor(c: S3Config) { this.c = c; }
  private async req(method: string, key: string, body: Buffer | null, extra: Record<string, string> = {}) {
    const { url, headers } = signS3(this.c, method, key, body, extra);
    const send: Record<string, string> = { ...headers }; delete send.host;   // fetch sets Host itself
    return fetch(url, { method, headers: send, body: body ? new Uint8Array(body) : undefined, signal: AbortSignal.timeout(60_000) });
  }
  async put(key: string, data: Buffer, mime: string) { const r = await this.req('PUT', key, data, { 'content-type': mime }); if (!r.ok) throw new Error(`storage upload failed (${r.status})`); }
  async get(key: string) { const r = await this.req('GET', key, null); if (r.status === 404) return null; if (!r.ok) throw new Error(`storage read failed (${r.status})`); return Buffer.from(await r.arrayBuffer()); }
  async del(key: string) { const r = await this.req('DELETE', key, null); if (!r.ok && r.status !== 404) throw new Error(`storage delete failed (${r.status})`); }
}

/** KARYA_S3_* set → S3/R2/OCI; otherwise local disk under KARYA_FILES. */
export function storageFromEnv(env: Record<string, string | undefined> = process.env): Storage {
  if (env.KARYA_S3_ENDPOINT && env.KARYA_S3_BUCKET && env.KARYA_S3_ACCESS_KEY && env.KARYA_S3_SECRET_KEY) {
    return new S3Storage({ endpoint: env.KARYA_S3_ENDPOINT, bucket: env.KARYA_S3_BUCKET, accessKeyId: env.KARYA_S3_ACCESS_KEY, secretAccessKey: env.KARYA_S3_SECRET_KEY, region: env.KARYA_S3_REGION ?? 'auto' });
  }
  return new LocalStorage(env.KARYA_FILES ?? 'data/files');
}
export const joinKey = (...p: string[]) => join(...p).replace(/\\/g, '/');
