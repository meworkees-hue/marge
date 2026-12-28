import { fromHere, cookie, json } from './_lib.js';
export default function handler(req,res) {
  if(!fromHere(req)) return json(res,403,{});
  res.setHeader('Set-Cookie',cookie('marge','',0));json(res,200,{});
}
