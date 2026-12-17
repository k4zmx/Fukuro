// Study sources, main process side. Lists a course site, a public Drive folder, a Google Classroom course or a
// Telegram chat, downloads the PDFs the renderer hasn't seen yet into Study\<Module>, and says which chapter and
// slot each one belongs to when the source knows it. Logins (Google, Telegram) stay on this PC, encrypted.
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const { net, shell, safeStorage } = require('electron');

module.exports = function setupSources({ ipcMain, studyRoot, userData, cleanName, getWin }) {
  const credFile = path.join(userData, 'sources.json');
  const creds = (() => { try { return JSON.parse(fs.readFileSync(credFile, 'utf8')); } catch { return {}; } })();
  const saveCreds = () => fs.writeFileSync(credFile, JSON.stringify(creds, null, 1));
  const seal = s => safeStorage.isEncryptionAvailable() ? 'enc:' + safeStorage.encryptString(s).toString('base64') : s;
  const open = s => !s ? '' : s.startsWith('enc:') ? safeStorage.decryptString(Buffer.from(s.slice(4), 'base64')) : s;

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36';
  async function get(url, opts = {}){
    const r = await net.fetch(url, { headers: { 'User-Agent': UA, ...(opts.headers || {}) }, method: opts.method || 'GET', body: opts.body });
    if (!r.ok) { const e = new Error(`${r.status} ${r.statusText}`); e.status = r.status; e.body = await r.text().catch(() => ''); throw e; }
    return r;
  }
  const text = async (url, o) => (await get(url, o)).text();
  const json = async (url, o) => (await get(url, o)).json();
  const buf = async (url, o) => Buffer.from(await (await get(url, o)).arrayBuffer());
  const fixName = n => { n = n.normalize('NFC'); return /\u00C3[\u0080-\u00BF]/.test(n) ? Buffer.from(n, 'latin1').toString('utf8') : n; };
  const isPDF = b => b.length > 4 && b.subarray(0, 5).toString() === '%PDF-';
  const unHTML = s => s.replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));

  function save(folder, name, data){
    const dir = path.join(studyRoot, cleanName(folder) || 'Other');
    fs.mkdirSync(dir, { recursive: true });
    const ext = '.pdf', base = cleanName(name.replace(/\.pdf$/i, '')).slice(0, 100);
    let file = base + ext, n = 2;
    while (fs.existsSync(path.join(dir, file))) file = `${base} ${n++}${ext}`;
    fs.writeFileSync(path.join(dir, file), data);
    return path.relative(studyRoot, path.join(dir, file));
  }

  /* ---------- course site: encrypted items + unlock.txt (like the ALGO3 site), or any page with PDF links ---------- */
  const b64u = s => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  async function syncSite(src, folder, seen){
    const html = await text(src.url), base = new URL('.', src.url.endsWith('/') ? src.url : src.url + (/\.[a-z0-9]+$/i.test(new URL(src.url).pathname) ? '' : '/')).href;
    const items = html.match(/const ITEMS\s*=\s*(\[[\s\S]*?\]);/);
    const added = [], locked = [];
    if (items) {
      const list = JSON.parse(items[1]), chapters = JSON.parse(html.match(/const CHAPTERS\s*=\s*(\[[\s\S]*?\]);/)?.[1] || '[]');
      const keys = {};
      (await text(new URL('unlock.txt?t=' + Date.now(), base).href).catch(() => '')).split(/\r?\n/).forEach(l => {
        const m = l.trim().match(/^([a-z]+-\d+)\s*=\s*(\S+)$/i); if (m) keys[m[1].toLowerCase()] = m[2];
      });
      for (const it of list) {
        const key = 'site:' + it.id, kind = { course: 'lec', td: 'td', sol: 'sol' }[it.kind] || 'more';
        const title = chapters.find(c => c.n === it.ch)?.title || '';
        if (!keys[it.id]) { locked.push({ ch: it.ch, kind, name: it.name, title }); continue; }
        if (seen.includes(key)) continue;
        try {
          const k = await crypto.webcrypto.subtle.importKey('raw', b64u(keys[it.id]), 'AES-GCM', false, ['decrypt']);
          const enc = await buf(new URL(it.file, base).href);
          const pdf = Buffer.from(await crypto.webcrypto.subtle.decrypt({ name: 'AES-GCM', iv: enc.subarray(0, 12) }, k, enc.subarray(12)));
          added.push({ key, rel: save(folder, it.name, pdf), name: it.name.replace(/\.pdf$/i, ''), ch: it.ch, kind, title });
        } catch { locked.push({ ch: it.ch, kind, name: it.name, title }); }
      }
      return { added, locked, chapters };
    }
    const links = [...new Set([...html.matchAll(/href\s*=\s*["']([^"'#]+?\.pdf(?:\?[^"'#]*)?)["']/gi)].map(m => new URL(unHTML(m[1]), src.url).href))];
    for (const url of links) {
      const key = 'url:' + url; if (seen.includes(key)) continue;
      const data = await buf(url).catch(() => null); if (!data || !isPDF(data)) continue;
      const name = decodeURIComponent(new URL(url).pathname.split('/').pop()).replace(/\.pdf$/i, '');
      added.push({ key, rel: save(folder, name, data), name });
    }
    return { added, locked };
  }

  /* ---------- public Google Drive folder (embedded view: no login, no API key), one level of sub-folders ---------- */
  async function listDrive(id, hint = '', depth = 0){
    const html = await text(`https://drive.google.com/embeddedfolderview?id=${id}`), out = [];
    for (const m of html.matchAll(/id="entry-([^"]+)"[\s\S]*?<a href="([^"]+)"[\s\S]*?class="flip-entry-title">([^<]+)</g)) {
      const name = unHTML(m[3]).trim();
      if (m[2].includes('/folders/')) { if (depth < 2) out.push(...await listDrive(m[1], (hint + ' ' + name).trim(), depth + 1)); }
      else out.push({ id: m[1], name, hint });
    }
    return out;
  }
  async function syncDrive(src, folder, seen){
    const id = src.url.match(/folders\/([\w-]+)/)?.[1] || src.url.match(/[?&]id=([\w-]+)/)?.[1];
    if (!id) throw new Error('Not a Drive folder link');
    const added = [];
    for (const f of await listDrive(id)) {
      const key = 'drive:' + f.id; if (seen.includes(key) || !/\.pdf$/i.test(f.name)) continue;
      let data = await buf(`https://drive.google.com/uc?export=download&id=${f.id}`);
      if (!isPDF(data)) data = await buf(`https://drive.usercontent.google.com/download?id=${f.id}&export=download&confirm=t`);
      if (!isPDF(data)) continue;
      const name = f.name.replace(/\.pdf$/i, '');
      added.push({ key, rel: save(folder, name, data), name, hint: f.hint });
    }
    return { added, locked: [] };
  }

  /* ---------- Google Classroom: your own OAuth client (Desktop app), loopback sign-in with PKCE ---------- */
  const G_SCOPES = ['classroom.courses.readonly', 'classroom.courseworkmaterials.readonly', 'classroom.coursework.me.readonly',
    'classroom.announcements.readonly', 'classroom.topics.readonly', 'drive.readonly'].map(s => 'https://www.googleapis.com/auth/' + s).join(' ');
  let gAccess = null;
  async function googleConnect(clientJson){
    // no JSON = reconnect with the client saved last time (testing-mode Google logins expire after a week)
    const j = clientJson ? JSON.parse(clientJson) : { client_id: creds.google?.clientId, client_secret: open(creds.google?.clientSecret) }, c = j.installed || j.web || j;
    if (!c.client_id || !c.client_secret) throw new Error('This file has no client_id / client_secret');
    const verifier = crypto.randomBytes(32).toString('base64url'), challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const code = await new Promise((resolve, reject) => {
      const srv = http.createServer((req, res) => {
        const u = new URL(req.url, 'http://127.0.0.1'), c2 = u.searchParams.get('code'), err = u.searchParams.get('error');
        if (!c2 && !err) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<body style="font:16px system-ui;padding:40px">${err ? 'Sign-in cancelled.' : 'Connected. You can close this tab and go back to Fukurō.'}</body>`);
        srv.close(); clearTimeout(tm); err ? reject(new Error(err)) : resolve({ code: c2, port: srv.port });
      });
      const tm = setTimeout(() => { srv.close(); reject(new Error('Sign-in timed out')); }, 5 * 60000);
      srv.listen(0, '127.0.0.1', () => {
        srv.port = srv.address().port;
        shell.openExternal('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: c.client_id, redirect_uri: `http://127.0.0.1:${srv.port}`,
          response_type: 'code', scope: G_SCOPES, code_challenge: challenge, code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent' }));
      });
    });
    const t = await json('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code: code.code, client_id: c.client_id, client_secret: c.client_secret, redirect_uri: `http://127.0.0.1:${code.port}`, grant_type: 'authorization_code', code_verifier: verifier }).toString() });
    if (!t.refresh_token) throw new Error('Google gave no refresh token, try again');
    creds.google = { clientId: c.client_id, clientSecret: seal(c.client_secret), refresh: seal(t.refresh_token) };
    gAccess = { token: t.access_token, exp: Date.now() + (t.expires_in - 60) * 1000 };
    saveCreds();
    return true;
  }
  async function gToken(){
    if (gAccess && gAccess.exp > Date.now()) return gAccess.token;
    const g = creds.google; if (!g?.refresh) throw new Error('Connect Google in Settings › Study sources');
    try {
      const t = await json('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: g.clientId, client_secret: open(g.clientSecret), refresh_token: open(g.refresh), grant_type: 'refresh_token' }).toString() });
      gAccess = { token: t.access_token, exp: Date.now() + (t.expires_in - 60) * 1000 };
      // a key written by a setup script arrives plain: seal it once Electron can
      if (!g.refresh.startsWith('enc:') && safeStorage.isEncryptionAvailable()) { g.refresh = seal(g.refresh); g.clientSecret = seal(open(g.clientSecret)); saveCreds(); }
      return gAccess.token;
    } catch (e) { if (/invalid_grant/.test(e.body || '')) { delete g.refresh; saveCreds(); throw new Error('Google sign-in expired · reconnect in Settings › Study sources'); } throw e; }
  }
  const gGet = async (url, raw) => { const r = await get(url, { headers: { Authorization: 'Bearer ' + await gToken() } }); return raw ? Buffer.from(await r.arrayBuffer()) : r.json(); };
  async function gAll(url, field){
    const out = []; let page = '';
    do { const r = await gGet(url + (url.includes('?') ? '&' : '?') + 'pageSize=100' + (page ? '&pageToken=' + page : '')); out.push(...(r[field] || [])); page = r.nextPageToken; } while (page);
    return out;
  }
  async function syncClassroom(src, folder, seen){
    const course = src.course || Buffer.from(src.url.match(/\/c\/([\w-]+)/)?.[1] || '', 'base64').toString();
    if (!/^\d+$/.test(course)) throw new Error('Not a Classroom course link');
    const C = `https://classroom.googleapis.com/v1/courses/${course}`, safe = p => p.catch(e => { if (e.status === 403 || e.status === 404) return []; throw e; });
    const [topics, mats, work, ann] = await Promise.all([safe(gAll(C + '/topics', 'topic')), safe(gAll(C + '/courseWorkMaterials', 'courseWorkMaterial')),
      safe(gAll(C + '/courseWork', 'courseWork')), safe(gAll(C + '/announcements', 'announcements'))]);
    const topicName = Object.fromEntries(topics.map(t => [t.topicId, t.name])), added = [];
    for (const post of [...mats, ...work, ...ann].sort((a, b) => (a.creationTime || '').localeCompare(b.creationTime || ''))) {
      for (const m of post.materials || []) {
        const f = m.driveFile?.driveFile; if (!f) continue;
        const key = 'gc:' + f.id; if (seen.includes(key)) continue;
        const meta = await gGet(`https://www.googleapis.com/drive/v3/files/${f.id}?fields=name,mimeType`).catch(() => null); if (!meta) continue;
        let data = null;
        if (meta.mimeType === 'application/pdf') data = await gGet(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`, true);
        else if (/google-apps\.(document|presentation)/.test(meta.mimeType)) data = await gGet(`https://www.googleapis.com/drive/v3/files/${f.id}/export?mimeType=application/pdf`, true);
        if (!data || !isPDF(data)) continue;
        const name = meta.name.replace(/\.pdf$/i, '');
        added.push({ key, rel: save(folder, name, data), name, hint: [topicName[post.topicId], post.title, (post.text || '').slice(0, 80)].filter(Boolean).join(' · ') });
      }
    }
    return { added, locked: [] };
  }

  /* ---------- Telegram: your own account through the official API (api_id from my.telegram.org) ---------- */
  let tg = null, tgAsk = null;
  const tgLib = () => require('telegram');
  async function tgClient(){
    if (tg && tg.connected) return tg;
    const t = creds.telegram; if (!t?.session) throw new Error('Connect Telegram in Settings › Study sources');
    const { TelegramClient, sessions } = tgLib();
    tg = new TelegramClient(new sessions.StringSession(open(t.session)), +t.apiId, open(t.apiHash), { connectionRetries: 3 });
    tg.setLogLevel('none');
    await tg.connect();
    if (!await tg.checkAuthorization()) { tg = null; throw new Error('Telegram signed out · reconnect in Settings › Study sources'); }
    if (!t.session.startsWith('enc:') && safeStorage.isEncryptionAvailable()) { t.session = seal(t.session); t.apiHash = seal(open(t.apiHash)); saveCreds(); }
    await tg.getDialogs({ limit: 200 });   // fills the entity cache so numeric chat ids resolve
    return tg;
  }
  const ask = kind => new Promise(res => { tgAsk = res; getWin()?.webContents.send('tg:ask', kind); });
  async function tgLogin(apiId, apiHash, phone){
    const { TelegramClient, sessions } = tgLib();
    const c = new TelegramClient(new sessions.StringSession(''), +apiId, apiHash, { connectionRetries: 3 });
    c.setLogLevel('none');
    let fail = null;
    await c.start({ phoneNumber: phone, phoneCode: () => ask('code'), password: () => ask('password'), onError: async e => { fail = e; return true; } });
    if (fail || !await c.checkAuthorization()) { await c.disconnect().catch(() => {}); throw fail || new Error('Telegram login failed'); }
    const me = await c.getMe();
    creds.telegram = { apiId: String(apiId), apiHash: seal(apiHash), session: seal(c.session.save()), name: [me.firstName, me.lastName].filter(Boolean).join(' ') };
    saveCreds(); tg = c; await c.getDialogs({ limit: 200 });
    return creds.telegram.name;
  }
  const yearStart = () => { const d = new Date(), y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1; return new Date(y, 8, 1).getTime(); };
  async function syncTelegram(src, folder, seen){
    const c = await tgClient(), { Api } = tgLib(), since = src.since || yearStart(), added = [];
    for await (const msg of c.iterMessages(Number(src.peer), { filter: new Api.InputMessagesFilterDocument(), ...(src.topic ? { replyTo: Number(src.topic) } : {}) })) {
      if (msg.date * 1000 < since) break;
      const doc = msg.document; if (!doc || doc.mimeType !== 'application/pdf') continue;
      const key = `tg:${src.peer}:${msg.id}`; if (seen.includes(key)) continue;
      const fname = doc.attributes.find(a => a.className === 'DocumentAttributeFilename')?.fileName || `Telegram ${msg.id}.pdf`;
      if (src.match && !new RegExp(src.match, 'i').test(fname + ' ' + (msg.message || ''))) continue;
      const data = await c.downloadMedia(msg); if (!data || !isPDF(data)) continue;
      const name = fixName(fname).replace(/\.pdf$/i, '');
      added.push({ key, rel: save(folder, name, data), name, hint: (msg.message || '').slice(0, 120), date: msg.date * 1000 });
    }
    return { added: added.reverse(), locked: [] };
  }

  /* ---------- IPC ---------- */
  ipcMain.handle('src:status', () => ({ google: !!creds.google?.refresh, googleClient: !!creds.google?.clientId, telegram: creds.telegram?.session ? creds.telegram.name || 'connected' : '' }));
  ipcMain.handle('src:sync', async (_, src, folder, seen) => {
    try {
      const fn = { site: syncSite, drive: syncDrive, classroom: syncClassroom, telegram: syncTelegram }[src.type];
      if (!fn) throw new Error('Unknown source');
      return await fn(src, folder, seen || []);
    } catch (e) { return { error: e.message || String(e) }; }
  });
  ipcMain.handle('google:connect', async (_, clientJson) => { try { return { ok: await googleConnect(clientJson) }; } catch (e) { return { error: e.message }; } });
  ipcMain.handle('google:disconnect', () => { if (creds.google) delete creds.google.refresh; gAccess = null; saveCreds(); return true; });
  ipcMain.handle('tg:login', async (_, apiId, apiHash, phone) => { try { return { name: await tgLogin(apiId, apiHash, phone) }; } catch (e) { return { error: e.errorMessage || e.message }; } });
  ipcMain.on('tg:answer', (_, v) => { const r = tgAsk; tgAsk = null; r?.(v); });
  ipcMain.handle('tg:logout', async () => { try { (await tgClient()).invoke(new (tgLib().Api.auth.LogOut)()); } catch {} tg = null; delete creds.telegram; saveCreds(); return true; });
  ipcMain.handle('tg:chats', async () => {
    try {
      const c = await tgClient(), ds = await c.getDialogs({ limit: 300 });
      return ds.filter(d => d.isGroup || d.isChannel).map(d => ({ id: d.id.toString(), title: d.title || d.name, forum: !!d.entity?.forum }));
    } catch (e) { return { error: e.message }; }
  });
  ipcMain.handle('tg:topics', async (_, peer) => {
    try {
      const c = await tgClient(), { Api } = tgLib();
      const r = await c.invoke(new Api.channels.GetForumTopics({ channel: await c.getInputEntity(Number(peer)), offsetDate: 0, offsetId: 0, offsetTopic: 0, limit: 100 }));
      return r.topics.filter(t => t.title).map(t => ({ id: t.id, title: t.title }));
    } catch (e) { return { error: e.message }; }
  });
};
