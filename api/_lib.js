import { createHash, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const env = k => (process.env[k] || '').trim();
export const ID = () => env('GOOGLE_CLIENT_ID'), SECRET = () => env('GOOGLE_CLIENT_SECRET');
export const allowed = () => env('ALLOWED_EMAILS').toLowerCase().split(/[\s,]+/).filter(Boolean);
// ALLOWED_EMAILS is a list of addresses, or * to let anyone with a Google account sign up.
export const welcome = email => allowed().includes('*') || allowed().includes(email);
export const ready = () => ID() && SECRET() && allowed().length && env('SESSION_SECRET').length >= 20;
export const DRIVE = 'https://www.googleapis.com/auth/drive.file';

const key = () => createHash('sha256').update(env('SESSION_SECRET')).digest();
// The sign-in is kept in a cookie that is encrypted here and can't be read by the page.
export function seal(data) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv), body = Buffer.concat([c.update(JSON.stringify(data), 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url'); }
export function open(text) { try { const b = Buffer.from(text, 'base64url'), d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')); } catch { return null; } }

export const cookies = req => Object.fromEntries((req.headers.cookie || '').split(/; */).filter(Boolean).map(c => [c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)]));
export const cookie = (name, value, seconds) => `__Host-${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${seconds}`;
export function session(req) { const s = ready() && open(cookies(req)['__Host-marge'] || ''); return s && welcome(s.user.email) ? s : null; }
export const site = req => 'https://' + (req.headers['x-forwarded-host'] || req.headers.host);
export const back = req => (env('APP_URL').replace(/\/$/, '') || site(req)) + '/api/callback';
export const go = (res, to) => { res.statusCode = 302; res.setHeader('Location', to); res.end(); };
export const json = (res, code, data) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(data)); };
// Only this site's own pages may call the API.
export function fromHere(req) { try { return req.method === 'POST' && new URL(req.headers.origin).host === (req.headers['x-forwarded-host'] || req.headers.host); } catch { return false; } }
export const google = body => fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: ID(), client_secret: SECRET(), ...body }), signal: AbortSignal.timeout(9000) });
