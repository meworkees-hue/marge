import { session, fromHere, cookie, google, json } from './_lib.js';

// Hands the page a Google key that lasts an hour and only works on files Marge made.
export default async function handler(req, res) {
  if (!fromHere(req)) return json(res, 403, {});
  const s = session(req); if (!s) return json(res, 401, {});
  try {
    const r = await google({ grant_type: 'refresh_token', refresh_token: s.refresh }), t = await r.json();
    if (r.ok) return json(res, 200, { token: t.access_token, seconds: t.expires_in, user: s.user });
    if (t.error === 'invalid_grant') { res.setHeader('Set-Cookie', cookie('marge', '', 0)); return json(res, 401, {}); }
    console.error('Google refused the refresh:', t.error); json(res, 502, {});
  } catch { json(res, 502, {}); }
}
