/* Conjugation: 7,800 French verbs from verbs.json, worked out on this device, so it also works offline. */
const Verbs = (() => {
  const words = s => new Set(s.trim().split(/\s+/));
  const ETRE = words('aller venir arriver partir entrer rester tomber mourir naître devenir revenir redevenir parvenir intervenir survenir provenir repartir retomber décéder advenir éclore échoir renaître');
  const BOTH = words('monter descendre sortir passer rentrer retourner remonter redescendre ressortir repasser');
  const SELF = words('souvenir évanouir enfuir méfier soucier suicider abstenir raviser repentir évader envoler moquer écrouler emparer réfugier efforcer exclamer écrier absenter obstiner acharner agenouiller blottir entraider insurger désister extasier recroqueviller ingénier démener enquérir');
  const PLAIN = words('être avoir pouvoir devoir falloir vouloir pleuvoir neiger venir arriver partir rester tomber mourir naître devenir revenir entrer monter descendre sortir décéder parvenir intervenir survenir provenir redevenir repartir'); // no "se" form worth offering
  const FIXED = words('parler plaire déplaire complaire téléphoner mentir nuire succéder ressembler sourire rire suffire convenir survivre');  // elles se sont parlé, without an ending
  const HARD_H = /^(habl|hal[ei]|hâl|hach|haï|hanch|handi|hannet|hant|happ|harang|harass|harcel|harder|harnach|harp|hasard|hauban|hauss|haver|hât|hél(?!io)|henn|herch|hers|heurt|hériss|hiérarch|hiss|hoch|hongr|honn|hoquet|hott|hou|hue|huch|hulul|hum(?=er$)|hurl)/;
  const MEAN = Object.fromEntries('être:to be|avoir:to have|faire:to do, to make|dire:to say, to tell|aller:to go|voir:to see|savoir:to know (a fact)|pouvoir:can, to be able to|falloir:to be necessary|vouloir:to want|venir:to come|devoir:must, to have to, to owe|croire:to believe|trouver:to find|donner:to give|prendre:to take|parler:to speak, to talk|aimer:to like, to love|passer:to pass, to spend (time)|mettre:to put, to put on|demander:to ask|tenir:to hold|sembler:to seem|laisser:to leave, to let|rester:to stay|penser:to think|entendre:to hear|regarder:to look at, to watch|répondre:to answer|rendre:to give back|connaître:to know (a person, a place)|paraître:to appear|arriver:to arrive, to happen|sentir:to feel, to smell|attendre:to wait for|vivre:to live|chercher:to look for|sortir:to go out, to take out|comprendre:to understand|porter:to carry, to wear|devenir:to become|entrer:to enter|écrire:to write|appeler:to call|tomber:to fall|reprendre:to take back, to resume|commencer:to begin|suivre:to follow|montrer:to show|partir:to leave|mourir:to die|ouvrir:to open|lire:to read|arrêter:to stop|servir:to serve|jeter:to throw|recevoir:to receive|monter:to go up, to take up|lever:to raise, to lift|perdre:to lose|écouter:to listen to|continuer:to continue|sourire:to smile|apercevoir:to notice, to glimpse|reconnaître:to recognise|ajouter:to add|jouer:to play|marcher:to walk, to work (function)|garder:to keep|manquer:to miss, to lack|retrouver:to find again, to meet|descendre:to go down, to take down|rappeler:to call back, to remind|quitter:to leave (a person, a place)|tourner:to turn|finir:to finish|crier:to shout|offrir:to offer, to give|envoyer:to send|expliquer:to explain|manger:to eat|valoir:to be worth|oublier:to forget|rentrer:to go home|fermer:to close|courir:to run|compter:to count|apprendre:to learn, to teach|changer:to change|acheter:to buy|préférer:to prefer|espérer:to hope|essayer:to try|payer:to pay|nettoyer:to clean|choisir:to choose|réussir:to succeed|grandir:to grow up|boire:to drink|dormir:to sleep|naître:to be born|conduire:to drive|construire:to build|traduire:to translate|plaire:to please|pleuvoir:to rain|craindre:to fear|vendre:to sell|rire:to laugh|suffire:to be enough|découvrir:to discover|souffrir:to suffer|accueillir:to welcome|obtenir:to get, to obtain|revenir:to come back|voyager:to travel|protéger:to protect|utiliser:to use|travailler:to work|habiter:to live (somewhere)|étudier:to study|aider:to help|gagner:to win, to earn|raconter:to tell (a story)|rencontrer:to meet|permettre:to allow|promettre:to promise|retourner:to go back, to turn over|asseoir:to seat|laver:to wash|flâner:to stroll|goûter:to taste|souvenir:to remember|moquer:to make fun of|évanouir:to faint'.split('|').map(x => x.split(':')));
  const SELF_MEAN = { lever: 'to get up', appeler: 'to be called', asseoir: 'to sit down', arrêter: 'to stop', laver: 'to wash (oneself)', sentir: 'to feel', trouver: 'to be located', passer: 'to happen', rendre: 'to go to, to surrender', demander: 'to wonder', coucher: 'to go to bed', promener: 'to go for a walk', ennuyer: 'to be bored', servir: 'to use (se servir de)', tromper: 'to be mistaken', dépêcher: 'to hurry', habiller: 'to get dressed', réveiller: 'to wake up', reposer: 'to rest', amuser: 'to have fun', plaindre: 'to complain', perdre: 'to get lost', mettre: 'to start (se mettre à)', taire: 'to go quiet' };
  const COMMON = Object.keys(MEAN), rank = v => { const i = COMMON.indexOf(v); return i < 0 ? 9999 : i; };
  const flat = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe');
  let T = null, all = null, index = null, loading = null;
  const load = () => loading ||= fetch('verbs.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(use).catch(e => { loading = null; throw e; });
  function use(j) {
    T = j.verbs.map(([k, stems]) => { const [inf, forms] = k.split('|'), F = forms.split(';').map(r => r.split(',').map(c => c ? c.split('/').map(x => x === '.' ? '' : x) : [])); return { inf, F, stems: stems.split(' '), ends: new Set(F.flat(2)) }; });
    all = new Map(); index = [];
    for (const t of T) for (const s of t.stems) { all.set(s + t.inf, { t, s }); index.push([flat(s + t.inf), s + t.inf]); }
    index.sort((a, b) => rank(a[1]) - rank(b[1]) || a[0].length - b[0].length || (a[0] < b[0] ? -1 : 1));
  }
  // Which verbs can this written form belong to?
  function from(form) {
    form = form.toLowerCase(); const hit = new Set(); if (all.has(form)) hit.add(form);
    for (const t of T) for (const s of t.stems) if (form.startsWith(s) && t.ends.has(form.slice(s.length))) hit.add(s + t.inf);
    return [...hit].sort((a, b) => (b === form) - (a === form) || rank(a) - rank(b));
  }
  const bare = q => q.trim().toLowerCase().replace(/’/g, "'").replace(/^(se |s'en |s')/, '');
  const isSelf = q => /^\s*(se |s['’])/i.test(q);
  function suggest(q) {
    const w = bare(q), f = flat(w); if (!f) return [];
    const hits = from(w).slice(0, 4);
    for (const [k, v] of index) { if (hits.length > 7) break; if (k.startsWith(f) && !hits.includes(v)) hits.push(v); }
    return hits.sort((a, b) => (flat(b) === f) - (flat(a) === f));
  }
  const DET = words('un une des du ce cet cette ces mon ma mes ton ta tes son sa ses notre votre nos vos leurs quel quelle quels quelles au aux chaque quelques plusieurs aucun aucune de d'), ART = words('le la les l leur'), SUBJ = words('je j tu il elle on nous vous ils elles qui ne n me m te t se s y en lui pas');
  const NOT = words('entre puis plus pas sur sûr sous vers sauf car or tout tous si sens peu lui même fin mur sur dans avant après pendant pour par avec sans mais donc comme quand bien très être-là');
  // The verbs in a selected sentence, in order. Nouns that look like verbs ("un livre") are left out.
  function find(text) {
    const w = text.toLowerCase().replace(/’/g, "'").replace(/([a-zà-ÿœ])-\s*\n\s*/g, '$1').split(/[^a-zà-ÿœ'-]+/).flatMap(x => x.split("'")).map(x => all.has(x) ? x : x.replace(/-(t-)?(je|tu|il|elle|on|nous|vous|ils|elles|le|la|les|moi|toi|lui|leur|y|en|ce)(-.*)?$/, '')).filter(Boolean);
    if (w.length === 1) return from(w[0]).slice(0, 3);
    const out = [], aux = [];
    w.forEach((x, i) => {
      if (NOT.has(x) || SUBJ.has(x) || DET.has(x) || ART.has(x)) return;
      const a = w[i - 1], b = w[i - 2]; if (DET.has(a) && !(/^de?$/.test(a) && all.has(x)) || ART.has(a) && !SUBJ.has(b) && !all.has(x)) return;
      const v = from(x); if (!v.length) return;
      if (v[0] === 'avoir' || v[0] === 'être') return aux.push([i, v[0]]);
      out.push([i, v[0]]);
    });
    const part = (i, v) => { const { t, s } = all.get(v); return t.F[9].some(c => c.some(e => s + e === w[i])); };
    for (const [i, v] of aux) if (!out.some(([j, x]) => j > i && j <= i + 3 && part(j, x))) out.push([i, v]);
    return [...new Set(out.sort((a, b) => a[0] - b[0]).map(x => x[1]))].slice(0, 4);
  }

  const ME = ['me', 'te', 'se', 'nous', 'vous', 'se'], WHO = ['je', 'tu', 'il', 'nous', 'vous', 'ils'];
  const SIMPLE = { P: 0, I: 1, F: 2, C: 3, S: 4, Y: 5, J: 6, T: 7 };
  const TENSES = [
    ['Présent', 'I do, I am doing', 'P'], ['Passé composé', 'I did, I have done', 'P+'], ['Imparfait', 'I was doing, I used to do', 'I'], ['Futur simple', 'I will do', 'F'],
    ['Conditionnel présent', 'I would do', 'C'], ['Subjonctif présent', 'after il faut que, vouloir que…', 'S'], ['Impératif', 'do it!', 'Y'],
    ['Plus-que-parfait', 'I had done', 'I+', 1], ['Futur antérieur', 'I will have done', 'F+', 1], ['Conditionnel passé', 'I would have done', 'C+', 1], ['Subjonctif passé', 'past, after il faut que…', 'S+', 1],
    ['Passé simple', 'I did, in books', 'J', 1], ['Passé antérieur', 'once I had done, in books', 'J+', 1], ['Subjonctif imparfait', 'literary', 'T', 1]];
  const cells = (v, k) => { const { t, s } = all.get(v); return t.F[SIMPLE[k]].map(c => c.map(e => s + e)); };
  const vowel = x => /^[aeiouàâäéèêëîïôöùûüœ]/.test(x) || x[0] === 'h' && !HARD_H.test(x);
  function conjugate(v, self) {
    const { t, s } = all.get(v), aux = self || ETRE.has(v) || BOTH.has(v) ? 'être' : 'avoir', done = t.F[9].map(c => c.length ? s + c[0] : ''), only = !cells(v, 'P')[0].length;
    const root = v.replace(/(er|ir|oir|re)$/, ''), agree = aux === 'être' && !(self && FIXED.has(v)) && done[2] === done[0] + 'e';
    const cut = f => { let n = 0; while (n < root.length && f[n] === root[n]) n++; return n; };
    const glue = (p, f) => /e$/.test(p) && vowel(f) ? p.slice(0, -1) + '’' : p + ' ';
    const h = f => vowel(f) && !(f[0] === 'h' && HARD_H.test(v));
    const line = (i, forms, tail, that) => {              // one row: who, the verb, and what to say aloud
      const f = forms[0]; let who = WHO[i]; const end = tail || '', el = (p, x) => /e$/.test(p) && (tail === undefined || x !== f ? h(x) : vowel(x)) ? p.slice(0, -1) + '’' : p + ' ';
      let lead = self ? who + ' ' + el(ME[i], f) : i ? who + ' ' : el('je', f); if (that) lead = (/^[iî]/.test(who) ? 'qu’' : 'que ') + lead;
      return { i, lead, forms, end, cut: tail === undefined ? cut(f) : 99, say: lead + f + end.replace(/\((.*?)\)/g, '') };
    };
    const past = i => !agree ? done[0] : i < 2 ? done[0] + '(e)' : i === 2 ? done[0] : i === 5 ? done[1] : done[0].endsWith('s') ? done[0] + '(es)' : done[0] + '(e)s';
    const table = k => {
      const simple = k[0], c = cells(k[1] ? aux : v, simple), rows = [];
      c.forEach((forms, i) => {
        if (!forms.length || k[1] && !cells(v, 'P')[i].length && !(only && i === 2)) return;
        if (simple === 'Y') { const f = self && i === 1 ? forms : forms, tail = self ? ['', '-toi', '', '-nous', '-vous'][i] : ''; return rows.push({ i, lead: '', forms: f, end: tail, cut: cut(f[0]), say: f[0] + tail }); }
        rows.push(line(i, forms, k[1] ? ' ' + past(i) : undefined, simple === 'S' || simple === 'T'));
      });
      return rows;
    };
    const tenses = TENSES.map(([name, hint, k, more]) => ({ name, hint, more: !!more, rows: table(k) })).filter(x => x.rows.length);
    const ing = t.F[8][0].length ? s + t.F[8][0][0] : '', group = v !== 'aller' && /er$/.test(v) ? '1st group' : /[iï]r$/.test(v) && /[iï]ssant$/.test(ing) ? '2nd group' : '3rd group';
    return { verb: v, self, name: (self ? vowel(v) ? 's’' : 'se ' : '') + v, aux, group, ing: ing && (self ? (vowel(ing) ? 's’' : 'se ') : '') + ing, done, mean: self ? SELF_MEAN[v] || (SELF.has(v) ? MEAN[v] : '') : MEAN[v] || '', both: !self && BOTH.has(v), tenses, canSelf: !ETRE.has(v) && !PLAIN.has(v) && !SELF.has(v) && !only };
  }
  return { load, use, from, find, suggest, conjugate, bare, isSelf, SELF, get size() { return all?.size; } };
})();
if (typeof module !== 'undefined') module.exports = Verbs;
