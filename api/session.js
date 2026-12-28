import { session, fromHere, seal, cookie, json } from './_lib.js';
export default function handler(req,res) {
  if(!fromHere(req)) return json(res,403,{});
  const s=session(req); if(!s) return json(res,401,{});
  // Replace old cookies with identity-only sessions; never issue a storage token.
  res.setHeader('Set-Cookie',cookie('marge',seal({user:s.user}),34560000));
  return json(res,200,{user:s.user});
}
