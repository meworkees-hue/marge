import { ready, welcome, DRIVE, seal, open, cookies, cookie, back, go, google } from './_lib.js';

export default async function handler(req, res) {
  if (!ready()) return go(res, '/?e=setup');
  const q = new URL(req.url, 'https://x').searchParams, login = open(cookies(req)['__Host-login'] || '');
  const clear = cookie('login', '', 0), fail = why => { res.setHeader('Set-Cookie', clear); go(res, '/?e=' + why); };
  if (q.get('error')) return fail('drive');
  if (!login || login.state !== q.get('state') || Date.now() - login.at > 900000) return fail('state');
  try {
    const r = await google({ grant_type: 'authorization_code', code: q.get('code') || '', redirect_uri: back(req), code_verifier: login.proof }), t = await r.json();
    if (!r.ok) { console.error('Google refused the sign-in:', t.error); return fail(t.error === 'invalid_client' ? 'setup' : 'state'); }
    // This token came straight from Google over a secure connection, so its contents can be read as they are.
    const me = JSON.parse(Buffer.from(t.id_token.split('.')[1], 'base64url').toString('utf8')), email = (me.email || '').toLowerCase();
    if (!me.email_verified || !welcome(email)) return fail('email');
    if (!t.refresh_token || !(t.scope || '').split(' ').includes(DRIVE)) return fail('drive');
    res.setHeader('Set-Cookie', [clear, cookie('marge', seal({ refresh: t.refresh_token, user: { email, name: me.name || '', picture: me.picture || '' } }), 34560000)]);
    go(res, '/?in');
  } catch (e) { console.error('Sign-in failed:', e?.name); fail('state'); }
}
