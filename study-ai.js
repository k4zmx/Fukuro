// Study AI, next to the PDF you're reading: ask questions about it, a summary, a mind map (built as a Board),
// flashcards and a quiz. Runs on the user's own Claude Code sign-in (ai.js). Only text goes out: PDF.js reads
// the pages here, and a question only sends the pages it needs. Results are kept on the chapter (c.ai) so
// nothing is paid for twice. French by default, Arabic on a switch.
const SA = {tab: store.get('studyTab', 'note'), text: {}, busy: null, live: null, view: null, card: 0, flip: false, qi: 0, picks: [], raf: 0};
const SAI = {
  send:svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 15), sum:svg('<path d="M5 6h14M5 10h14M5 14h9M5 18h6"/>', 16),
  map:svg('<circle cx="12" cy="12" r="2.5"/><circle cx="4.5" cy="6" r="2"/><circle cx="19.5" cy="6" r="2"/><circle cx="4.5" cy="18" r="2"/><circle cx="19.5" cy="18" r="2"/><path d="m10 10.5-4-3M14 10.5l4-3M10 13.5l-4 3M14 13.5l4 3"/>', 16),
  cards:svg('<rect x="3.5" y="6" width="13" height="14" rx="2"/><path d="M8 3.5h10.5a2 2 0 0 1 2 2V17"/>', 16), quiz:svg('<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.5M12 17h.01"/>', 16),
  redo:svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4.5V11h-6.5"/>', 13), back:svg('<path d="m14.5 6-6 6 6 6"/>', 14),
};
const saLang = () => STU.data.aiLang === 'ar' ? 'ar' : 'fr';
const LANG_RULE = {fr:'Write in French.', ar:'Write in Modern Standard Arabic. Keep technical terms in French in parentheses after the Arabic word.'};
const NO_TEXT = 'This PDF has no text inside (it is a scanned image), so the AI cannot read it yet';
const chapNow = () => { const m = modOf(STU.mod), c = chOf(m, STU.ch); return {m, c, k:STU.kind, rel:c && fileOf(c, STU.kind)}; };
const aiOf = c => (c.ai = c.ai || {});
// the AI part belongs to the file you're reading (a lecture and its TD get their own)
const aiDoc = (c, k) => { const a = aiOf(c); return (a[k] = a[k] || {}); };

/* ---------- PDF text ---------- */
async function docPages(rel){
  if (SA.text[rel]) return SA.text[rel];
  const {lib} = await pdfLib(), task = lib.getDocument({data:await desk.study.read(rel)}), doc = await task.promise, pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    pages.push(tc.items.map(x => x.str + (x.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim());
  }
  task.destroy();
  return (SA.text[rel] = pages);
}
const hasText = pages => pages.join('').replace(/\s/g, '').length > 200;
const pagesBlock = (pages, nums) => nums.map(n => `--- Page ${n} ---\n${pages[n - 1]}`).join('\n\n');
function fullText(pages, max){ let out = ''; for (let i = 0; i < pages.length && out.length < max; i++) out += `--- Page ${i + 1} ---\n${pages[i]}\n\n`; return out.slice(0, max); }
const fold = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// a PDF up to ~30 pages goes whole (keywords miss when the question is French and the PDF English);
// past that, a question only sends the pages that talk about it plus the page you're on
function bestPages(pages, q, k = 6){
  if (pages.join('').length < 40000) return pages.map((_, i) => i + 1);
  const words = [...new Set(fold(q).match(/[a-z0-9]{4,}/g) || [])], cur = STU.viewer?.currentPageNumber || 1;
  return pages.map((p, i) => { const t = fold(p); return [i + 1, words.reduce((a, w) => a + t.split(w).length - 1, 0) + (i + 1 === cur ? 3 : 0)]; })
    .sort((a, b) => b[1] - a[1]).slice(0, k).map(x => x[0]).sort((a, b) => a - b);
}
// input for summary / map / quiz: the saved summary when there is one (cheap), else the text itself
const studyInput = (pages, d, max) => d.summary?.t ? `Summary of the document:\n${d.summary.t}\n\nExtract of the document:\n${fullText(pages, max / 2)}` : fullText(pages, max);
const saMd = t => mdToHtml(t).replace(/\[p(?:ages?)?\.?\s?(\d+)(?:\s*[-–]\s*(\d+))?\]/gi, (_, a, b) => `<button class="sa-p" data-goto="${a}" title="Go to page ${a}">p.${a}${b ? '–' + b : ''}</button>`);

/* ---------- panel: Note | Ask | Tools ---------- */
function saPanelHTML(){
  return `<div class="sa-tabs vseg">${[['note', 'Note'], ['ask', 'Ask'], ['tools', 'Tools']].map(([k, l]) => `<button data-satab="${k}" class="${SA.tab === k ? 'on' : ''}">${l}</button>`).join('')}
      <span class="sa-lang" title="AI language"><button data-salang="fr" class="${saLang() === 'fr' ? 'on' : ''}">FR</button><button data-salang="ar" class="${saLang() === 'ar' ? 'on' : ''}">ع</button></span></div>
    <textarea id="sdNote" placeholder="Notes for this chapter · saved in Notebook › Study" spellcheck="false"${SA.tab === 'note' ? '' : ' hidden'}></textarea>
    <div class="sa-body" id="saBody"${SA.tab === 'note' ? ' hidden' : ''}></div>`;
}
function saRender(){
  const box = $('saBody'); if (!box) return;
  $('v-study').querySelectorAll('[data-satab]').forEach(b => b.classList.toggle('on', b.dataset.satab === SA.tab));
  $('sdNote').hidden = SA.tab !== 'note'; box.hidden = SA.tab === 'note';
  if (SA.tab === 'note') return;
  const {c, k} = chapNow(); if (!c) return;
  if (DESK && !AI.status) { box.innerHTML = '<p class="sa-empty">Checking Claude Code…</p>'; aiCheck().then(() => AI.status && saRender()); return; }
  if (!aiReady()) { box.innerHTML = '<p class="sa-empty">The AI uses Claude Code on this PC, which isn\'t signed in. Open a terminal and run <code>claude</code> once to sign in.</p>'; return; }
  box.innerHTML = SA.tab === 'ask' ? askHTML(c, k) : toolsHTML(c, k);
  if (SA.tab === 'ask') { const l = $('saMsgs'); if (l) l.scrollTop = l.scrollHeight; }
}

function askHTML(c, k){
  const chat = aiDoc(c, k).chat || [];
  return `<div class="sa-msgs" id="saMsgs" dir="auto">
      ${chat.length ? chat.map(x => `<div class="sa-m ${x.r}${x.err ? ' err' : ''}" dir="auto">${x.r === 'u' ? esc(x.t) : saMd(x.t)}</div>`).join('')
        : `<p class="sa-empty">Ask anything about this ${esc(kindName(c, k).toLowerCase())}. Answers point to the pages they come from.</p>
           <div class="sa-sugg">${(saLang() === 'ar' ? ['اشرح هذه الصفحة ببساطة', 'ما هي الأفكار الأساسية؟', 'أعطني مثالاً'] : ['Explique cette page simplement', 'Quelles sont les notions clés ?', 'Donne-moi un exemple']).map(s => `<button data-sasugg="${esc(s)}" dir="auto">${esc(s)}</button>`).join('')}</div>`}
      ${SA.live ? `<div class="sa-m a${SA.live.text ? '' : ' wait'}" id="saLive" dir="auto">${SA.live.text ? saMd(SA.live.text) : '<i></i><i></i><i></i>'}</div>` : ''}
    </div>
    <form class="sa-ask" id="saAsk"><input name="q" placeholder="${saLang() === 'ar' ? 'اطرح سؤالاً…' : 'Pose une question…'}" autocomplete="off" dir="auto"${SA.live ? ' disabled' : ''}>
      <button class="btn primary" aria-label="Send"${SA.live ? ' disabled' : ''}>${SAI.send}</button></form>
    ${chat.length ? '<button class="sa-clear" data-sa="clearchat">Clear this conversation</button>' : ''}`;
}

function toolsHTML(c, k){
  const d = aiDoc(c, k), b = d.board && BD.list.find(x => x.id === d.board);
  if (SA.view === 'summary' && d.summary) return `<button class="sa-backb" data-saview="">${SAI.back}Tools</button><div class="sa-sum md" dir="auto">${saMd(d.summary.t)}</div>`;
  if (SA.view === 'cards' && d.study?.cards?.length) return cardsHTML(d.study.cards);
  if (SA.view === 'quiz' && d.study?.quiz?.length) return quizHTML(d.study.quiz);
  const when = t => t ? `Made ${shortDate(new Date(t))}` : '';
  const tool = (key, icon, title, sub, made, open) => `<div class="sa-tool${SA.busy === key ? ' busy' : ''}">
      <span class="sa-ti">${icon}</span><span class="sa-tt"><b>${title}</b><small>${SA.busy === key ? 'Working… this can take a minute' : made ? when(made) : sub}</small></span>
      ${SA.busy === key ? '<span class="sa-spin"></span>' : made ? `<button class="btn" data-sa="${key}open">${open}</button><button class="sd-ic" data-sa="${key}" title="Make it again">${SAI.redo}</button>`
        : `<button class="btn primary" data-sa="${key}"${SA.busy ? ' disabled' : ''}>Make</button>`}</div>`;
  return `<div class="sa-toolist">
    ${tool('summary', SAI.sum, 'Summary', 'Key ideas, definitions, formulas · added to your note', d.summary?.at, 'Read')}
    ${tool('map', SAI.map, 'Mind map', 'The chapter as a board you can edit', b && d.boardAt, 'Open')}
    ${tool('cards', SAI.cards, 'Flashcards', '12 cards to test yourself', d.study?.at, 'Study')}
    ${tool('quiz', SAI.quiz, 'Quiz', '8 multiple-choice questions', d.study?.at, 'Start')}
    <p class="sa-note">${d.summary ? 'The mind map, flashcards and quiz start from the summary, so they cost less.' : 'Tip: make the summary first, the other tools then start from it and cost less.'}</p>
  </div>`;
}

function cardsHTML(cards){
  const i = Math.min(SA.card, cards.length - 1), x = cards[i];
  return `<button class="sa-backb" data-saview="">${SAI.back}Tools</button>
    <div class="sa-count">Card ${i + 1} of ${cards.length}</div>
    <button class="sa-card${SA.flip ? ' flip' : ''}" data-sa="flip" dir="auto"><small>${SA.flip ? 'Answer' : 'Question'}</small><span>${saMd(SA.flip ? x.a : x.q)}</span><em>${SA.flip ? '' : 'Click to see the answer'}</em></button>
    <div class="sa-row"><button class="btn" data-sa="cardprev"${i ? '' : ' disabled'}>Previous</button><span class="sd-sp"></span><button class="btn primary" data-sa="cardnext">${i + 1 < cards.length ? 'Next' : 'Start again'}</button></div>`;
}
function quizHTML(quiz){
  const i = SA.qi;
  if (i >= quiz.length) {
    const right = SA.picks.filter((p, j) => p === quiz[j].answer).length;
    return `<button class="sa-backb" data-saview="">${SAI.back}Tools</button><div class="sa-score"><b>${right} / ${quiz.length}</b><span>${right === quiz.length ? 'Perfect.' : right >= quiz.length * 0.7 ? 'Good, check the ones you missed.' : 'Read the chapter again and retry.'}</span></div>
      <ol class="sa-review" dir="auto">${quiz.map((x, j) => `<li class="${SA.picks[j] === x.answer ? 'ok' : 'ko'}">${esc(x.q)}<small>${esc(x.choices[x.answer])}</small></li>`).join('')}</ol>
      <button class="btn primary" data-sa="quizagain">Try again</button>`;
  }
  const x = quiz[i], picked = SA.picks[i];
  return `<button class="sa-backb" data-saview="">${SAI.back}Tools</button><div class="sa-count">Question ${i + 1} of ${quiz.length}</div>
    <div class="sa-q" dir="auto">${saMd(x.q)}</div>
    <div class="sa-choices" dir="auto">${x.choices.map((ch, j) => `<button data-sapick="${j}" class="${picked == null ? '' : j === x.answer ? 'ok' : j === picked ? 'ko' : 'dim'}"${picked == null ? '' : ' disabled'}>${esc(ch)}</button>`).join('')}</div>
    ${picked == null ? '' : `<div class="sa-why" dir="auto">${saMd(x.why || '')}</div><button class="btn primary" data-sa="quiznext">${i + 1 < quiz.length ? 'Next' : 'See my score'}</button>`}`;
}

/* ---------- AI calls ---------- */
async function readable(){
  const {m, c, k, rel} = chapNow(); if (!rel) return null;
  const pages = await docPages(rel);
  if (!hasText(pages)) { toast(NO_TEXT); return null; }
  return {m, c, k, pages, d:aiDoc(c, k), about:`"${m.name}", ${chName(c)}, ${kindName(c, k)}`};
}
async function saAsk(q){
  const x = await readable(); if (!x || SA.live) return;
  const chat = x.d.chat = x.d.chat || [];
  chat.push({r:'u', t:q});
  const nums = bestPages(x.pages, q + ' ' + chat.slice(-4, -1).map(y => y.t).join(' '));
  const system = `You are a patient tutor for a university student studying ${x.about}. Answer from the document pages given. If they don't contain the answer, say so in one line, then give a short general answer. Cite the pages you use as [p.N]. Be clear and concise: short paragraphs, bullet lists, small examples. ${LANG_RULE[saLang()]}`;
  const prompt = `${pagesBlock(x.pages, nums)}\n\nConversation so far:\n${chat.slice(-7, -1).map(y => (y.r === 'u' ? 'Student: ' : 'Tutor: ') + y.t).join('\n') || '(none)'}\n\nStudent: ${q}`;
  SA.live = {id:uid('sq'), text:''}; saveStudy(); saRender();
  aiBump();
  const r = await desk.ai.chat({id:SA.live.id, system, prompt, model:'haiku'});
  SA.live = null;
  chat.push(r.ok ? {r:'a', t:r.text.trim()} : {r:'a', t:'No answer · ' + r.error, err:true});
  x.d.chat = chat.slice(-30); saveStudy(); saRender();
}
if (DESK && desk.ai?.onDelta) desk.ai.onDelta((id, t) => {
  if (SA.live?.id !== id) return;
  SA.live.text += t;
  if (!SA.raf) SA.raf = requestAnimationFrame(() => {
    SA.raf = 0; const b = $('saLive'); if (!b || !SA.live) return;
    b.innerHTML = saMd(SA.live.text); b.classList.remove('wait'); const l = $('saMsgs'); if (l) l.scrollTop = l.scrollHeight;
  });
});

async function saTool(key){
  const x = await readable(); if (!x) return;
  SA.busy = key; saRender();
  try {
    if (key === 'summary') {
      const system = `You write revision summaries of university course material. Output Markdown only: a 2-3 sentence overview, then sections titled (in the output language) Key ideas, Definitions (term: definition), Formulas / algorithms (only if the document has some; algorithms in code blocks), To remember (3-5 bullets). Use the document's own terms and notation. Cite pages as [p.N] on important points. ${LANG_RULE[saLang()]}`;
      const r = await aiAsk(system, `Document: ${x.about}\n\n${fullText(x.pages, 60000)}`, 'sonnet', 300000);
      if (!r.ok) throw new Error(r.error);
      x.d.summary = {t:r.text.trim(), at:Date.now(), lang:saLang()};
      await addToNote(x.c, `## ${saLang() === 'ar' ? 'ملخص' : 'Résumé'} · ${kindName(x.c, x.k)}\n\n${x.d.summary.t.replace(/\[p\.?\s?(\d+)\]/gi, '(p.$1)')}`);
      SA.view = 'summary';
    }
    if (key === 'map') {
      const system = `You turn course material into a mind map. Reply with JSON only, no prose: {"title":"...","children":[{"title":"...","children":[{"title":"..."}]}]}. The root is the chapter's topic. 4 to 7 main branches, each with 2 to 5 sub-points, at most 3 levels below the root, at most 40 nodes. Titles are short (at most 7 words) and use the document's own terms. ${LANG_RULE[saLang()]}`;
      const r = await aiAsk(system, `Document: ${x.about}\n\n${studyInput(x.pages, x.d, 30000)}`, 'sonnet', 240000);
      const tree = r.ok && aiJSON(r.text); if (!tree?.title) throw new Error(r.ok ? 'the answer was not a mind map' : r.error);
      const old = x.d.board && BD.list.find(b => b.id === x.d.board);
      if (old) BD.list.splice(BD.list.indexOf(old), 1);
      const b = mindBoard(tree, `${modShort(x.m)} · ${chName(x.c)}`);
      x.d.board = b.id; x.d.boardAt = Date.now();
      saveStudy(); SA.busy = null;
      return openMind(b.id);
    }
    if (key === 'cards' || key === 'quiz') {
      const system = `You make revision material from course material. Reply with JSON only, no prose: {"cards":[{"q":"...","a":"..."}],"quiz":[{"q":"...","choices":["...","...","...","..."],"answer":0,"why":"..."}]}. 12 flashcards: one idea each, short question, answer in at most 2 sentences. 8 multiple-choice questions: 4 choices, exactly one correct ("answer" is its index), plausible wrong choices, "why" is one sentence ending with the page as [p.N]. Mix definitions, understanding and small applications. ${LANG_RULE[saLang()]}`;
      const r = await aiAsk(system, `Document: ${x.about}\n\n${studyInput(x.pages, x.d, 30000)}`, 'haiku', 180000);
      const j = r.ok && aiJSON(r.text);
      const cards = (j?.cards || []).filter(y => y.q && y.a), quiz = (j?.quiz || []).filter(y => y.q && Array.isArray(y.choices) && y.choices.length >= 2 && y.choices[y.answer] != null);
      if (!cards.length && !quiz.length) throw new Error(r.ok ? 'the answer had no questions' : r.error);
      x.d.study = {cards, quiz, at:Date.now()};
      SA.card = 0; SA.flip = false; SA.qi = 0; SA.picks = []; SA.view = key;
    }
    saveStudy();
  } catch (e) { toast('AI · ' + esc(e.message || e)); }
  SA.busy = null; saRender();
}

async function addToNote(c, md){
  const box = $('sdNote');
  if (box) { box.value = (box.value.trim() ? box.value.trimEnd() + '\n\n' : '') + md + '\n'; await saveChNote(); }
}

// a mind map: the topic in the middle, half the branches to the right and half to the left; on each side
// leaves stack down and a parent sits in the middle of its children
function mindBoard(tree, name){
  const b = {id:uid('b'), name:name.slice(0, 40), cards:[], links:[], view:{x:60, y:60, z:0.8}};
  const COLW = 250, ROWH = 76, W = 200;
  const card = (node, depth, x, y, color) => {
    const c = {id:uid('k'), x:Math.round(x), y:Math.round(y), w:depth === 0 ? 230 : W, h:depth === 0 ? 70 : 54, text:String(node.title).slice(0, 90),
      c:depth === 0 ? '#ebe5d8' : color, shape:depth < 2 ? 'round' : 'note'};
    b.cards.push(c); return c;
  };
  const side = (branches, dir) => {
    let row = 0;
    const place = (node, depth, color) => {
      const kids = (node.children || []).filter(n => n?.title).slice(0, 8);
      const placed = kids.map(n => place(n, depth + 1, color));
      const y = placed.length ? (placed[0].y + placed[placed.length - 1].y) / 2 : row++ * ROWH;
      const c = card(node, depth, dir * depth * COLW - (dir < 0 ? W - 30 : 0), y, color);
      placed.forEach(ch => b.links.push({id:uid('l'), a:c.id, b:ch.id}));
      return c;
    };
    return branches.map(({n, i}) => place(n, 1, STICKY[i % STICKY.length]));
  };
  const all = (tree.children || []).filter(n => n?.title).slice(0, 8).map((n, i) => ({n, i}));
  const size = x => 1 + (x.n.children || []).reduce((a, k) => a + Math.max(1, (k.children || []).length), 0);
  // split so both sides are about the same height
  const right = [], left = []; let hr = 0, hl = 0;
  all.forEach(x => { if (hr <= hl) { right.push(x); hr += size(x); } else { left.push(x); hl += size(x); } });
  const R = side(right, 1), L = side(left, -1);
  const mid = arr => arr.length ? (arr[0].y + arr[arr.length - 1].y) / 2 : 0;
  const shift = mid(R) - mid(L);   // line both sides up on the same centre
  b.cards.filter(c => c.x < 0).forEach(c => { c.y += Math.round(shift); });
  const root = card(tree, 0, -100, mid(R) - 8, '#ebe5d8');
  [...R, ...L].forEach(c => b.links.push({id:uid('l'), a:root.id, b:c.id}));
  BD.list.push(b); saveBoards();
  return b;
}
function openMind(id){
  BD.cur = id; BD.sel = new Set(); saveBoards();
  go('boards');
  setTimeout(() => { if (typeof fitBoard === 'function') fitBoard(); }, 80);
  toast('Mind map ready · drag, edit and connect the cards like any board', [['Back to the PDF', () => go('study')]]);
}

/* ---------- events ---------- */
$('v-study').addEventListener('click', e => {
  const t = e.target.closest('[data-satab]');
  if (t) { SA.tab = t.dataset.satab; store.set('studyTab', SA.tab); if (!STU.data.noteOpen) { STU.data.noteOpen = true; saveStudy(); $('v-study').querySelector('.sd-read')?.classList.add('with-note'); } return saRender(); }
  const lg = e.target.closest('[data-salang]');
  if (lg) { STU.data.aiLang = lg.dataset.salang; saveStudy(); $('v-study').querySelectorAll('[data-salang]').forEach(b => b.classList.toggle('on', b === lg)); return saRender(); }
  const g = e.target.closest('[data-goto]');
  if (g && STU.viewer) { STU.viewer.currentPageNumber = Math.min(+g.dataset.goto, STU.pdf?.numPages || 1); return; }
  const sg = e.target.closest('[data-sasugg]'); if (sg) return saAsk(sg.dataset.sasugg);
  const v = e.target.closest('[data-saview]'); if (v) { SA.view = v.dataset.saview || null; return saRender(); }
  const pk = e.target.closest('[data-sapick]');
  if (pk) { SA.picks[SA.qi] = +pk.dataset.sapick; return saRender(); }
  const a = e.target.closest('[data-sa]')?.dataset.sa; if (!a) return;
  const {c, k} = chapNow(); if (!c) return;
  const d = aiDoc(c, k);
  switch (a) {
    case 'summary': case 'map': case 'cards': case 'quiz': return saTool(a);
    case 'summaryopen': SA.view = 'summary'; return saRender();
    case 'mapopen': return openMind(d.board);
    case 'cardsopen': SA.view = 'cards'; SA.card = 0; SA.flip = false; return saRender();
    case 'quizopen': case 'quizagain': SA.view = 'quiz'; SA.qi = 0; SA.picks = []; return saRender();
    case 'flip': SA.flip = !SA.flip; return saRender();
    case 'cardnext': SA.card = SA.card + 1 < d.study.cards.length ? SA.card + 1 : 0; SA.flip = false; return saRender();
    case 'cardprev': SA.card = Math.max(0, SA.card - 1); SA.flip = false; return saRender();
    case 'quiznext': SA.qi++; return saRender();
    case 'clearchat': d.chat = []; saveStudy(); return saRender();
  }
});
$('v-study').addEventListener('submit', e => {
  if (e.target.id !== 'saAsk') return;
  e.preventDefault();
  const q = e.target.elements.q.value.trim(); if (q) saAsk(q);
});
