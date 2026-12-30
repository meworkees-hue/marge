// Short French vocabulary lookups. A small, authored learner vocabulary
// provides reliable common alternatives; Wiktionnaire covers other words.
const common = {
  heureux:['content','joyeux'], heureuse:['contente','joyeuse'], content:['heureux','satisfait'], contente:['heureuse','satisfaite'],
  triste:['malheureux','chagriné'], important:['essentiel','majeur'], difficile:['compliqué','ardu'], facile:['simple','aisé'],
  rapide:['prompt','véloce'], lent:['peu rapide'], beau:['joli','magnifique'], magnifique:['splendide','superbe'],
  grand:['vaste','important'], petit:['minuscule','de petite taille'], nouveau:['récent','inédit'], ancien:['vieux','passé'],
  drôle:['amusant','comique'], gentil:['aimable','bienveillant'], aimable:['agréable','sympathique'],
  bizarre:['étrange','curieux'], étrange:['inhabituel','bizarre'], agréable:['plaisant','sympathique'], mauvais:['médiocre','désagréable'],
  nécessaire:['indispensable','essentiel'], possible:['réalisable','envisageable'], probable:['vraisemblable'], utile:['pratique','avantageux'],
  souvent:['fréquemment','régulièrement'], rarement:['peu souvent'], parfois:['quelquefois','de temps en temps'],
  toujours:['constamment','sans cesse'], bientôt:['prochainement','sous peu'], maintenant:['à présent','actuellement'],
  cependant:['pourtant','néanmoins'], pourtant:['cependant','toutefois'], néanmoins:['toutefois','cependant'],
  donc:['par conséquent','ainsi'], puisque:['étant donné que'], car:['parce que'], surtout:['principalement','avant tout'],
  ensemble:['conjointement','en groupe'], environ:['approximativement','à peu près'],
  améliorer:['perfectionner','optimiser'], aider:['soutenir','assister'], permettre:['autoriser','rendre possible'],
  commencer:['débuter','entamer'], finir:['terminer','achever'], continuer:['poursuivre','prolonger'], arrêter:['cesser','stopper'],
  comprendre:['saisir','assimiler'], expliquer:['clarifier','éclaircir'], apprendre:['étudier','acquérir des connaissances'],
  parler:['s’exprimer','discuter'], raconter:['relater','narrer'], demander:['solliciter','interroger'], répondre:['répliquer','donner une réponse'],
  regarder:['observer','contempler'], chercher:['rechercher','essayer de trouver'], trouver:['découvrir','dénicher'],
  choisir:['sélectionner','opter pour'], essayer:['tenter','s’efforcer de'], réussir:['parvenir à','aboutir'],
  utiliser:['employer','se servir de'], obtenir:['acquérir','recevoir'], donner:['offrir','remettre'],
  protéger:['défendre','préserver'], proposer:['suggérer','offrir'], penser:['réfléchir','estimer'], croire:['penser','supposer'],
  quitter:['partir de','abandonner'], partir:['s’en aller','quitter un lieu'], arriver:['parvenir','se produire'],
  rester:['demeurer','séjourner'], rencontrer:['croiser','faire connaissance avec'], habiter:['résider','vivre'],
  travailler:['œuvrer','exercer une activité'], voyager:['se déplacer','partir en voyage'], développer:['élargir','accroître'],
  augmenter:['accroître','élever'], diminuer:['réduire','baisser'], réduire:['diminuer','restreindre'],
  changer:['modifier','transformer'], créer:['concevoir','inventer'], construire:['bâtir','édifier'],
  décider:['choisir','se déterminer'], préférer:['favoriser','aimer mieux'], souhaiter:['désirer','espérer'], vouloir:['désirer','souhaiter'],
  connaître:['être familier avec','savoir'], découvrir:['trouver','mettre au jour'], remarquer:['noter','observer'],
  problème:['difficulté','obstacle'], solution:['réponse','issue'], raison:['motif','cause'], résultat:['conséquence','effet'],
  objectif:['but','finalité'], avantage:['atout','bénéfice'], inconvénient:['désavantage','point négatif'],
  idée:['pensée','concept'], avis:['opinion','point de vue'], manière:['façon','méthode'],
  besoin:['nécessité','exigence'], envie:['désir','souhait'], bonheur:['joie','félicité'], peur:['crainte','frayeur'],
  travail:['emploi','activité'], maison:['habitation','logement'], ville:['cité','agglomération'],
  ami:['copain','camarade'], famille:['proches','parenté'], voyage:['déplacement','séjour'],
  changement:['modification','transformation'], aide:['soutien','assistance'], différence:['distinction','écart'],
  'en revanche':['par contre','au contraire'], 'par exemple':['notamment','ainsi'], 'tout à fait':['complètement','entièrement'],
  'avoir besoin de':['nécessiter','avoir la nécessité de'], 'mettre en place':['instaurer','établir'], 'faire attention':['être attentif','prendre garde'],
};
export function termOf(input) {
  if(typeof input!=='string') return '';
  const t=input.normalize('NFC').replace(/[’‘]/g,"'").toLowerCase().trim().replace(/^[^\p{L}]+|[^\p{L}]+$/gu,'').replace(/\s+/g,' ');
  return t.length<=72&&t.split(' ').length<=5&&/^[\p{L}\p{M}' -]+$/u.test(t)?t:'';
}
const stripArticle=t=>t.replace(/^(?:(?:le|la|les|un|une|des|du) |l')/,'');
function links(line) {
  const values=[];
  for(const a of line.matchAll(/\[\[([^\[\]|#:\n]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]|\{\{(?:lien|l)\s*\|\s*([^|{}]+)\s*\|\s*([^|{}]+)(?:\|[^{}]*)?\}\}/gi)) {
    const value=a[1]||(a[3]?.trim()==='fr'?a[2]:a[2]?.trim()==='fr'?a[3]:'');
    if(value&&termOf(value))values.push(value.trim());
  }
  return values;
}
// Parse only the French language section and explicit synonym subsections.
// Do not use words from translations, examples, antonyms or other languages.
export function extractEntry(wikitext) {
  let french=false,syn=false,flexion=false;
  const terms=[],lemmas=[];
  for(const raw of String(wikitext||'').split('\n')) {
    const line=raw.trim();
    if(/^==[^=].*[^=]==$/.test(line)) {
      french=/\{\{\s*langue\s*\|\s*fr\s*(?:\|[^}]*)?\}\}/i.test(line);syn=false;flexion=false;continue;
    }
    if(!french)continue;
    if(/^={3,6}.*={3,6}$/.test(line)){
      syn=/\{\{\s*S\s*\|\s*synonymes\s*(?:\||\}\})/i.test(line)||/^=+\s*Synonymes\s*=+$/i.test(line);
      if(/^===[^=]/.test(line))flexion=/\|\s*flexion\s*(?:\||\}\})/i.test(line);
      continue;
    }
    if(syn&&/^\*+\s*/.test(line))terms.push(...links(line));
    if(/^#\s+/.test(line)&&(flexion||/^#\s+''[^']*(?:féminin|masculin|singulier|pluriel|personne|participe|forme conjuguée)[^']*\b(?:de|du)\b/i.test(line)))lemmas.push(...links(line).slice(0,1));
  }
  return {terms,lemmas};
}
const unique=(values,excluded=[])=>{
  const seen=new Set(excluded.map(termOf));return values.filter(v=>{const t=termOf(v);if(!t||seen.has(t))return false;seen.add(t);return true;}).slice(0,3);
};
async function entries(titles,fetcher,signal) {
  const url='https://fr.wiktionary.org/w/api.php?'+new URLSearchParams({action:'query',prop:'revisions',rvprop:'content',rvslots:'main',format:'json',formatversion:'2',redirects:'1',titles:titles.join('|')});
  const r=await fetcher(url,{headers:{'User-Agent':'MargeStudyApp/1.0 (https://marge.meworkees.info/) French vocabulary lookup'},signal});
  if(!r.ok)throw Error('Dictionary unavailable');
  const j=await r.json();if(j.error||!Array.isArray(j.query?.pages))throw Error('Dictionary unavailable');
  const pages=new Map(j.query.pages.map(p=>[termOf(p.title),p]));
  for(const {from,to} of [...(j.query.normalized||[]),...(j.query.redirects||[])])if(pages.has(termOf(to)))pages.set(termOf(from),pages.get(termOf(to)));
  return pages;
}
export async function lookupSynonyms(input,lemma='',fetcher=fetch) {
  const term=termOf(input);if(!term)return {terms:[],reason:'selection'};
  const candidates=[...new Set([term,stripArticle(term),termOf(lemma)].filter(Boolean))].slice(0,3);
  const local=candidates.find(t=>Object.hasOwn(common,t));
  // Exact common terms use the learner-friendly list. For inflections,
  // prefer the actual dictionary entry before suggesting a different form.
  if(Object.hasOwn(common,term))return {terms:common[term],entry:term,source:'learner'};
  const signal=AbortSignal.timeout(4500);
  try{
    const pages=await entries(candidates,fetcher,signal), flex=[];
    for(const t of candidates){
      const p=pages.get(t);if(!p)continue;
      const parsed=extractEntry(p.revisions?.[0]?.slots?.main?.content);
      const terms=unique(parsed.terms,[term,t]);
      if(terms.length)return {terms,entry:termOf(p.title)||t,source:'wiktionnaire'};
      flex.push(...parsed.lemmas.map(termOf).filter(x=>x&&!candidates.includes(x)));
    }
    const derived=[...new Set(flex)].slice(0,2);
    for(const t of derived)if(Object.hasOwn(common,t))return {terms:common[t],entry:t,source:'learner'};
    if(derived.length){
      const extra=await entries(derived,fetcher,signal);
      for(const t of derived){const p=extra.get(t),terms=unique(extractEntry(p?.revisions?.[0]?.slots?.main?.content).terms,[term,t]);if(terms.length)return {terms,entry:t,source:'wiktionnaire'};}
    }
    if(local)return {terms:common[local],entry:local,source:'learner'};
    return {terms:[],reason:'missing'};
  }catch{
    if(local)return {terms:common[local],entry:local,source:'learner'};
    return {terms:[],reason:'unavailable'};
  }
}
