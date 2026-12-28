/* Storage for your own site. Everything is kept on this device first (so it works offline),
   then copied to a "Marge" folder in your Google Drive. The app only ever sees files it made itself. */
window.MargeHost = (() => {
  const API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  const own = { onstate() {}, onchange() {} };
  let idb, who = null, token = null, signedOut = false, folder = null, meta = new Map(), lastSync = 0, trouble = '';
  try { who = JSON.parse(localStorage.getItem('marge:who')); } catch {}

  /* ---------- this device ---------- */
  const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const dbName = () => 'marge:' + who.email;
  async function openLocal() {
    const r = indexedDB.open(dbName(), 1); r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'p' }); r.result.createObjectStore('data'); };
    idb = await req(r); meta = new Map((await req(idb.transaction('meta').objectStore('meta').getAll())).map(m => [m.p, m]));
    navigator.storage?.persist?.().catch(() => {});
  }
  const fromDisk = p => req(idb.transaction('data').objectStore('data').get(p));
  // Writes the note and its record together, so one can never be saved without the other.
  function write(m, value) {
    return new Promise((ok, no) => {
      const t = idb.transaction(['meta', 'data'], 'readwrite'); t.objectStore('meta').put(m); if (value === null) t.objectStore('data').delete(m.p); else if (value !== undefined) t.objectStore('data').put(value, m.p);
      t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error?.name === 'QuotaExceededError' ? { code: 'quota_exceeded' } : t.error);
    });
  }
  const forget = p => new Promise((ok, no) => { meta.delete(p); const t = idb.transaction(['meta', 'data'], 'readwrite'); t.objectStore('meta').delete(p); t.objectStore('data').delete(p); t.oncomplete = ok; t.onerror = () => no(t.error); });

  /* ---------- Google ---------- */
  async function auth(fresh) {
    if (!fresh && token && token.until > Date.now()) return token.key;
    if (signedOut) throw { code: 'signed_out' };
    let r; try { r = await fetch('/api/token', { method: 'POST' }); } catch { throw { code: 'unavailable' }; }
    if (r.status === 401) { signedOut = true; state(); throw { code: 'signed_out' }; }
    if (!r.ok) throw { code: 'unavailable' };
    const j = await r.json(); token = { key: j.token, until: Date.now() + (j.seconds - 90) * 1000 };
    if (who && who.email !== j.user.email) { localStorage.setItem('marge:who', JSON.stringify(j.user)); location.reload(); throw { code: 'unavailable' }; }
    who = j.user; localStorage.setItem('marge:who', JSON.stringify(who)); return token.key;
  }
  async function google(url, opt = {}, tries = 0, incomplete = false) {
    const key = await auth(); let r;
    try { r = await fetch(url, { ...opt, headers: { ...opt.headers, Authorization: 'Bearer ' + key } }); } catch { throw { code: 'unavailable' }; }
    if (r.ok || (incomplete && r.status === 308)) return r;
    if (r.status === 401 && !tries) { await auth(true); return google(url, opt, 1, incomplete); }
    const text = await r.text().catch(() => '');
    if (/storageQuotaExceeded/.test(text)) throw { code: 'drive_full' };
    if ((r.status === 429 || r.status >= 500 || /[rR]ateLimit/.test(text)) && tries < 5) { await new Promise(ok => setTimeout(ok, 800 * 2 ** tries + Math.random() * 400)); return google(url, opt, tries + 1, incomplete); }
    throw { code: r.status === 404 ? 'missing' : 'unavailable', status: r.status };
  }
  const find = async q => { const all = []; let page = ''; do { const j = await (await google(API + '?' + new URLSearchParams({ q, pageSize: '1000', spaces: 'drive', fields: 'nextPageToken,files(id,modifiedTime,appProperties)', ...(page && { pageToken: page }) }))).json(); all.push(...j.files); page = j.nextPageToken; } while (page); return all; };
  async function home() {
    if (folder) return folder;
    const [f] = await find("appProperties has { key='marge' and value='folder' } and trashed=false");
    return folder = f ? f.id : (await (await google(API + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Marge', mimeType: 'application/vnd.google-apps.folder', appProperties: { marge: 'folder' } }) })).json()).id;
  }
  // The only visible study documents are PDFs. Keep the existing editable files,
  // with their IDs and appProperties intact, in a dedicated subfolder.
  let internal, makingInternal, organizing;
  async function dataFolder() {
    if (internal) return internal;
    return makingInternal ||= (async () => {
      const root = await home(), [f] = await find("'"+root+"' in parents and appProperties has { key='marge' and value='data' } and trashed=false");
      return internal = f ? f.id : (await (await google(API + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Marge data (do not delete)', mimeType: 'application/vnd.google-apps.folder', parents: [root], appProperties: { marge: 'data' } }) })).json()).id;
    })().finally(() => { makingInternal = null; });
  }
  async function organize() {
    return organizing ||= (async () => {
      const root = await home(), data = await dataFolder();
      const files = await find("'"+root+"' in parents and appProperties has { key='marge' and value='file' } and trashed=false");
      await Promise.all([0,1,2].map(async () => { let f; while (f = files.shift()) {
        await google(API + '/' + f.id + '?' + new URLSearchParams({ addParents: data, removeParents: root, fields: 'id' }), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {});
      } }));
    })().finally(() => { organizing = null; });
  }

  // The PDF is a derived, replaceable view rather than Marge's editable database.
  const pdfInfo = async id => {
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('Invalid book ID');
    const files = await find("appProperties has { key='marge' and value='pdf' } and appProperties has { key='book' and value='"+id+"' } and trashed=false");
    return files.sort((a,b) => b.modifiedTime.localeCompare(a.modifiedTime))[0] || null;
  };
  async function publishPdf(id, title, blob, rev, prior) {
    const current = await pdfInfo(id);
    if (current?.appProperties?.rev === rev) return;
    if ((current?.id || '') !== (prior?.id || '') || (current?.modifiedTime || '') !== (prior?.modifiedTime || '')) throw { code: 'pdf_changed' };
    const info = { name: title.replace(/[\\/:*?"<>|]/g, '-') + '.pdf', mimeType: 'application/pdf', appProperties: { marge: 'pdf', book: id, rev }, ...(!current && { parents: [await home()] }) };
    const endpoint = UP + (current ? '/' + current.id : ''), method = current ? 'PATCH' : 'POST';
    // Multipart for little books; resumable direct-to-Drive for large ones.
    if (blob.size > 5 * 1024 * 1024) {
      const start = await google(endpoint + '?uploadType=resumable&fields=id,modifiedTime', { method, headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/pdf', 'X-Upload-Content-Length': String(blob.size) }, body: JSON.stringify(info) });
      const session = start.headers.get('Location');
      if (session && new URL(session).origin === 'https://www.googleapis.com') {
        let offset = 0;
        while (offset < blob.size) {
          const end = Math.min(blob.size, offset + 8 * 1024 * 1024);
          const r = await google(session, { method: 'PUT', headers: { 'Content-Type': 'application/pdf', 'Content-Range': 'bytes '+offset+'-'+(end-1)+'/'+blob.size }, body: blob.slice(offset,end) }, 0, true);
          if (r.ok) return;
          const range = r.headers.get('Range'), next = range ? Number(range.split('-').at(-1)) + 1 : end;
          if (!(next > offset && next <= blob.size)) throw {code:'unavailable'};
          offset = next;
        }
        throw {code:'unavailable'};
      }
      // Some browser environments don't expose the session Location header.
      // No media was sent so a multipart retry cannot lose the previous PDF.
    }
    const mark = 'margepdf'+crypto.randomUUID().replace(/-/g,'');
    const body = new Blob(['--'+mark+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(info)+'\r\n--'+mark+'\r\nContent-Type: application/pdf\r\n\r\n', blob, '\r\n--'+mark+'--']);
    await google(endpoint + '?uploadType=multipart&fields=id,modifiedTime', { method, headers: {'Content-Type':'multipart/related; boundary='+mark}, body });
  }
  async function preparePdf() { await sync(); return !signedOut && !trouble && !waiting().length && !pushing; }
  async function deletePdf(id) {
    const f = await pdfInfo(id); if (f) await google(API+'/'+f.id, { method:'PATCH', headers:{'Content-Type':'application/json'}, body:'{"trashed":true}' });
  }
  const photo = p => p.startsWith('blob/'), p4ink = p => p.includes('/ink/');
  // Notes written on two devices: keep every stroke from both.
  async function merge(m) {
    const theirs = await fetchFile(m), mine = await fromDisk(m.p), had = new Set(mine.s), more = (theirs.s || []).filter(x => !had.has(x));
    if (more.length) { m.dirty = (m.dirty || 0) + 1; await write(m, { ...theirs, ...mine, s: [...mine.s, ...more] }); own.onchange([m.p]); }
  }
  async function send(m) {
    if (m.id && p4ink(m.p)) {
      const now = await google(API + '/' + m.id + '?fields=modifiedTime,trashed').then(r => r.json(), e => { if (e?.code === 'missing') return { trashed: true }; throw e; });
      if (now.trashed) m.id = null; else if (now.modifiedTime !== m.m) { await merge(m); m.m = now.modifiedTime; }
    }
    const rev = m.dirty, value = await fromDisk(m.p), type = photo(m.p) ? 'image/jpeg' : 'application/json', mark = 'marge' + Math.random().toString(36).slice(2);
    const info = { name: m.p.replace(/\//g, ' - ') + (photo(m.p) ? '.jpg' : '.json'), appProperties: { marge: 'file', k: m.p }, ...(!m.id && { parents: [await dataFolder()] }) };
    const body = new Blob([`--${mark}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(info)}\r\n--${mark}\r\nContent-Type: ${type}\r\n\r\n`, photo(m.p) ? value : JSON.stringify(value), `\r\n--${mark}--`]);
    const opt = { headers: { 'Content-Type': 'multipart/related; boundary=' + mark }, body }, q = '?uploadType=multipart&fields=id,modifiedTime';
    try { return { rev, ...await (await google(UP + (m.id ? '/' + m.id : '') + q, { ...opt, method: m.id ? 'PATCH' : 'POST' })).json() }; }
    catch (e) { if (e?.code === 'missing' && m.id) { m.id = null; folder = null; return send(m); } throw e; }
  }
  const fetchFile = async m => { const r = await google(API + '/' + m.id + '?alt=media'); return photo(m.p) ? new Blob([await r.blob()], { type: 'image/jpeg' }) : r.json(); };

  /* ---------- sending: whatever changed goes up, a few at a time ---------- */
  const waiting = () => [...meta.values()].filter(m => m.dirty || m.gone);
  let pushing = null, retry = null, backoff = 0;
  function state() { own.onstate(!waiting().length && !signedOut ? 'ok' : signedOut || trouble || !navigator.onLine ? 'bad' : 'wait'); banner(); }
  function push() {
    clearTimeout(retry); if (pushing) return pushing.again = true;
    pushing = {}; state();
    (async () => {
      try {
        await home(); let list;
        while ((list = waiting()).length) {
          list.sort((a, b) => /^books\/[^/]+$/.test(a.p) - /^books\/[^/]+$/.test(b.p));   // a book's list of pages goes last
          await Promise.all([0, 1, 2, 3].map(async () => { let m; while (m = list.shift()) {
            if (m.gone) { if (m.id) await google(API + '/' + m.id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true, appProperties: { gone: '1' } }) }).catch(e => { if (e?.code !== 'missing') throw e; }); await forget(m.p); }
            else { const f = await send(m); m.id = f.id; m.m = f.modifiedTime; m.sent = Date.now(); if (m.dirty === f.rev) m.dirty = 0; await write(m); }
            state();
          } }));
        }
        trouble = ''; backoff = 0; lastSync = Date.now();
      } catch (e) {
        trouble = e?.code === 'drive_full' ? 'full' : 'offline';
        if (e?.code !== 'signed_out') retry = setTimeout(push, Math.min(60000, 3000 * 2 ** backoff++));
      }
      const again = pushing.again; pushing = null; state(); if (again && !trouble) push();
    })();
  }

  /* ---------- receiving: what changed on another device ---------- */
  const needed = p => /^books\/[^/]+$|^words\/|^state\/|\/ink\//.test(p);      // the rest arrives when a page is opened
  let pulling = null;
  const pull = () => pulling ||= (async () => {
    const remote = new Map(), extra = [], began = Date.now();
    for (const f of await find("appProperties has { key='marge' and value='file' } and trashed=false")) { const k = f.appProperties?.k; if (!k) continue; const was = remote.get(k); if (!was || f.modifiedTime > was.modifiedTime) { if (was) extra.push([k, was]); remote.set(k, f); } else extra.push([k, f]); }
    const changed = [], get = [];
    for (const [p, f] of remote) {
      const m = meta.get(p); if (m?.gone) continue;
      if (!m) { const n = { p, id: f.id, m: f.modifiedTime, dirty: 0, has: false }; meta.set(p, n); await write(n); changed.push(p); if (needed(p)) get.push(n); }
      else if (m.m !== f.modifiedTime && !(m.sent > began)) {
        m.id = f.id; if (m.dirty && p4ink(p)) continue;       // merged just before it is sent
        m.m = f.modifiedTime; changed.push(p);
        if (!m.dirty) { m.has = false; await write(m); if (needed(p)) get.push(m); } else await write(m);
      }
    }
    // Files that vanished from Drive: only follow a deletion made in Marge. Anything else is put back.
    for (const m of [...meta.values()]) {
      if (!m.id || m.gone || remote.has(m.p) || m.sent > Date.now() - 300000) continue;
      const f = await google(API + '/' + m.id + '?fields=trashed,appProperties').then(r => r.json(), e => { if (e?.code === 'missing') return {}; throw e; });
      if (f.appProperties?.gone === '1') { await forget(m.p); changed.push(m.p); }
      else if (f.trashed === false) continue;
      else if (m.has) { m.id = null; m.dirty = (m.dirty || 0) + 1; folder = null; await write(m); }
    }
    for (const [, f] of extra) await google(API + '/' + f.id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"trashed":true}' }).catch(() => {});
    await Promise.all([0, 1, 2, 3].map(async () => { let m; while (m = get.shift()) { const v = await fetchFile(m); if (!m.dirty) { m.has = true; await write(m, v); } } }));
    lastSync = Date.now(); trouble = ''; return changed;
  })().finally(() => { pulling = null; });
  async function sync() { try { const c = await pull(); if (c.length) await own.onchange(c); } catch (e) { if (e?.code !== 'signed_out') trouble = 'offline'; } state(); if (waiting().length) push(); }

  /* ---------- what the app uses ---------- */
  async function read(p) {
    const m = meta.get(p); if (!m || m.gone) return undefined; if (m.has) { const v = await fromDisk(p); if (v !== undefined) return v; if (!m.id) return undefined; }
    const v = await fetchFile(m); if (!m.dirty) { m.has = true; await write(m, v); } return v;
  }
  async function save(p, v) { const m = meta.get(p) || { p, dirty: 0 }; m.dirty = (m.dirty || 0) + 1; m.gone = 0; m.has = true; meta.set(p, m); await write(m, v); state(); clearTimeout(save.t); save.t = setTimeout(push, 700); }
  async function drop(p) { const m = meta.get(p); if (!m) return; if (!m.id && !pushing) return forget(p); m.gone = 1; m.dirty = 0; m.has = false; await write(m, null); state(); clearTimeout(save.t); save.t = setTimeout(push, 700); }
  const snap = (id, v) => ({ id, exists: v !== undefined, data: () => v, metadata: { fromCache: false } });
  const doc = p => ({ id: p.split('/').pop(), get: async () => snap(p.split('/').pop(), await read(p)), set: v => save(p, JSON.parse(JSON.stringify(v))), delete: () => drop(p) });
  const db = { doc, collection: c => ({ get: async () => { const names = [...meta.values()].filter(m => !m.gone && m.p.startsWith(c + '/') && !m.p.slice(c.length + 1).includes('/')).map(m => m.p), docs = []; for (const p of names) { const v = await read(p); if (v !== undefined) docs.push(snap(p.split('/').pop(), v)); } return { docs }; }, add: v => { const p = c + '/' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); return save(p, v).then(() => doc(p)); } }) };
  const urls = new Map();
  const assets = {
    upload: async blob => { const id = crypto.randomUUID(); await save('blob/' + id, blob); return { id }; },
    delete: id => { urls.delete(id); return drop('blob/' + id); }, list: async () => ({ assets: [], usage: null })
  };
  async function url(id) {
    if (urls.has(id)) { const u = urls.get(id); urls.delete(id); urls.set(id, u); return u; }
    const b = await read('blob/' + id); if (!b) throw new Error('missing'); const u = URL.createObjectURL(b); urls.set(id, u);
    if (urls.size > 40) { const [k, old] = urls.entries().next().value; urls.delete(k); URL.revokeObjectURL(old); } return u;
  }
  const downloads = { save: async ({ filename, data }) => { const file = new File([data], filename, { type: data.type }); if (/iPad|iPhone|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [file] })) { try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') throw { code: 'declined' }; } } const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } };
  const user = { me: async () => ({ name: who.name || who.email, avatarUrl: who.picture || 'icon-192.png', isOwner: true }) };

  async function translate(text, to, signal) {
    let r; try { r = await fetch('/api/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, to: to === 'Persian' ? 'fa' : 'en' }), signal }); } catch { throw { message: 'You’re offline. Translation needs a connection.' }; }
    const j = await r.json().catch(() => ({})); if (r.status === 401) { signedOut = true; state(); throw { message: 'Sign in again to translate.' }; } if (!r.ok || !j.text) throw { message: j.error || 'The translator isn’t answering. Try again in a moment.' }; return j.text;
  }

  /* ---------- account ---------- */
  const when = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const count = () => { const n = waiting().length; return n + (n === 1 ? ' change is' : ' changes are'); };
  function explain(tell) {
    if (waiting().length) push(); else sync();
    if (signedOut) return tell('Sign in again', (waiting().length ? count() + ' saved on this device and will go to Google Drive once you sign in. ' : '') + 'Use the Sign in button at the bottom of the screen.');
    if (trouble === 'full') return tell('Your Google Drive is full', count() + ' saved on this device but can’t be copied to Drive. Free some space there and Marge will carry on by itself.');
    if (waiting().length) return tell('Saved on this device', count() + ' still on the way to your Google Drive. You can keep writing.');
    return tell('All notes are saved', 'They’re on this device and in the Marge folder in your Google Drive (' + who.email + ').' + (lastSync ? ' Last checked at ' + when(lastSync) + '.' : ''));
  }
  async function account(ask, tell, app) {
    const box = document.createElement('div'), button = (text, fn, red) => { const b = document.createElement('button'); b.className = 'sec' + (red ? ' red' : ''); b.textContent = text; b.style.cssText = 'width:100%;margin-top:10px'; b.onclick = () => { const d = document.getElementById('ask'); d.addEventListener('close', () => fn(), { once: true }); d.close(''); }; box.append(b); };
    button('Back up everything to a file', app.backup);
    const leave = async forget => {
      const n = waiting().length; if (!await ask({ title: forget ? 'Disconnect Google Drive?' : 'Log out?', yes: forget ? 'Disconnect' : 'Log out', danger: forget || n > 0, text: n ? count() + ' not in Google Drive yet and will be lost. Connect to the internet and wait for the green cloud first.' : 'Your books stay in the Marge folder in your Google Drive. The copies on this device are removed.' + (forget ? ' Marge loses access to your Drive and you’re logged out everywhere. Come back any time by signing in again.' : '') })) return;
      const r = await fetch('/api/logout' + (forget ? '?forget' : ''), { method: 'POST' }).catch(() => null);
      if (!r?.ok) return tell(forget ? 'Not disconnected yet' : 'Still logged in', r ? 'Google didn’t answer. Try again in a moment.' : 'You’re offline. Connect to the internet and try again.');
      idb.close(); indexedDB.deleteDatabase(dbName()); for (const k of Object.keys(localStorage)) if (k.startsWith('ink:') || k === 'marge:who' || k === 'places') localStorage.removeItem(k); location.reload();
    };
    button('Log out', () => leave(false)); button('Disconnect Google Drive', () => leave(true), true);
    return ask({ title: who.name || who.email, no: '', body: box, text: 'Signed in with Google as ' + who.email + '. Your books are kept in the Marge folder in your Google Drive.' });
  }
  function banner() {
    let b = document.getElementById('again'); if (!signedOut || !who) return b?.remove(); if (b) return;
    b = document.createElement('a'); b.id = 'again'; b.href = '/api/login'; b.className = 'g'; b.textContent = 'Sign in again to keep syncing with Google Drive'; document.body.append(b);
  }
  const WHY = { email: 'Marge isn’t open to that Google account yet. Try another one, or ask the person who runs it.', drive: 'Marge needs the Google Drive box ticked, so it can keep your notes there. It can only see files it makes itself.', setup: 'The app isn’t fully set up yet. Check the settings in Vercel.', state: 'That took too long. Please try again.' };
  function gate() {
    const e = new URLSearchParams(location.search).get('e'); document.documentElement.className = 'out';
    if (e) document.getElementById('why').textContent = WHY[e] || 'Signing in didn’t work. Please try again.'; if (location.search) history.replaceState(null, '', '/');
  }

  const ready = (async () => {
    if (!who) { try { await auth(); } catch (e) { gate(); return new Promise(() => {}); } }
    document.documentElement.className = 'in'; if (location.search) history.replaceState(null, '', '/');
    await openLocal(); const first = !meta.size; if (first) await pull().catch(() => {}); else setTimeout(sync, 300);
    if (first && waiting().length) push(); state();
    addEventListener('online', sync); addEventListener('offline', state); document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); else if (waiting().length) push(); });
    setInterval(() => { if (!document.hidden && !pushing) sync(); }, 120000);
  })();
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  return Object.assign(own, { use: async n => { await ready; return { db, assets, downloads, user }[n] || null; }, url, translate, explain, account, preparePdf, pdfInfo, publishPdf, organize, deletePdf });
})();
