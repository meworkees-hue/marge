import { session, fromHere, cookie, json } from './_lib.js';

export default async function handler(req, res) {
  if (!fromHere(req)) return json(res, 403, {});
  const s = session(req);
  if (s && /[?&]forget/.test(req.url)) {      // also take back Marge's access to Google Drive
    const r = await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: s.refresh }), signal: AbortSignal.timeout(6000) }).catch(() => null);
    if (!r?.ok && r?.status !== 400) return json(res, 502, {});      // 400 means it was already taken back
  }
  res.setHeader('Set-Cookie', cookie('marge', '', 0)); json(res, 200, {});
}
