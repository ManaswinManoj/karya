// Passwords (scrypt), session/API tokens (random, stored hashed), and envelope encryption:
// a master key derives one data key per workspace (HKDF); secrets are sealed with AES-256-GCM.
import { randomBytes, scryptSync, timingSafeEqual, createHash, hkdfSync, createCipheriv, createDecipheriv } from 'node:crypto';

const MASTER = Buffer.from(process.env.KARYA_MASTER_KEY ?? 'dev-only-master-key-change-me-32b!!', 'utf8');
if (!process.env.KARYA_MASTER_KEY && process.env.NODE_ENV === 'production') throw new Error('KARYA_MASTER_KEY must be set in production');

export const id = (prefix: string) => `${prefix}_${randomBytes(9).toString('base64url')}`;
export const token = () => randomBytes(32).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${scryptSync(pw, salt, 64).toString('hex')}`;
}
export function checkPassword(pw: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  const got = scryptSync(pw, Buffer.from(salt, 'hex'), 64);
  return timingSafeEqual(got, Buffer.from(hash, 'hex'));
}

const tenantKey = (workspaceId: string) => Buffer.from(hkdfSync('sha256', MASTER, Buffer.from(workspaceId), 'karya-secrets-v1', 32));

export function seal(workspaceId: string, plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', tenantKey(workspaceId), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64url')).join('.');
}
export function open(workspaceId: string, sealed: string): string {
  const [iv, tag, enc] = sealed.split('.').map((s) => Buffer.from(s, 'base64url'));
  const d = createDecipheriv('aes-256-gcm', tenantKey(workspaceId), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}
