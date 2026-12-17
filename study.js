// Study hub: modules (your timetable subjects, or added by hand) > chapters > Lecture, TD and Solution PDFs, plus
// extra files. PDFs are copied into Documents\Fukurō\Study\<Module>, by hand or from a module's sources (a course
// site, a public Drive folder, Google Classroom, a Telegram chat; see sources.js). The reader is PDF.js
// (vendor/pdfjs) so the page you were on is kept, and a plain note per chapter sits next to it (Notes/Study).
const STU = {data: store.get('study', {mods: [], last: null, noteOpen: true}), mod: null, ch: null, kind: 'lec', pdf: null, task: null, viewer: null,
  zoom: null, saveTm: 0, noteTm: 0, gen: 0, status: {google: false, telegram: ''}, syncing: false};
const saveStudy = () => store.set('study', STU.data);
const saveStudySoon = () => { clearTimeout(STU.saveTm); STU.saveTm = setTimeout(saveStudy, 800); };
const STI = {
  back:svg('<path d="m14.5 6-6 6 6 6"/>', 16), plus:svg('<path d="M12 5v14M5 12h14"/>', 15), more:svg('<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>', 16),
  check:svg('<path d="m5.5 12.5 4 4 9-9.5"/>', 12), folder:svg('<path d="M3.5 6.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>', 15),
  upload:svg('<path d="M12 16V4M7 8.5l5-5 5 5M5 20h14"/>', 15), play:svg('<path d="M8 5.5v13l10.5-6.5z"/>', 15),
  note:svg('<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8h5M9 12.5h6M9 16h4"/>', 15),
  minus:svg('<path d="M5 12h14"/>', 15), fit:svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 15),
  prev:svg('<path d="m14.5 6-6 6 6 6"/>', 15), next:svg('<path d="m9.5 6 6 6-6 6"/>', 15),
  lock:svg('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>', 12),
  sync:svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4.5V11h-6.5"/>', 15), link:svg('<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>', 15),
  file:svg('<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8h5"/>', 12),
};
const KIND_NAME = {lec:'Lecture', td:'TD', sol:'Solution'};
const SLOTS = ['lec', 'td', 'sol'];
const SRC_TYPE = {site:'Website', drive:'Google Drive', classroom:'Google Classroom', telegram:'Telegram'};
const STU_COLORS = ['#2b4b7e', '#2f7f86', '#6f8a3a', '#a0522d', '#7a4a8c', '#b0803a'];

/* ---------- data ---------- */
function studyMods(){
  const d = STU.data; let changed = false;
  Object.entries(SUBJ).forEach(([code, s]) => { if (!d.mods.some(m => m.code === code)) { d.mods.push({id:uid('sm'), code, name:s.name || code, chapters:[]}); changed = true; } });
  if (changed) saveStudy();
  return d.mods.filter(m => !m.hidden);
}
const modOf = id => STU.data.mods.find(m => m.id === id);
const chOf = (m, id) => m?.chapters.find(c => c.id === id);
const modShort = m => m.short || m.code || m.name;
const modColor = m => SUBJ[m.code]?.c || m.c || STU_COLORS[STU.data.mods.indexOf(m) % STU_COLORS.length];
const chName = c => c.n === 0 ? (c.title || 'General') : c.title ? `Ch. ${c.n} · ${c.title}` : `Chapter ${c.n}`;
const newCh = (m, n, title = '') => { const c = {id:uid('ch'), n, title, lec:null, td:null, sol:null, more:[]}; m.chapters.push(c); return c; };
const nextN = m => m.chapters.reduce((a, c) => Math.max(a, c.n), 0) + 1;
// a slot is lec / td / sol, or "m<i>" for the i-th extra file
const extra = (c, k) => k[0] === 'm' ? (c.more || [])[+k.slice(1)] : null;
const fileOf = (c, k) => k[0] === 'm' ? extra(c, k)?.rel : c[k];
const pageOf = (c, k) => (k[0] === 'm' ? extra(c, k)?.page : c[k + 'Page']) || 1;
const setPage = (c, k, p) => { if (k[0] === 'm') { if (extra(c, k)) extra(c, k).page = p; } else c[k + 'Page'] = p; };
const kindName = (c, k) => k[0] === 'm' ? (extra(c, k)?.name || 'Extra') : KIND_NAME[k];
const lockedOf = (m, c, k) => (m.locked || []).find(x => x.ch === c.n && x.kind === k);
const newCount = m => m.chapters.reduce((a, c) => a + SLOTS.filter(k => c[k] && c[k + 'New']).length + (c.more || []).filter(x => x.isNew).length, 0);
function modProgress(m){
  let all = 0, done = 0;
  m.chapters.forEach(c => ['lec', 'td'].forEach(k => { if (c[k]) { all++; if (c[k + 'Done']) done++; } }));
  return {all, done, pct:all ? Math.round(done / all * 100) : 0};
}

// "Chapitre 2 - Les arbres.pdf" -> lec 2 "Les arbres" · "TD3_ALGO" -> td 3 · "ChapIII_2024" -> lec 3 · "TD1 - solution" -> sol 1
const TD_WORDS = /(?:^|[^a-z])(td|tp|s(?:e|\W{1,2})?ries?|exos?|exercices?|exercises?|worksheets?|sheets?|fiches?)(?![a-z])/i;
const SOL_WORDS = /(?:^|[^a-z])(sol|solutions?|corrig[eé]s?|corrections?)(?![a-z])/i;
const EXTRA_WORDS = /(?:^|[^a-z])(compl[eé]ments?|compl[eé]mentaires?|suppl[eé]ments?|bonus|extras?|additional|complets?|compl[eè]tes?|polycopi[eé]s?|r[eé]sum[eé]s?|quiz(?:z?es)?|r[eé]ponses?|formulaires?)(?![a-z])/i;
const ROMAN = {i:1, ii:2, iii:3, iv:4, v:5, vi:6, vii:7, viii:8, ix:9, x:10, xi:11, xii:12};
function parseFile(name, m){
  name = name.replace(/(^|[^a-z])ex(?:o|ercices?)?\s*\d+(?:\s*[_,&-]\s*\d+)*/gi, '$1 ');
  const kind = SOL_WORDS.test(name) ? 'sol' : EXTRA_WORDS.test(name) ? 'more' : TD_WORDS.test(name) ? 'td' : 'lec';
  const hit = name.match(/(?:chap(?:itre|ter)?|ch|cours|lecture|td|tp|s(?:e|\W{1,2})?rie|part(?:ie)?|exo)\s*[-_#.°n]*\s*(?:0*(\d{1,2})(?!\d)|([ivx]{1,4})(?![a-z]))/i)
    || (kind === 'lec' ? name.match(/(?:^|[^\dxX])0*(\d{1,2})(?!\d)/) : null);   // a bare number names a lecture's chapter, never a TD's or a solution's
  const n = hit ? (hit[1] ? +hit[1] : ROMAN[(hit[2] || '').toLowerCase()] ?? null) : null;
  let title = (hit ? name.replace(hit[0], ' ') : name).replace(/[_]+/g, ' ');
  if (!/[à-ÿ]/i.test(title)) title = title.replace(/([a-z])-(?=[a-z])/g, '$1é');
  title = title.replace(/\(\d+\)/g, ' ');
  [m.code, m.name, m.short].filter(Boolean).forEach(w => { title = title.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), ' '); });
  [TD_WORDS, SOL_WORDS, EXTRA_WORDS].forEach(r => { title = title.replace(new RegExp(r.source, 'ig'), ' '); });
  title = title.replace(/\b(chap(itre|ter)?|cours|lecture|ch|archi?t?|(19|20)\d\d|english|anglais|fran[cç]ais|french)\b\.?/ig, ' ')
    .replace(/[-–—_.:()[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (title.length < 3 || /^\d+$/.test(title)) title = '';
  return {kind, n, title};
}
const sameName = n => n.toLowerCase().replace(/\.pdf$/, '').replace(/\s\d+$|\(\d+\)/g, '').replace(/[^a-z0-9]+/g, '');
const namesIn = m => new Set(m.chapters.flatMap(c => [...SLOTS.map(k => c[k]), ...(c.more || []).map(x => x.rel)]).filter(Boolean).map(r => sameName(r.split(/[\\/]/).pop())));
// one file into its chapter: the source's own chapter if it has one, else the file name, else the post around it
function placeFile(m, f, fromSource){
  let p = f.ch ? {kind:f.kind || 'lec', n:f.ch, title:f.title || ''} : parseFile(f.name, m);
  if (!f.ch && f.hint) { const h = parseFile(f.hint, m); if (p.n == null) p.n = h.n; if (p.kind === 'lec' && h.kind !== 'lec' && !TD_WORDS.test(f.name)) p.kind = h.kind; }
  // no chapter number (a complete course, a bibliography, an odd TD): the General chapter, as an extra you can move
  if (p.n == null) p = {...p, n:0, kind:'more', title:''};
  let c = p.n != null ? m.chapters.find(x => x.n === p.n) : null;
  if (!c) c = newCh(m, p.n);
  c.more = c.more || [];
  const slot = p.kind !== 'more' && !c[p.kind];
  if (!slot) c.more.push({rel:f.rel, name:f.name.slice(0, 40), isNew:fromSource});
  else { c[p.kind] = f.rel; if (fromSource) c[p.kind + 'New'] = true; }
  if (f.ch && f.title) c.title = f.title;
  else if (p.title && slot && p.kind === 'lec' && !c.titleSet) c.title = p.title;   // only the chapter's own lecture names it
}

async function importPDFs(m, paths, slot){
  if (!paths.length) return;
  const files = await desk.study.import(m.code || m.name, paths);
  if (!files.length) return toast('Only PDF files can be added');
  files.forEach(f => {
    if (slot) { const c = chOf(m, slot.ch); if (c[slot.kind]) desk.study.trash(c[slot.kind]); c[slot.kind] = f.rel; c[slot.kind + 'Page'] = 1; slot = null; return; }
    placeFile(m, f, false);
  });
  m.chapters.sort((a, b) => a.n - b.n);
  await autoTitles(m);
  saveStudy(); MODS.study.render();
  toast(`${files.length} PDF${files.length > 1 ? 's' : ''} added to ${esc(m.name)}${files.length > 1 ? ' · right-click a file to move it' : ''}`);
}

/* ---------- sources: check for new PDFs ---------- */
function detectSource(link){
  const u = link.trim();
  if (/drive\.google\.com\/(drive\/)?(u\/\d+\/)?folders\/|drive\.google\.com\/.*[?&]id=/.test(u)) return {type:'drive', url:u};
  if (/classroom\.google\.com\/(u\/\d+\/)?c\//.test(u)) return {type:'classroom', url:u};
  if (/t\.me\/|telegram\.(org|me)/.test(u)) return {type:'telegram', url:u, hint:(u.match(/#(-?\d+)/) || u.match(/t\.me\/c\/(\d+)/) || [])[1]};
  if (/^https?:\/\//.test(u)) return {type:'site', url:u};
  return null;
}
// a chapter with no title gets it from its lecture's first page ("Chapter III: Management of Memory…")
async function autoTitles(m){
  for (const c of m.chapters.filter(x => !x.title && x.lec)) {
    try {
      const {lib} = await pdfLib(), task = lib.getDocument({data:await desk.study.read(c.lec)}), doc = await task.promise;
      const items = (await (await doc.getPage(1)).getTextContent()).items.map(i => i.str).filter(s => s.trim());
      task.destroy();
      const text = items.slice(0, 60).join(' ').replace(/\s+/g, ' ');
      const t = text.match(/chap(?:itre|ter)\s*(?:\d{1,2}|[ivx]{1,4})\s*[:.–—-]\s*(.{4,120}?)(?=\s+(?:\d\.\s|1\s|I\.\s|introduction|contents|sommaire|plan|objecti)|$)/i);
      if (t) c.title = t[1].replace(/[.\s:–—-]+$/, '').slice(0, 70);
    } catch {}
  }
}
async function syncModule(m, quiet){
  let added = 0; const errs = [];
  for (const s of m.src || []) {
    const {seen, last, err, ...plain} = s;
    const r = await desk.src.sync(plain, m.code || m.name, seen || []);
    if (r.error) { s.err = r.error; errs.push(`${SRC_TYPE[s.type]}: ${r.error}`); continue; }
    s.err = null; s.last = Date.now(); s.seen = [...(seen || []), ...r.added.map(a => a.key)];
    (r.chapters || []).forEach(ch => { const c = m.chapters.find(x => x.n === ch.n) || newCh(m, ch.n); if (ch.title) c.title = ch.title; });
    if (s.type === 'site') m.locked = r.locked || [];
    const have = namesIn(m);
    for (const f of r.added) {
      const key = sameName(f.name);
      if (have.has(key)) { desk.study.trash(f.rel); continue; }
      have.add(key); placeFile(m, f, true); added++;
    }
  }
  m.chapters.sort((a, b) => a.n - b.n);
  if (added) await autoTitles(m);
  saveStudy();
  if (!quiet) toast(added ? `${added} new PDF${added > 1 ? 's' : ''} in ${esc(m.name)}` : errs.length ? esc(errs[0]) : `${esc(m.name)} is up to date`);
  return {added, errs};
}
async function syncAll(){
  if (STU.syncing) return;
  const mods = studyMods().filter(m => (m.src || []).length);
  if (!mods.length) return toast('No sources yet · open a module and add its link in Sources');
  STU.syncing = true; MODS.study.render();
  const got = [], errs = [];
  for (const m of mods) {
    toast(`Checking ${esc(m.name)}…`);
    const r = await syncModule(m, true);
    if (r.added) got.push(`${modShort(m)}: ${r.added}`);
    errs.push(...r.errs.map(x => `${modShort(m)} · ${x}`));
  }
  STU.syncing = false; MODS.study.render();
  const n = got.reduce((a, x) => a + +x.split(' ').pop(), 0);
  toast(n ? `${n} new PDF${n > 1 ? 's' : ''} · ${esc(got.join(', '))}` : errs.length ? `Nothing new · ${errs.length} source${errs.length > 1 ? 's' : ''} failed: ${esc(errs[0])}` : 'Everything is up to date',
    errs.some(e => /Google sign-in expired/.test(e)) ? [['Reconnect', googleReconnect]] : undefined);
}
async function refreshSrcStatus(){ if (DESK && desk.src) STU.status = await desk.src.status(); return STU.status; }

function openSources(m){
  const row = s => `<li class="sd-src" data-src="${s.id}"><span class="sd-src-t"><b>${esc(SRC_TYPE[s.type])}</b><small title="${esc(s.url || '')}">${esc(s.label || s.url || '')}</small>
      <small class="${s.err ? 'err' : ''}">${s.err ? esc(s.err) : s.last ? `Checked ${ago(s.last)} · ${(s.seen || []).length} file${(s.seen || []).length === 1 ? '' : 's'}` : 'Not checked yet'}</small></span>
      <button type="button" class="sd-ic" data-srcx="${s.id}" aria-label="Remove">${STI.minus}</button></li>`;
  openSheet(`<h2>${esc(m.name)} · sources</h2>
    <p class="field-note">Paste a link: the professor's site, a public Google Drive folder, a Google Classroom course or a Telegram chat. "Check for new PDFs" downloads what is new and sorts it into chapters.</p>
    ${(m.src || []).length ? `<ul class="sd-srcs">${m.src.map(row).join('')}</ul>` : ''}
    <input type="text" name="link" placeholder="https://…" autocomplete="off">
    <div class="actions"><span class="sp"></span><button type="button" class="btn" data-sheet="cancel">Close</button><button type="submit" class="btn primary">Add source</button></div>`, f => {
      const s = detectSource(f.link.value); if (!s) { toast('That doesn\'t look like a link'); return false; }
      addSource(m, s); return false;
    });
  $('mdForm').onclick = e => {
    const x = e.target.closest('[data-srcx]'); if (!x) return;
    m.src = m.src.filter(s => s.id !== x.dataset.srcx); saveStudy(); openSources(m);
  };
}
async function addSource(m, s){
  await refreshSrcStatus();
  if (s.type === 'classroom' && !STU.status.google) { closeSheet(); return toast('Connect Google first', [['Open Settings', () => go('settings')]]); }
  if (s.type === 'telegram') { if (!STU.status.telegram) { closeSheet(); return toast('Connect Telegram first', [['Open Settings', () => go('settings')]]); } return pickTelegram(m, s.hint); }
  const label = s.type === 'classroom' ? 'Course ' + (atob(s.url.match(/\/c\/([\w-]+)/)?.[1] || '') || '') : s.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60);
  (m.src = m.src || []).push({id:uid('src'), ...s, label, seen:[]}); saveStudy();
  openSources(m); MODS.study.render();
  toast(`${SRC_TYPE[s.type]} added`, [['Check now', () => syncModule(m).then(() => MODS.study.render())]]);
}
async function pickTelegram(m, hint){
  openSheet('<h2>Telegram</h2><p class="field-note">Loading your chats…</p>');
  const chats = await desk.src.tgChats();
  if (chats.error) { closeSheet(); return toast(esc(chats.error)); }
  const sorted = chats.slice().sort((a, b) => (hint && b.id.endsWith(hint.replace('-', ''))) - (hint && a.id.endsWith(hint.replace('-', ''))));
  openSheet(`<h2>Telegram · ${esc(m.name)}</h2><p class="field-note">Pick the chat ${esc(m.name)} PDFs come from</p>
    <input type="text" name="q" placeholder="Search chats" autocomplete="off">
    <ul class="sd-pick">${sorted.map(c => `<li><button type="button" data-tgc="${c.id}" data-forum="${c.forum ? 1 : ''}">${esc(c.title)}${c.forum ? '<small>Topics</small>' : ''}</button></li>`).join('')}</ul>
    <div class="actions"><span class="sp"></span><button type="button" class="btn" data-sheet="cancel">Cancel</button></div>`);
  $('mdForm').oninput = e => { if (e.target.name === 'q') $('mdForm').querySelectorAll('[data-tgc]').forEach(b => { b.parentElement.hidden = !b.textContent.toLowerCase().includes(e.target.value.toLowerCase()); }); };
  $('mdForm').onclick = async e => {
    const b = e.target.closest('[data-tgc]'); if (!b) return;
    const chat = chats.find(c => c.id === b.dataset.tgc);
    const topics = chat.forum ? await desk.src.tgTopics(chat.id) : [];
    if (topics.error) return toast(esc(topics.error));
    openSheet(`<h2>${esc(chat.title)}</h2><p class="field-note">Which PDFs belong to ${esc(m.name)}?</p>
      ${topics.length ? `<label class="field-lbl">Topic</label><select name="topic" class="st-sel"><option value="">Whole chat</option>${topics.map(t => `<option value="${t.id}" ${[m.short, m.code, m.name].filter(Boolean).some(w => t.title.toLowerCase().includes(w.toLowerCase().split(/[\s/.]/)[0])) ? 'selected' : ''}>${esc(t.title)}</option>`).join('')}</select>` : ''}
      <label class="field-lbl">Only files whose name or message contains (optional)</label>
      <input type="text" name="match" placeholder="e.g. proba|probabilit" value="${topics.length ? '' : esc((m.code || '').toLowerCase())}" autocomplete="off">
      <label class="field-lbl">Files posted since</label><input type="date" name="since" value="${iso(new Date(new Date().getMonth() >= 7 ? new Date().getFullYear() : new Date().getFullYear() - 1, 8, 1))}">
      ${sheetActions(false)}`, f => {
        const topic = f.topic?.value || '', tname = topic ? topics.find(t => String(t.id) === topic)?.title : '';
        const match = f.match.value.trim();
        try { if (match) new RegExp(match, 'i'); } catch { toast('That filter isn\'t valid'); return false; }
        (m.src = m.src || []).push({id:uid('src'), type:'telegram', peer:chat.id, topic:topic ? +topic : null, match:match || null,
          since:f.since.value ? parseISO(f.since.value).getTime() : null, label:[chat.title, tname, match && `“${match}”`].filter(Boolean).join(' › '), seen:[]});
        saveStudy(); MODS.study.render();
        toast('Telegram source added', [['Check now', () => syncModule(m).then(() => MODS.study.render())]]);
      });
  };
}

/* ---------- Settings › Study sources: Google and Telegram logins ---------- */
function studySourcesHTML(){
  const s = STU.status;
  return `<section class="st-card"><h3>Study sources</h3>
    ${row('Google Classroom', s.google ? 'Connected' : s.googleClient ? 'Signed out · Reconnect opens your browser' : 'Needs your own Google Cloud OAuth client (Desktop app)', s.google ? '<button class="btn" data-sdsrc="gre">Reconnect</button><button class="btn" data-sdsrc="gout">Disconnect</button>' : s.googleClient ? '<button class="btn primary" data-sdsrc="gre">Reconnect</button><button class="btn" data-sdsrc="gin">New key</button>' : '<button class="btn" data-sdsrc="gin">Connect</button>')}
    ${row('Telegram', s.telegram ? `Connected as ${esc(s.telegram)}` : 'Your own account, read-only · API key from my.telegram.org', s.telegram ? '<button class="btn" data-sdsrc="tout">Disconnect</button>' : '<button class="btn" data-sdsrc="tin">Connect</button>')}
  </section>`;
}
function openGoogleConnect(){
  openSheet(`<h2>Connect Google Classroom</h2>
    <p class="field-note">In Google Cloud Console: create a project, enable the Classroom API and the Drive API, set up the OAuth consent screen (External, add yourself as a test user), then create an OAuth client of type Desktop app and download its JSON. Paste the JSON here.</p>
    <textarea name="json" rows="6" placeholder='{"installed":{"client_id":"…","client_secret":"…"}}' style="height:auto;padding:10px 12px;font-family:Consolas,monospace;font-size:12px"></textarea>
    ${sheetActions(false).replace('>Save<', '>Sign in<')}`, f => {
      const json = f.json.value.trim(); if (!json) return false;
      toast('Finish signing in in your browser…');
      desk.src.googleConnect(json).then(async r => { if (r.error) return toast('Google · ' + esc(r.error)); await refreshSrcStatus(); toast('Google connected'); if (window.VIEW === 'settings') MODS.settings.render(); });
    });
}
function googleReconnect(){
  toast('Pick your account in the browser tab that opened…');
  desk.src.googleConnect('').then(async r => { await refreshSrcStatus(); toast(r.error ? 'Google · ' + esc(r.error) : 'Google reconnected'); if (window.VIEW === 'settings') MODS.settings.render(); });
}
function openTelegramConnect(){
  openSheet(`<h2>Connect Telegram</h2>
    <p class="field-note">On my.telegram.org › API development tools, create an app (any name) and copy its api_id and api_hash. Fukurō signs in as you and only reads the chats you pick. The session stays on this PC, encrypted.</p>
    <label class="field-lbl">api_id</label><input type="text" name="id" inputmode="numeric" autocomplete="off" required>
    <label class="field-lbl">api_hash</label><input type="text" name="hash" autocomplete="off" required>
    <label class="field-lbl">Phone number</label><input type="text" name="phone" placeholder="+213…" autocomplete="off" required>
    ${sheetActions(false).replace('>Save<', '>Send code<')}`, f => {
      desk.src.tgLogin(f.id.value.trim(), f.hash.value.trim(), f.phone.value.trim()).then(async r => {
        closeSheet();
        if (r.error) return toast('Telegram · ' + esc(r.error));
        await refreshSrcStatus(); toast(`Telegram connected as ${esc(r.name)}`); if (window.VIEW === 'settings') MODS.settings.render();
      });
      openSheet('<h2>Connect Telegram</h2><p class="field-note">Waiting for Telegram…</p>');
      return false;
    });
}
if (DESK && desk.src) desk.src.onTgAsk(kind => {
  openSheet(`<h2>${kind === 'code' ? 'Login code' : 'Two-step password'}</h2>
    <p class="field-note">${kind === 'code' ? 'Telegram sent a code to your Telegram app (or by SMS).' : 'Your account has a cloud password.'}</p>
    <input type="${kind === 'code' ? 'text' : 'password'}" name="v" autocomplete="off" required>${sheetActions(false).replace('>Save<', '>Continue<')}`, f => {
      desk.src.tgAnswer(f.v.value.trim()); openSheet('<h2>Connect Telegram</h2><p class="field-note">Signing in…</p>'); return false;
    });
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-sdsrc]'); if (!b) return;
  if (b.dataset.sdsrc === 'gin') openGoogleConnect();
  if (b.dataset.sdsrc === 'tin') openTelegramConnect();
  if (b.dataset.sdsrc === 'gre') googleReconnect();
  if (b.dataset.sdsrc === 'gout') { await desk.src.googleDisconnect(); await refreshSrcStatus(); MODS.settings.render(); }
  if (b.dataset.sdsrc === 'tout') { await desk.src.tgLogout(); await refreshSrcStatus(); MODS.settings.render(); }
});
refreshSrcStatus();

/* ---------- pages ---------- */
function homeHTML(){
  const mods = studyMods(), last = STU.data.last, lm = last && modOf(last.mod), lc = lm && chOf(lm, last.ch), anySrc = mods.some(m => (m.src || []).length);
  return `<div class="sd-scroll"><div class="pg">
    <header class="pg-h"><div><h1>Study</h1><p>Pick a module, then a chapter · drop PDFs on a module to add them</p></div>
      <div class="pg-tools"><button class="btn" data-sd="folder">${STI.folder}Open folder</button><button class="btn" data-sd="newmod">${STI.plus}Module</button>
        ${anySrc ? `<button class="btn primary" data-sd="syncall"${STU.syncing ? ' disabled' : ''}>${STI.sync}${STU.syncing ? 'Checking…' : 'Check for new PDFs'}</button>` : ''}</div></header>
    ${lc && fileOf(lc, last.kind) ? `<button class="sd-continue" data-sd="continue" style="--c:${modColor(lm)}"><span class="sd-play">${STI.play}</span>
      <span><small>Continue</small><b>${esc(lm.name)} · ${esc(chName(lc))}</b><small>${esc(kindName(lc, last.kind))}${pageOf(lc, last.kind) > 1 ? ` · page ${pageOf(lc, last.kind)}` : ''}</small></span></button>` : ''}
    ${mods.length ? `<div class="sd-mods">${mods.map(m => { const p = modProgress(m), nw = newCount(m);
      return `<div class="sd-mod" data-mod="${m.id}" style="--c:${modColor(m)}" tabindex="0">
        <div class="sd-mod-top"><b>${esc(m.name)}</b>${nw ? `<span class="sd-new">${nw} new</span>` : ''}<button class="sd-ic" data-sd="modmore" aria-label="More">${STI.more}</button></div>
        <small>${esc(modShort(m))} · ${m.chapters.length} chapter${m.chapters.length === 1 ? '' : 's'}${(m.src || []).length ? ` · ${m.src.map(s => SRC_TYPE[s.type]).join(', ')}` : ''}</small>
        <div class="sd-meter"><i style="width:${p.pct}%"></i></div>
        <small>${p.all ? `${p.done} of ${p.all} done` : 'No PDFs yet'}</small></div>`; }).join('')}</div>`
      : '<p class="empty-state">No modules yet. Add your timetable in Settings and each subject shows up here, or add a module by hand.</p>'}
  </div></div>`;
}

function fileBtn(m, c, k){
  if (!c[k]) {
    const lk = lockedOf(m, c, k);
    if (lk) return `<span class="sd-file locked" title="Not released yet · ${esc(lk.name)}">${STI.lock}${KIND_NAME[k]}</span>`;
    return k === 'sol' ? '' : `<button class="sd-file empty" data-sf="add" data-k="${k}">${STI.plus}${KIND_NAME[k]}</button>`;
  }
  const done = c[k + 'Done'];
  return `<span class="sd-file${done ? ' done' : ''}${c[k + 'New'] ? ' new' : ''}" data-k="${k}">${k === 'sol' ? '' : `<button class="sd-tick" data-sf="tick" aria-label="${done ? 'Not done' : 'Done'}">${STI.check}</button>`}
    <button class="sd-open${k === 'sol' ? ' solo' : ''}" data-sf="open" title="Open · right-click to move it">${KIND_NAME[k]}${pageOf(c, k) > 1 && !done ? `<small>p.${pageOf(c, k)}</small>` : ''}</button></span>`;
}
function moduleHTML(m){
  const p = modProgress(m);
  return `<div class="sd-scroll sd-drop" data-mod="${m.id}"><div class="pg narrow">
    <header class="pg-h"><div><button class="pj-back" data-sd="home">${STI.back}Study</button><h1>${esc(m.name)}</h1>
      <p>${esc(modShort(m))} · ${p.all ? `${p.done} of ${p.all} done · ${p.pct}%` : 'Drop the lecture and TD PDFs here'}</p></div>
      <div class="pg-tools"><button class="btn" data-sd="sources">${STI.link}Sources${(m.src || []).length ? ` · ${m.src.length}` : ''}</button>
        ${(m.src || []).length ? `<button class="btn" data-sd="syncmod"${STU.syncing ? ' disabled' : ''}>${STI.sync}${STU.syncing ? 'Checking…' : 'Check now'}</button>` : ''}
        <button class="btn" data-sd="addch">${STI.plus}Chapter</button><button class="btn primary" data-sd="pick">${STI.upload}Add PDFs</button></div></header>
    <div class="sd-meter big" style="--c:${modColor(m)}"><i style="width:${p.pct}%"></i></div>
    ${(m.chapters.length ? `<ul class="sd-chs">${m.chapters.map(c => `<li class="sd-ch" data-ch="${c.id}">
        <span class="sd-n" style="--c:${modColor(m)}">${c.n === 0 ? 'All' : c.n}</span>
        <button class="sd-t" data-sf="open" title="Double-click to rename">${esc(c.title || 'Chapter ' + c.n)}</button>
        ${SLOTS.map(k => fileBtn(m, c, k)).join('')}
        ${(c.more || []).length ? `<button class="sd-file extra${c.more.some(x => x.isNew) ? ' new' : ''}" data-sf="extras" title="${esc(c.more.map(x => x.name).join(' · '))}">${STI.file}+${c.more.length}</button>` : ''}
        <button class="sd-ic" data-sf="more" aria-label="More">${STI.more}</button></li>`).join('')}</ul>`
      : `<div class="sd-empty">${STI.upload}<b>Drop PDFs here</b><span>Lectures and TD series. Fukurō sorts them into chapters from the file names (Chapitre 2, TD 2, Série 2…), or add the module's site, Drive folder, Classroom or Telegram in Sources</span></div>`)}
  </div></div>`;
}

function readerHTML(m, c){
  const k = STU.kind, done = k[0] !== 'm' && c[k + 'Done'], tabs = [...SLOTS.filter(x => c[x]), ...(c.more || []).map((_, i) => 'm' + i)];
  return `<div class="sd-read${STU.data.noteOpen ? ' with-note' : ''}">
    <header class="sd-bar">
      <button class="pj-back" data-sd="tomod">${STI.back}${esc(modShort(m))}</button>
      <b class="sd-title">${esc(chName(c))}</b>
      <div class="vseg sd-tabs">${tabs.map(x => `<button class="${x === k ? 'on' : ''}" data-sk="${x}" title="${esc(kindName(c, x))}">${esc(x[0] === 'm' ? 'Extra ' + (+x.slice(1) + 1) : kindName(c, x))}${c[x + 'Done'] ? ' ' + STI.check : ''}</button>`).join('')}</div>
      <span class="sd-sp"></span>
      <span class="sd-pg"><button class="sd-ic" data-sz="prev" aria-label="Previous page">${STI.prev}</button><input id="sdPage" value="1" inputmode="numeric"><span id="sdPages">/ …</span><button class="sd-ic" data-sz="next" aria-label="Next page">${STI.next}</button></span>
      <span class="sd-zoom"><button class="sd-ic" data-sz="out" aria-label="Zoom out">${STI.minus}</button><span id="sdZoom">…</span><button class="sd-ic" data-sz="in" aria-label="Zoom in">${STI.plus}</button><button class="sd-ic" data-sz="fit" title="Fit width">${STI.fit}</button></span>
      ${k === 'lec' || k === 'td' ? `<button class="btn${done ? ' sd-isdone' : ''}" data-sd="done">${STI.check}${done ? (k === 'lec' ? 'Studied' : 'Done') : (k === 'lec' ? 'Mark studied' : 'Mark done')}</button>` : ''}
      <button class="sd-ic${STU.data.noteOpen ? ' on' : ''}" data-sd="note" title="Notes and AI">${STI.note}</button>
    </header>
    <div class="sd-body">
      <div class="sd-pdfwrap${document.documentElement.dataset.mode === 'dark' && CFG.stDark !== false ? ' dim' : ''}"><div class="sd-pdf" id="sdPdf"><div class="pdfViewer" id="sdViewer"></div></div><p class="sd-loading" id="sdLoad">Opening…</p></div>
      <aside class="sd-note">${saPanelHTML()}</aside>
    </div></div>`;
}

MODS.study = {
  render(){
    const m = modOf(STU.mod), c = chOf(m, STU.ch);
    if (!c) closeDoc();
    $('v-study').innerHTML = c ? readerHTML(m, c) : m ? moduleHTML(m) : homeHTML();
    if (c) { openDoc(); loadChNote(m, c); saRender(); }
  },
  open(modId, chId, kind){
    const m = modOf(modId), c = chOf(m, chId); if (!c) return;
    STU.mod = modId; STU.ch = chId; SA.view = null;
    STU.kind = kind && fileOf(c, kind) ? kind : [...SLOTS, ...(c.more || []).map((_, i) => 'm' + i)].find(k => fileOf(c, k)) || 'lec';
    if (STU.kind[0] === 'm') { if (extra(c, STU.kind)) extra(c, STU.kind).isNew = false; } else c[STU.kind + 'New'] = false;
    STU.data.last = {mod:modId, ch:chId, kind:STU.kind}; saveStudy();
    window.VIEW === 'study' ? MODS.study.render() : go('study');
  },
};
function studyContinue(){ const l = STU.data.last; if (l) MODS.study.open(l.mod, l.ch, l.kind); }

/* ---------- PDF reader ---------- */
let PDFJS = null;
async function pdfLib(){
  if (PDFJS) return PDFJS;
  const lib = await import('./vendor/pdfjs/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', location.href).href;
  globalThis.pdfjsLib = lib;   // pdf_viewer.mjs reads it at import time
  const viewer = await import('./vendor/pdfjs/pdf_viewer.mjs');
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'vendor/pdfjs/pdf_viewer.css'; document.head.appendChild(css);
  return PDFJS = {lib, V:viewer};
}
function closeDoc(){
  STU.gen++;
  if (STU.task) { STU.task.destroy(); STU.task = null; }
  STU.pdf = null;
  STU.viewer = null;
}
async function openDoc(){
  closeDoc();
  const gen = STU.gen, m = modOf(STU.mod), c = chOf(m, STU.ch), k = STU.kind, rel = c && fileOf(c, k);
  if (!rel) return;
  try {
    const {lib, V} = await pdfLib(), bytes = await desk.study.read(rel);
    const base = new URL('vendor/pdfjs/', location.href).href;
    const task = lib.getDocument({data:bytes, cMapUrl:base + 'cmaps/', cMapPacked:true, standardFontDataUrl:base + 'standard_fonts/', wasmUrl:base + 'wasm/', iccUrl:base + 'iccs/'});
    const doc = await task.promise;
    if (gen !== STU.gen || !$('sdPdf')) return task.destroy();
    STU.task = task;
    const bus = new V.EventBus(), links = new V.PDFLinkService({eventBus:bus});
    const pv = new V.PDFViewer({container:$('sdPdf'), viewer:$('sdViewer'), eventBus:bus, linkService:links, textLayerMode:1});
    links.setViewer(pv);
    bus.on('pagesinit', () => {
      pv.currentScaleValue = STU.zoom || 'page-width';
      if (!STU.zoom && pv.currentScale > 1.3) pv.currentScale = 1.3;   // a wide window would blow A4 text up
      const p = pageOf(c, k); if (p > 1) pv.currentPageNumber = Math.min(p, doc.numPages);
      $('sdPages').textContent = '/ ' + doc.numPages; $('sdLoad')?.remove(); pageUI();
    });
    bus.on('pagechanging', e => { setPage(c, k, e.pageNumber); saveStudySoon(); pageUI(); });
    bus.on('scalechanging', () => pageUI());
    pv.setDocument(doc); links.setDocument(doc);
    STU.pdf = doc; STU.viewer = pv;
  } catch (err) {
    if (gen === STU.gen && $('sdLoad')) $('sdLoad').textContent = 'Could not open this PDF · ' + (err.message || err);
  }
}
function pageUI(){
  const pv = STU.viewer; if (!pv || !$('sdPage')) return;
  if (document.activeElement !== $('sdPage')) $('sdPage').value = pv.currentPageNumber;
  $('sdZoom').textContent = Math.round(pv.currentScale * 100) + '%';
}

/* ---------- chapter note: a real .md in Notes/Study ---------- */
async function loadChNote(m, c){
  const box = $('sdNote'); if (!box) return;
  box.value = '';
  if (!c.note) return;
  await loadNotes();
  const n = NT.data.notes.find(x => x.rel === c.note);
  if (!n) { c.note = null; saveStudy(); return; }
  if ($('sdNote') === box) box.value = n.text.replace(/^# .*\n+/, '');
}
async function saveChNote(){
  const m = modOf(STU.mod), c = chOf(m, STU.ch), box = $('sdNote'); if (!c || !box) return;
  const title = `${modShort(m)} · ${chName(c)}`, text = `# ${title}\n\n${box.value}`;
  if (!c.note) { if (!box.value.trim()) return; c.note = await NFS.create('Study', title, text); saveStudy(); }
  else await NFS.write(c.note, text);
}

/* ---------- small menu (same look as the board menu) ---------- */
function stMenu(x, y, items, act){
  $('sdMenu')?.remove();
  const el = document.createElement('div'); el.className = 'bd-menu'; el.id = 'sdMenu';
  el.innerHTML = items.map(it => it === '|' ? '<hr>' : `<button data-sdm="${it[0]}"${it[2] ? ' class="danger"' : ''}>${esc(it[1])}</button>`).join('');
  document.body.appendChild(el);
  el.style.left = Math.min(innerWidth - el.offsetWidth - 8, x) + 'px'; el.style.top = Math.min(innerHeight - el.offsetHeight - 8, y) + 'px';
  el.addEventListener('click', e => { const b = e.target.closest('[data-sdm]'); if (b) { el.remove(); act(b.dataset.sdm); } });
  setTimeout(() => addEventListener('pointerdown', function off(e){ if (!el.contains(e.target)) { el.remove(); removeEventListener('pointerdown', off, true); } }, true));
}
// move one file (a slot or an extra) somewhere else: another slot of this chapter, another chapter, or the extras
function takeFile(c, k){
  if (k[0] === 'm') { const [x] = c.more.splice(+k.slice(1), 1); return {rel:x.rel, name:x.name, page:x.page}; }
  const f = {rel:c[k], name:KIND_NAME[k], page:c[k + 'Page'], done:c[k + 'Done']};
  c[k] = null; delete c[k + 'Page']; delete c[k + 'Done']; delete c[k + 'New'];
  return f;
}
function putFile(c, k, f){
  c.more = c.more || [];
  if (k === 'more' || c[k]) { c.more.push({rel:f.rel, name:f.name, page:f.page}); return; }
  c[k] = f.rel; if (f.page) c[k + 'Page'] = f.page; if (f.done) c[k + 'Done'] = true;
}
function fileMenu(e, m, c, k){
  const here = SLOTS.filter(x => x !== k).map(x => ['as:' + x, c[x] ? `Swap with the ${KIND_NAME[x]}` : `This is the ${KIND_NAME[x]}`]);
  const moves = m.chapters.filter(x => x !== c).map(x => ['to:' + x.id, `Move to ${chName(x)}`]);
  stMenu(e.clientX, e.clientY, [...here, ...(k[0] === 'm' ? [] : [['as:more', 'Make it an extra file']]), '|', ...moves, ['new', 'Move to a new chapter'], '|', ['show', 'Show in folder'], ['del', 'Remove file', true]], a => {
    if (a === 'show') return desk.study.reveal(fileOf(c, k));
    if (a === 'del') { desk.study.trash(fileOf(c, k)); takeFile(c, k); toast('File moved to the Recycle Bin'); }
    else if (a.startsWith('as:')) {
      const to = a.slice(3), f = takeFile(c, k);
      if (to !== 'more' && c[to]) { const g = takeFile(c, to); putFile(c, to, f); putFile(c, k[0] === 'm' ? 'more' : k, g); } else putFile(c, to, f);
    }
    else { const dest = a === 'new' ? newCh(m, nextN(m)) : chOf(m, a.slice(3)); putFile(dest, k[0] === 'm' ? 'more' : k, takeFile(c, k)); }
    m.chapters = m.chapters.filter(x => SLOTS.some(s => x[s]) || (x.more || []).length || x.title || x === c || (m.locked || []).some(l => l.ch === x.n));
    m.chapters.sort((x, y) => x.n - y.n);
    saveStudy(); MODS.study.render();
  });
}
function chapterMenu(e, m, c){
  stMenu(e.clientX, e.clientY, [['rename', 'Rename'], ['num', 'Change number'], '|', ['del', 'Delete chapter and its PDFs', true]], async a => {
    if (a === 'rename') return renameChapter(m, c);
    if (a === 'num') { const v = prompt('Chapter number', c.n); if (v && +v > 0) { c.n = +v; m.chapters.sort((x, y) => x.n - y.n); } }
    if (a === 'del') { [...SLOTS.map(k => c[k]), ...(c.more || []).map(x => x.rel)].filter(Boolean).forEach(r => desk.study.trash(r)); m.chapters = m.chapters.filter(x => x !== c); toast('Chapter deleted · its PDFs are in the Recycle Bin'); }
    saveStudy(); MODS.study.render();
  });
}
function renameChapter(m, c){
  const t = $('v-study').querySelector(`[data-ch="${c.id}"] .sd-t`); if (!t) return;
  t.outerHTML = `<input class="sd-t-in" value="${esc(c.title)}" placeholder="Chapter ${c.n}" maxlength="80">`;
  const inp = $('v-study').querySelector('.sd-t-in'); inp.focus(); inp.select();
  const done = ok => { if (ok) { c.title = inp.value.trim(); c.titleSet = true; saveStudy(); } MODS.study.render(); };
  inp.addEventListener('keydown', k => { if (k.key === 'Enter') done(true); if (k.key === 'Escape') done(false); });
  inp.addEventListener('blur', () => done(true));
}

/* ---------- events ---------- */
$('v-study').addEventListener('click', async e => {
  const m = modOf(e.target.closest('[data-mod]')?.dataset.mod || STU.mod);
  const sd = e.target.closest('[data-sd]')?.dataset.sd;
  switch (sd) {
    case 'home': STU.mod = null; return MODS.study.render();
    case 'tomod': await saveChNote(); STU.ch = null; return MODS.study.render();
    case 'continue': return studyContinue();
    case 'folder': return desk.study.reveal();
    case 'syncall': return syncAll();
    case 'syncmod': STU.syncing = true; MODS.study.render(); await syncModule(m); STU.syncing = false; return MODS.study.render();
    case 'sources': return openSources(m);
    case 'newmod': {
      const name = prompt('Module name'); if (!name || !name.trim()) return;
      STU.data.mods.push({id:uid('sm'), code:'', name:name.trim(), chapters:[]}); saveStudy(); return MODS.study.render();
    }
    case 'modmore': return stMenu(e.clientX, e.clientY, [['src', 'Sources'], ['rename', 'Rename'], ['hide', 'Hide this module', true]], a => {
      if (a === 'src') return openSources(m);
      if (a === 'rename') { const v = prompt('Full name', m.name); if (v && v.trim()) m.name = v.trim(); const sh = prompt('Short name (on cards and in the reader)', modShort(m)); if (sh && sh.trim()) m.short = sh.trim(); }
      if (a === 'hide') { m.hidden = true; toast(`${esc(m.name)} hidden`, [['Undo', () => { m.hidden = false; saveStudy(); MODS.study.render(); }]]); }
      saveStudy(); MODS.study.render();
    });
    case 'pick': return importPDFs(m, await desk.study.pick());
    case 'addch': newCh(m, nextN(m)); saveStudy(); return MODS.study.render();
    case 'note': STU.data.noteOpen = !STU.data.noteOpen; saveStudy(); $('v-study').querySelector('.sd-read').classList.toggle('with-note', STU.data.noteOpen); e.target.closest('[data-sd]').classList.toggle('on'); return;
    case 'done': {
      const c = chOf(m, STU.ch), k = STU.kind, on = c[k + 'Done'] = !c[k + 'Done'], b = e.target.closest('[data-sd]');
      saveStudy();
      b.classList.toggle('sd-isdone', on); b.innerHTML = STI.check + (on ? (k === 'lec' ? 'Studied' : 'Done') : (k === 'lec' ? 'Mark studied' : 'Mark done'));
      $('v-study').querySelector(`[data-sk="${k}"]`).innerHTML = kindName(c, k) + (on ? ' ' + STI.check : '');
      if (on && k === 'lec' && c.td && !c.tdDone) toast('Lecture studied · time for the TD', [['Open TD', () => MODS.study.open(m.id, c.id, 'td')]]);
      if (on && k === 'td' && c.sol) toast('TD done · compare with the solution', [['Open solution', () => MODS.study.open(m.id, c.id, 'sol')]]);
      return;
    }
  }
  const sk = e.target.closest('[data-sk]');
  if (sk && !sk.disabled && sk.dataset.sk !== STU.kind) { await saveChNote(); MODS.study.open(STU.mod, STU.ch, sk.dataset.sk); return; }
  const sz = e.target.closest('[data-sz]')?.dataset.sz, pv = STU.viewer;
  if (sz && pv) {
    if (sz === 'prev') pv.previousPage(); if (sz === 'next') pv.nextPage();
    if (sz === 'in' || sz === 'out') { pv.currentScale = clamp(pv.currentScale * (sz === 'in' ? 1.15 : 1 / 1.15), 0.3, 4); STU.zoom = pv.currentScale; }
    if (sz === 'fit') { pv.currentScaleValue = 'page-width'; STU.zoom = null; }
    return pageUI();
  }
  const sf = e.target.closest('[data-sf]'), li = e.target.closest('[data-ch]');
  if (sf && li) {
    const c = chOf(m, li.dataset.ch), k = e.target.closest('[data-k]')?.dataset.k;
    if (sf.dataset.sf === 'open') return MODS.study.open(m.id, c.id, k);
    if (sf.dataset.sf === 'tick') { c[k + 'Done'] = !c[k + 'Done']; saveStudy(); return MODS.study.render(); }
    if (sf.dataset.sf === 'add') { const f = await desk.study.pick(); return importPDFs(m, f.slice(0, 1), {ch:c.id, kind:k}); }
    if (sf.dataset.sf === 'more') return chapterMenu(e, m, c);
    if (sf.dataset.sf === 'extras') return stMenu(e.clientX, e.clientY, c.more.map((x, i) => ['m' + i, (x.isNew ? 'New · ' : '') + x.name]), a => MODS.study.open(m.id, c.id, a));
  }
  const card = e.target.closest('.sd-mod');
  if (card) { STU.mod = card.dataset.mod; MODS.study.render(); }
});
$('v-study').addEventListener('contextmenu', e => {
  const f = e.target.closest('.sd-file[data-k]'), li = e.target.closest('[data-ch]'); if (!f || !li) return;
  e.preventDefault(); const m = modOf(STU.mod); fileMenu(e, m, chOf(m, li.dataset.ch), f.dataset.k);
});
$('v-study').addEventListener('dblclick', e => {
  const t = e.target.closest('.sd-t'), li = e.target.closest('[data-ch]'); if (!t || !li) return;
  const m = modOf(STU.mod); renameChapter(m, chOf(m, li.dataset.ch));
});
$('v-study').addEventListener('input', e => { if (e.target.id === 'sdNote') { clearTimeout(STU.noteTm); STU.noteTm = setTimeout(saveChNote, 700); } });
$('v-study').addEventListener('change', e => {
  if (e.target.id !== 'sdPage' || !STU.viewer) return;
  const n = parseInt(e.target.value, 10); if (n > 0) STU.viewer.currentPageNumber = Math.min(n, STU.pdf.numPages); pageUI();
});
$('v-study').addEventListener('dragover', e => { const z = e.target.closest('.sd-drop, .sd-mod'); if (!z || !DESK) return; e.preventDefault(); z.classList.add('over'); });
$('v-study').addEventListener('dragleave', e => e.target.closest('.sd-drop, .sd-mod')?.classList.remove('over'));
$('v-study').addEventListener('drop', e => {
  const z = e.target.closest('.sd-drop, .sd-mod'); if (!z || !DESK) return;
  e.preventDefault(); z.classList.remove('over');
  importPDFs(modOf(z.dataset.mod), [...e.dataTransfer.files].map(f => desk.pathOf(f)).filter(Boolean));
});
addEventListener('keydown', e => {
  if (window.VIEW !== 'study' || !STU.viewer || e.target.closest('input, textarea, [contenteditable]')) return;
  if (e.key === 'Escape') { saveChNote(); STU.ch = null; MODS.study.render(); }
  if (e.key === 'ArrowRight' || e.key === 'PageDown') { STU.viewer.nextPage(); e.preventDefault(); }
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') { STU.viewer.previousPage(); e.preventDefault(); }
});

/* ---------- Overview card + search ---------- */
function studyCardHTML(){
  const l = STU.data.last, m = l && modOf(l.mod), c = m && chOf(m, l.ch);
  if (!c || !fileOf(c, l.kind)) return '';
  const p = modProgress(m);
  return `<button class="sd-continue small" data-ov-study style="--c:${modColor(m)}"><span class="sd-play">${STI.play}</span>
    <span><small>Continue</small><b>${esc(m.name)} · ${esc(chName(c))}</b><small>${esc(kindName(c, l.kind))}${pageOf(c, l.kind) > 1 ? ` · page ${pageOf(c, l.kind)}` : ''} · module ${p.pct}% done</small></span></button>`;
}
document.addEventListener('click', e => { if (e.target.closest('[data-ov-study]')) studyContinue(); });
function studySearch(add, q, score, icon){
  STU.data.mods.filter(m => !m.hidden).forEach(m => m.chapters.forEach(c => add('study', icon, `${modShort(m)} · ${chName(c)}`, SLOTS.filter(k => c[k]).map(k => KIND_NAME[k]).join(' · ') || 'No PDF yet',
    score(q, `${m.short || ''} ${m.code} ${m.name} ${c.title} chapter ${c.n} chapitre`), () => MODS.study.open(m.id, c.id))));
}
