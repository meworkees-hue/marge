import { session, fromHere, json } from './_lib.js';
import { lookupSynonyms } from './_synonyms.js';
export default async function handler(req,res) {
  if(!fromHere(req))return json(res,403,{});
  if(!session(req))return json(res,401,{});
  let data;
  try {if(req.body)data=typeof req.body==='string'?JSON.parse(req.body):req.body;else{let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>1000)throw Error('long');}data=JSON.parse(raw);}}
  catch{return json(res,400,{terms:[]});}
  return json(res,200,await lookupSynonyms(data?.text,data?.lemma));
}
