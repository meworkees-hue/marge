import { session, fromHere, json } from './_lib.js';

const body = async req => { if (req.body) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body; let s = ''; for await (const c of req) { s += c; if (s.length > 20000) throw new Error('long'); } return JSON.parse(s); };
const plain = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// The free translator takes 500 bytes at a time, so long passages are cut between sentences.
export function pieces(text, max = 450) {
  const size = s => Buffer.byteLength(s), out = []; let now = '';
  const add = s => { if (size(now + s) <= max) now += s; else { if (now.trim()) out.push(now.trim()); now = s; } };
  for (const s of text.match(/[^.!?…]+[.!?…»”"]*\s*/g) || [text]) { if (size(s) <= max) add(s); else for (const w of s.split(/(?<=\s)/)) add(w); }
  if (now.trim()) out.push(now.trim()); return out;
}

async function withGoogle(text, to, key) {
  const r = await fetch('https://translation.googleapis.com/language/translate/v2', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-goog-api-key': key }, body: JSON.stringify({ q: text, source: 'fr', target: to, format: 'text' }), signal: AbortSignal.timeout(8000) });
  if (!r.ok) { console.error('Google Translate said', r.status); throw new Error('google'); } return (await r.json()).data.translations[0].translatedText;
}
async function withMyMemory(text, to, email) {
  const all = await Promise.all(pieces(text).map(async q => { const r = await fetch('https://api.mymemory.translated.net/get?' + new URLSearchParams({ q, langpair: 'fr|' + to, de: email }), { signal: AbortSignal.timeout(8000) }), j = await r.json(); if (r.status === 429 || String(j.responseStatus) !== '200') throw new Error(/LIMIT|ALL AVAILABLE FREE/i.test(j.responseDetails || j.responseData?.translatedText || '') || r.status === 429 ? 'limit' : 'busy'); return plain(j.responseData.translatedText); }));
  return all.join(' ');
}

export default async function handler(req, res) {
  if (!fromHere(req)) return json(res, 403, {});
  const s = session(req); if (!s) return json(res, 401, {});
  let text, to; try { ({ text, to } = await body(req)); } catch { return json(res, 400, { error: 'That text couldn’t be read.' }); }
  if (typeof text !== 'string' || !text.trim() || !['en', 'fa'].includes(to)) return json(res, 400, { error: 'Select some text first.' });
  if (text.length > 2000) return json(res, 400, { error: 'That’s a lot of text at once. Select a shorter part.' });
  const key = (process.env.GOOGLE_TRANSLATE_KEY || '').trim();
  try { if (key) return json(res, 200, { text: await withGoogle(text, to, key) }); } catch {}      // falls back to the free one
  try { json(res, 200, { text: await withMyMemory(text, to, s.user.email) }); }
  catch (e) { json(res, 502, { error: e.message === 'limit' ? 'You’ve used today’s free translations. Try again tomorrow.' : 'The translator isn’t answering. Try again in a moment.' }); }
}
