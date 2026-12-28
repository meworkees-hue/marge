import { randomBytes, createHash } from 'node:crypto';
import { ready, ID, DRIVE, seal, cookie, back, go } from './_lib.js';

export default function handler(req, res) {
  if (!ready()) return go(res, '/?e=setup');
  const state = randomBytes(16).toString('base64url'), proof = randomBytes(32).toString('base64url');
  res.setHeader('Set-Cookie', cookie('login', seal({ state, proof, at: Date.now() }), 900));
  go(res, 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: ID(), redirect_uri: back(req), response_type: 'code', scope: 'openid email profile ' + DRIVE,
    access_type: 'offline', prompt: 'consent select_account', state, code_challenge_method: 'S256', code_challenge: createHash('sha256').update(proof).digest('base64url')
  }));
}
