/* The library lives in this browser. Sign-in identifies the local account;
   no study files are sent to a storage service. */
window.MargeHost = (() => {
  let who = null, legacy, meta = new Map(), missing = false;
  try { who = JSON.parse(localStorage.getItem('marge:who')); } catch {}
  const req = r => new Promise((ok,no) => { r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error); });
  // Read the previous local cache without altering it. New edits are written
  // only to the new library. Tombstones hide deliberately removed cache entries.
  async function openLegacy() {
    const r = indexedDB.open('marge:'+who.email,1);
    r.onupgradeneeded=()=>{r.result.createObjectStore('meta',{keyPath:'p'});r.result.createObjectStore('data');};
    legacy=await req(r);
    meta=new Map((await req(legacy.transaction('meta').objectStore('meta').getAll())).map(m=>[m.p,m]));
    missing=[...meta.values()].some(m=>!m.gone&&!m.has);
  }
  const gone = Object.freeze({margeDeleted:true});
  // PDF bytes and editable notes share one local database.
  let library;
  const localId = id => /^pdf_[a-z0-9-]+$/i.test(id);
  async function openLibrary() {
    const r = indexedDB.open('marge-pdfs:' + who.email, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('library');
    library = await req(r);
  }
  function commit(entries, remove = []) {
    return new Promise((resolve, reject) => {
      const t = library.transaction('library', 'readwrite'), store = t.objectStore('library');
      t.oncomplete = resolve;
      t.onabort = () => reject(t.error?.name === 'QuotaExceededError' ? {code:'quota_exceeded'} : t.error);
      try {
        for (const p of remove) store.delete(p);
        for (const [p,v] of entries) store.put(v,p);
      } catch (e) { t.abort(); reject(e); }
    });
  }
  const localRead = p => req(library.transaction('library').objectStore('library').get(p));
  const localKeys = c => req(library.transaction('library').objectStore('library').getAllKeys(IDBKeyRange.bound(c+'/',c+'/\uffff')));
  async function localDocs(c) {
    const keys = (await localKeys(c)).filter(p => !p.slice(c.length+1).includes('/'));
    const docs = await Promise.all(keys.map(async p => snap(p.split('/').pop(),await localRead(p))));
    return docs.filter(d => d.exists);
  }
  const libraryFiles = {
    async importBook(id, header, files, docs, place) {
      if (!localId(id)) throw Error('Invalid local ID');
      const base = 'books/'+id, rows = [[base,header]];
      for (const [name,blob] of files) rows.push([base+'/pdf/'+name,blob]);
      for (const [name,v] of Object.entries(docs)) {
        if (!/^(ink|thumbs|text)\/[^/]+$/.test(name)) throw Error('Invalid note path');
        rows.push([base+'/'+name,v]);
      }
      if (place) rows.push(['state/'+id,place]);
      await commit(rows);
    },
    async source(id,key) {
      const file = await localRead('books/'+id+'/pdf/'+key);
      if (!file?.size) throw Error('PDF is missing');
      return file;
    },
    async remove(id) { return removeBook(id); }
  };

  async function read(p) {
    const value=await localRead(p);
    if(value!==undefined) return value?.margeDeleted===true?undefined:value;
    const m=meta.get(p);
    if(!m||m.gone) return undefined;
    if(!m.has) throw {code:'not_cached'};
    const v=await req(legacy.transaction('data').objectStore('data').get(p));
    if(v===undefined) throw {code:'not_cached'};
    return v;
  }
  const snap=(id,v)=>({id,exists:v!==undefined,data:()=>v,metadata:{fromCache:false}});
  const direct=(p,c)=>p.startsWith(c+'/')&&!p.slice(c.length+1).includes('/');
  const doc=p=>({id:p.split('/').pop(),get:async()=>snap(p.split('/').pop(),await read(p)),set:v=>commit([[p,v]]),
    delete:()=>meta.has(p)?commit([[p,gone]]):commit([],[p])});
  const db={doc,collection:c=>({get:async()=>{
    const names=new Set([...(await localKeys(c)).filter(p=>direct(p,c)),...[...meta.values()].filter(m=>!m.gone&&direct(m.p,c)).map(m=>m.p)]);
    const docs=[];
    for(const p of names) {
      try {const v=await read(p);if(v!==undefined) docs.push(snap(p.split('/').pop(),v));}
      catch(e){if(c!=='books'&&c!=='state') throw e;missing=true;}
    }
    return {docs};
  },add:async v=>{const p=c+'/'+crypto.randomUUID();await commit([[p,v]]);return doc(p);}})};
  async function removeBook(id) {
    const base='books/'+id, keys=[base,'state/'+id,...await localKeys(base)];
    const b=await read(base);
    for(const m of meta.values()) if(m.p.startsWith(base+'/')) keys.push(m.p);
    for(const p of b?.pages||[]) if(p.a) keys.push('blob/'+p.a);
    const tombstones=keys.filter(p=>meta.has(p)).map(p=>[p,gone]);
    await commit(tombstones,keys.filter(p=>!meta.has(p)));
  }
  const urls=new Map();
  const assets={delete:async id=>{if(urls.has(id))URL.revokeObjectURL(urls.get(id)); urls.delete(id);await db.doc('blob/'+id).delete();}};
  async function url(id) {
    if (urls.has(id)) { const u = urls.get(id); urls.delete(id); urls.set(id, u); return u; }
    const b = await read('blob/' + id); if (!b) throw new Error('missing'); const u = URL.createObjectURL(b); urls.set(id, u);
    if (urls.size > 40) { const [k, old] = urls.entries().next().value; urls.delete(k); URL.revokeObjectURL(old); } return u;
  }
  const downloads = { save: async ({ filename, data }) => { const file = new File([data], filename, { type: data.type }); if (/iPad|iPhone|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [file] })) { try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') throw { code: 'declined' }; } } const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } };
  const user = { me: async () => ({ name: who.name || who.email, avatarUrl: who.picture || 'icon-192.png', isOwner: true }) };

  async function translate(text, to, signal) {
    let r; try { r = await fetch('/api/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, to: to === 'Persian' ? 'fa' : 'en' }), signal }); } catch { throw { message: 'You’re offline. Translation needs a connection.' }; }
    const j = await r.json().catch(() => ({})); if (r.status === 401) { throw { message: 'Sign in again to translate.' }; } if (!r.ok || !j.text) throw { message: j.error || 'The translator isn’t answering. Try again in a moment.' }; return j.text;
  }


  async function synonyms(text, lemma, signal) {
    const r=await fetch('/api/synonyms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,lemma}),signal});
    if(!r.ok)throw Error('Dictionary unavailable');
    return r.json();
  }
  async function explain(tell) {
    return tell('Saved on this device','Marge saves one PDF and the editable notes in this browser. Keep a backup ZIP in Files or on another device before clearing website data.');
  }
  async function account(ask,tell,app) {
    const box=document.createElement('div');
    const usage=document.createElement('p'); box.append(usage);
    navigator.storage?.estimate?.().then(({usage:u,quota:q})=>{usage.textContent='Browser storage used: '+(u/1e6).toFixed(1)+' MB';}).catch(()=>{});
    const button=(label,fn)=>{const b=document.createElement('button');b.className='sec';b.textContent=label;b.style.cssText='width:100%;margin-top:10px';b.onclick=()=>{const d=document.getElementById('ask');d.addEventListener('close',fn,{once:true});d.close('');};box.append(b);};
    button('Back up everything to a file',app.backup);
    button('Log out',async()=>{
      if(!await ask({title:'Log out?',text:'Your books and notes stay in this browser for this account.',yes:'Log out'}))return;
      if(!await app.flush())return tell('Save incomplete','Keep Marge open until notes are saved, then log out.');
      const r=await fetch('/api/logout',{method:'POST'}).catch(()=>null);
      if(!r?.ok)return tell('Still signed in','Connect to the internet and try again.');
      localStorage.removeItem('marge:who');location.reload();
    });
    return ask({title:who.name||who.email,no:'',body:box,text:'Signed in as '+who.email+'. Books and notes stay on this device, not in an online storage account. Keep regular backup ZIPs.'});
  }
  const WHY={email:'Marge isn’t open to that Google account yet.',setup:'The app isn’t fully set up yet. Check the settings in Vercel.',state:'Signing in didn’t work. Please try again.'};
  function gate(){const e=new URLSearchParams(location.search).get('e');document.documentElement.className='out';if(e)document.getElementById('why').textContent=WHY[e]||WHY.state;if(location.search)history.replaceState(null,'','/');}
  async function identity(){
    const r=await fetch('/api/session',{method:'POST'});if(!r.ok)throw Error('sign in');
    const j=await r.json();if(!j.user?.email)throw Error('sign in');
    who=j.user;localStorage.setItem('marge:who',JSON.stringify(who));
  }
  const ready=(async()=>{
    if(!who||location.search==='?in'){try{await identity();}catch{gate();return new Promise(()=>{});}}
    document.documentElement.className='in';if(location.search)history.replaceState(null,'','/');
    await openLegacy();await openLibrary();
    navigator.storage?.persist?.().catch(()=>{});
  })();
  if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
  return {use:async n=>{await ready;return {db,assets,downloads,user}[n]||null;},url,translate,synonyms,explain,account,libraryFiles,hasIncompleteCache:()=>missing};
})();
