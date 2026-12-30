import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lookupSynonyms,extractEntry,termOf} from '../api/_synonyms.js';
const french = `== {{langue|fr}} ==
=== {{S|adjectif|fr}} ===
# [[definition]]
==== {{S|synonymes}} ====
* [[adroit]]
* [[ingénieux]]
==== {{S|antonymes}} ====
* [[maladroit]]
== {{langue|en}} ==
=== {{S|nom|en}} ===
==== {{S|synonymes}} ====
* [[clever]]
`;
const stub=(entries)=>async url=>({ok:true,json:async()=>({query:{pages:new URL(url).searchParams.get('titles').split('|').map(title=>({title,revisions:[{slots:{main:{content:entries[title]||''}}}]}))}})});
test('learner synonyms are French and do not need a remote lookup', async()=>{
  const r=await lookupSynonyms('Heureux !','',()=>assert.fail('network not needed'));
  assert.deepEqual(r.terms,['content','joyeux']);assert.equal(r.source,'learner');
});
test('extract only French synonym subsections, not antonyms, definitions or other languages',()=>{
  assert.deepEqual(extractEntry(french).terms,['adroit','ingénieux']);
});
test('fetch dictionary entries for less common words',async()=>{
  const r=await lookupSynonyms('habile','',stub({habile:french}));
  assert.deepEqual(r,{terms:['adroit','ingénieux'],entry:'habile',source:'wiktionnaire'});
});
test('look up a conjugation using its dictionary lemma',async()=>{
  const r=await lookupSynonyms('améliorais','améliorer',stub({}));
  assert.equal(r.entry,'améliorer');assert.ok(r.terms.includes('perfectionner'));
});
test('use a French inflection entry to derive base-word synonyms',async()=>{
  const form='== {{langue|fr}} ==\n=== {{S|adjectif|fr|flexion}} ===\n# Féminin de [[habile]].';
  const r=await lookupSynonyms('habiles','',stub({habiles:form,habile:french}));
  assert.equal(r.entry,'habile');assert.ok(r.terms.includes('adroit'));
});
test('long passages and unavailable dictionary are handled without fabricating synonyms',async()=>{
  assert.equal(termOf('Voici une très très longue phrase.'),'');
  assert.equal((await lookupSynonyms('Voici une très très longue phrase.')).reason,'selection');
  assert.equal((await lookupSynonyms('habile','',async()=>{throw Error('offline')})).reason,'unavailable');
  assert.equal((await lookupSynonyms('habile','',stub({}))).reason,'missing');
});
