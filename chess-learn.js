// Chess Learn tab: short board lessons (chess/lessons.js) and rated puzzles from the Lichess puzzle set (chess/puzzles.js).
const CX_GROUPS = [['basics', 'The basics', 'How every piece moves and the rules that surprise beginners'], ['attacks', 'Attacks and tactics', 'The tricks that win material and games'],
  ['defences', 'Defences', 'Spot the threat, then stop it'], ['endgames', 'Endgames', 'Turn an extra piece into a win'], ['strategy', 'Strategy', 'How to play when there is no trick']];
const CX_THEMES = { mateIn1: 'Mate in 1', mateIn2: 'Mate in 2', mateIn3: 'Mate in 3', fork: 'Fork', pin: 'Pin', skewer: 'Skewer', discoveredAttack: 'Discovered attack', hangingPiece: 'Hanging piece',
  backRankMate: 'Back-rank mate', sacrifice: 'Sacrifice', defensiveMove: 'Defence', doubleCheck: 'Double check', deflection: 'Deflection', smotheredMate: 'Smothered mate', trappedPiece: 'Trapped piece',
  capturingDefender: 'Remove the defender', attraction: 'Attraction', promotion: 'Promotion', advancedPawn: 'Advanced pawn', endgame: 'Endgame', pawnEndgame: 'Pawn endgame', rookEndgame: 'Rook endgame',
  queenEndgame: 'Queen endgame', opening: 'Opening', middlegame: 'Middlegame', kingsideAttack: 'Kingside attack', exposedKing: 'Exposed king', quietMove: 'Quiet move', xRayAttack: 'X-ray',
  zugzwang: 'Zugzwang', intermezzo: 'In-between move', clearance: 'Clearance', interference: 'Interference' };
const CX_THEME_CHIPS = ['mateIn1', 'mateIn2', 'fork', 'pin', 'skewer', 'hangingPiece', 'discoveredAttack', 'backRankMate', 'defensiveMove', 'sacrifice', 'promotion', 'endgame'];
const cxMd = t => esc(t || '').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

CX_T.learn = async body => {
  body.innerHTML = '<div class="pg cx-pg"><p class="cx-sub">Loading…</p></div>';
  try { await cxScript('chess/lessons.js'); } catch { body.innerHTML = '<div class="pg cx-pg"><div class="sd-empty"><b>Lessons are missing</b></div></div>'; return; }
  if (CX.tab !== 'learn' || CX.view) return;
  const L = CH_LESSONS, done = L.filter(l => CX.d.lessons[l.id]?.done).length, P = CX.d.puz;
  const next = L.find(l => !CX.d.lessons[l.id]?.done);
  body.innerHTML = `<div class="pg cx-pg"><header class="pg-h"><div><h1>Learn</h1><p>${done} of ${L.length} lessons done · lessons, then puzzles to practise</p></div></header>
    <div class="cx-lrow">
      ${next ? `<button class="cx-card cx-cont" data-ls="${next.id}"><span class="cx-lpc"><img src="${cxPcDir()}w${next.piece || 'P'}.svg" alt=""></span><span><small>${done ? 'Continue' : 'Start here'}</small><b>${esc(next.title)}</b><small>${esc(next.sub || '')}</small></span><span class="sd-play">${svg('<path d="M8 5.5v13l10.5-6.5z"/>', 18)}</span></button>` : ''}
      <div class="cx-card cx-puz"><div class="cx-puz-h"><span class="cx-lpc"><img src="${cxPcDir()}wN.svg" alt=""></span><div><small>Puzzle rating</small><b>${P.rating}</b><small>${P.n} solved${P.streak >= 2 ? ` · streak ${P.streak}` : ''}</small></div>
        <button class="btn primary" data-pz="">${svg(cxI.bolt, 15)}Puzzles</button></div>
        <div class="chipbar inline">${CX_THEME_CHIPS.map(t => `<button data-pz="${t}">${CX_THEMES[t]}</button>`).join('')}</div></div>
    </div>
    ${CX_GROUPS.map(([g, name, sub]) => { const ls = L.filter(l => l.group === g); if (!ls.length) return ''; const dn = ls.filter(l => CX.d.lessons[l.id]?.done).length;
      return `<section class="cx-lg"><h2>${name} <small>${dn}/${ls.length}</small></h2><p class="cx-sub">${sub}</p><div class="cx-lessons">${ls.map(l => { const s = CX.d.lessons[l.id];
        return `<button class="cx-lesson ${s?.done ? 'done' : ''}" data-ls="${l.id}"><span class="cx-lpc"><img src="${cxPcDir()}w${l.piece || 'P'}.svg" alt=""></span><span class="cx-lt"><b>${esc(l.title)}</b><small>${esc(l.sub || '')}</small></span>${s?.done ? `<span class="cx-ok">${svg(cxI.check, 14)}</span>` : s?.step ? `<small class="cx-lstep">${s.step}/${l.steps.length}</small>` : ''}</button>`; }).join('')}</div></section>`; }).join('')}</div>`;
  body.onclick = e => {
    const l = e.target.closest('[data-ls]'); if (l) return cxOpen({ kind: 'lesson', id: l.dataset.ls, step: 0 });
    const p = e.target.closest('[data-pz]'); if (p) cxOpen({ kind: 'puzzle', theme: p.dataset.pz || null });
  };
};

function cxStageHTML(side){
  return `<div class="cx-play"><div class="cx-stage"><div class="cx-bwrap"><div class="cx-board" id="cxBoard"></div></div></div><aside class="cx-side">${side}</aside></div>`;
}
// FEN with the turn handed back (for lessons where only your pieces move)
function cxTurnTo(fen, side){ const f = fen.split(' '); f[1] = side; f[3] = '-'; return f.join(' '); }

CX_V.lesson = async (body, v) => {
  await cxScript('chess/lessons.js'); const C = await cxLoad();
  const L = CH_LESSONS.find(l => l.id === v.id); if (!L || CX.view !== v) return;
  body.innerHTML = cxStageHTML(`<button class="cx-backlink" data-lv="back">${svg(cxI.back, 15)}Learn</button>
    <div class="cx-card cx-lcard"><div class="cx-lhead"><span class="cx-lpc"><img src="${cxPcDir()}w${L.piece || 'P'}.svg" alt=""></span><div><small>${esc((CX_GROUPS.find(g => g[0] === L.group) || [])[1] || '')}</small><b>${esc(L.title)}</b></div></div>
      <div class="cx-dots" id="cxDots"></div><div class="cx-ltext" id="cxLText"></div><div class="cx-fb" id="cxFb"></div><div class="cx-cacts" id="cxLActs"></div></div>`);
  const b = CX.board = cxBoard($('cxBoard'));
  let st = null, c = null, idx = 0, left = null, ok = false, hintN = 0;
  const S = () => L.steps[v.step];
  function acts(){
    const s = S(), last = v.step === L.steps.length - 1, task = s.solution || s.targets;
    $('cxLActs').innerHTML = `${task && !ok ? `<button class="btn" data-lv="hint">${svg(cxI.bulb, 14)}Hint</button><button class="btn" data-lv="reset">${svg(cxI.retry, 14)}Reset</button>` : ''}
      ${v.step ? `<button class="btn" data-lv="prev">${svg(cxI.back, 14)}</button>` : ''}
      ${!task || ok ? (last ? `<button class="btn primary" data-lv="finish">Finish lesson</button>` : `<button class="btn primary" data-lv="next">Next${svg(cxI.next, 14)}</button>`) : ''}`;
    $('cxDots').innerHTML = L.steps.map((_, i) => `<i class="${i < v.step ? 'done' : i === v.step ? 'on' : ''}"></i>`).join('');
  }
  function fb(t, k){ const el = $('cxFb'); el.className = 'cx-fb ' + (k || ''); el.innerHTML = t ? cxMd(t) : ''; }
  function load(){
    st = S(); idx = 0; ok = false; hintN = 0;
    c = new C(st.fen);
    b.orient !== (st.orient || (st.solution || st.targets ? c.turn() : 'w')) && b.flip(st.orient || (st.solution || st.targets ? c.turn() : 'w'));
    b.arrows = (st.arrows || []).map(a => ({ from: a.slice(0, 2), to: a.slice(2, 4), c: 'g' }));
    b.marks = {}; (st.marks || []).forEach(m => b.marks[m] = 'hl');
    left = st.targets ? new Set(st.targets) : null;
    if (left) left.forEach(t => b.marks[t] = 'star');
    b.badge = null;
    b.set(st.fen, { instant: true, last: null, check: cxKing(c) });
    b.allow(st.solution || st.targets ? cxDests(c) : null);
    $('cxLText').innerHTML = `<p>${cxMd(st.text)}</p>`;
    fb(''); acts();
    const s = CX.d.lessons[L.id] ||= {}; s.step = Math.max(s.step || 0, v.step); cxSave();
  }
  function win(){
    ok = true; b.allow(null); cxSound('good');
    fb(st.done || 'Nice!', 'ok'); acts();
  }
  b.onMove = (f, t, p) => {
    const u = f + t + (p || '');
    let mv; try { mv = c.move({ from: f, to: t, promotion: p }); } catch { return b.set(b.fen); }
    if (left) {
      left.delete(t); delete b.marks[t];
      { try { c.load(cxTurnTo(c.fen(), mv.color), { skipValidation: true }); } catch {} }
      b.set(c.fen(), { last: [f, t], check: cxKing(c) }); cxMoveSound(mv, c);
      if (!left.size) return win();
      return b.allow(cxDests(c));
    }
    const want = st.solution[idx];
    const good = u === want || (!idx && st.alt?.includes(u)) || (st.mate && c.isCheckmate());
    if (!good) {
      c.undo(); cxSound('bad'); b.set(c.fen(), { check: cxKing(c) }); b.allow(cxDests(c));
      return fb(st.hint ? `Not that one. **Hint:** ${st.hint}` : 'Not that one. Try again.', 'no');
    }
    b.set(c.fen(), { last: [f, t], check: cxKing(c) }); cxMoveSound(mv, c);
    if (u !== want || c.isCheckmate() || idx + 1 >= st.solution.length) return win();
    b.allow(null); fb('Good. Keep going…', 'ok');
    setTimeout(() => {
      if (CX.view !== v || st !== S()) return;
      const r = st.solution[idx + 1], m = c.move({ from: r.slice(0, 2), to: r.slice(2, 4), promotion: r[4] });
      b.set(c.fen(), { last: [m.from, m.to], check: cxKing(c) }); cxMoveSound(m, c);
      idx += 2;
      if (idx >= st.solution.length) return win();
      b.allow(cxDests(c));
    }, 550);
  };
  body.querySelector('.cx-side').onclick = e => {
    const a = e.target.closest('[data-lv]')?.dataset.lv; if (!a) return;
    if (a === 'back') { CX.view = null; cxRender(); }
    else if (a === 'next') { v.step++; load(); }
    else if (a === 'prev') { v.step--; load(); }
    else if (a === 'reset') load();
    else if (a === 'hint') {
      hintN++;
      if (st.solution) { const u = st.solution[idx]; if (hintN > 1) b.arrows = [{ from: u.slice(0, 2), to: u.slice(2, 4), c: 'b' }]; else b.marks[u.slice(0, 2)] = 'hl'; b.paint(); }
      if (st.hint) fb(st.hint);
    }
    else if (a === 'finish') {
      const s = CX.d.lessons[L.id] ||= {}; s.done = true; s.step = L.steps.length; cxSave();
      const nx = CH_LESSONS[CH_LESSONS.indexOf(L) + 1];
      $('cxLText').innerHTML = `<p><b>Lesson complete.</b></p>${L.practice ? `<p>Now practise it on real positions from Lichess games.</p>` : ''}`; fb('');
      $('cxLActs').innerHTML = `${L.practice ? `<button class="btn primary" data-lv="practice">${svg(cxI.bolt, 14)}Practise: ${esc(L.practice.label || CX_THEMES[L.practice.theme] || '')}</button>` : ''}${nx ? `<button class="btn${L.practice ? '' : ' primary'}" data-lv="nextlesson">Next: ${esc(nx.title)}</button>` : ''}<button class="btn" data-lv="back">All lessons</button>`;
      cxSound('win');
    }
    else if (a === 'practice') cxOpen({ kind: 'puzzle', theme: L.practice.theme });
    else if (a === 'nextlesson') { const nx = CH_LESSONS[CH_LESSONS.indexOf(L) + 1]; if (nx) cxOpen({ kind: 'lesson', id: nx.id, step: 0 }); }
  };
  CX.key = e => { if (e.key === 'ArrowRight' && (!(st.solution || st.targets) || ok) && v.step < L.steps.length - 1) { v.step++; load(); } else if (e.key === 'ArrowLeft' && v.step) { v.step--; load(); } else return false; };
  load();
};

/* ---------- puzzles ---------- */
function cxPickPuzzle(theme){
  const P = CX.d.puz, seen = new Set(P.done), R = P.rating;
  let pool = CH_PUZ.filter(p => !seen.has(p[0]) && (!theme || p[4].split(' ').includes(theme)));
  if (!pool.length) pool = CH_PUZ.filter(p => !theme || p[4].split(' ').includes(theme));
  for (let w = 120; w < 3000; w *= 1.6) { const near = pool.filter(p => Math.abs(p[3] - R) <= w); if (near.length >= 6 || w > 2000) { pool = near.length ? near : pool; break; } }
  return pool[Math.floor(Math.random() * pool.length)];
}
CX_V.puzzle = async (body, v) => {
  await cxScript('chess/puzzles.js'); const C = await cxLoad();
  if (CX.view !== v) return;
  const P = CX.d.puz;
  body.innerHTML = cxStageHTML(`<button class="cx-backlink" data-pv="back">${svg(cxI.back, 15)}Learn</button>
    <div class="cx-card cx-pzc"><div class="cx-pz-r"><small>Puzzle rating</small><b id="cxPzR">${P.rating}</b><span id="cxPzD"></span></div>
      <div class="cx-status" id="cxPzS"></div><div class="cx-fb" id="cxFb"></div><div class="cx-pz-th" id="cxPzT"></div><div class="cx-cacts" id="cxPzA"></div></div>
    <div class="cx-card"><b class="cx-lbl">Theme</b><div class="chipbar inline">${['', ...CX_THEME_CHIPS].map(t => `<button class="${(v.theme || '') === t ? 'on' : ''}" data-pzt="${t}">${t ? CX_THEMES[t] : 'Mixed'}</button>`).join('')}</div></div>`);
  const b = CX.board = cxBoard($('cxBoard'));
  let pz, c, mv, idx, state, me, hinted;
  const fb = (t, k) => { const el = $('cxFb'); el.className = 'cx-fb ' + (k || ''); el.innerHTML = t ? cxMd(t) : ''; };
  function acts(){
    $('cxPzA').innerHTML = state === 'play' ? `<button class="btn" data-pv="hint">${svg(cxI.bulb, 14)}Hint</button><button class="btn" data-pv="sol">Show solution</button>`
      : `<button class="btn primary" data-pv="next">Next puzzle${svg(cxI.next, 14)}</button>`;
  }
  function result(won){
    if (pz.scored) return; pz.scored = true;
    const n = P.n + (P.fails || 0), K = n < 20 ? 40 : n < 60 ? 28 : 18, E = 1 / (1 + Math.pow(10, (pz[3] - P.rating) / 400));
    const d = Math.round(K * ((won ? 1 : 0) - E));
    P.rating = Math.max(100, P.rating + d);
    if (won) { P.n++; P.streak++; P.best = Math.max(P.best || 0, P.streak); } else { P.fails = (P.fails || 0) + 1; P.streak = 0; }
    P.done.push(pz[0]); P.done = P.done.slice(-3000); cxSave();
    $('cxPzR').textContent = P.rating;
    $('cxPzD').innerHTML = `<span class="cx-gd ${d >= 0 ? 'up' : 'dn'}">${d >= 0 ? '+' : ''}${d}</span>`;
  }
  function reveal(){ $('cxPzT').innerHTML = `<small>Rated ${pz[3]} · ${pz[4].split(' ').filter(t => CX_THEMES[t]).map(t => CX_THEMES[t]).join(' · ')}</small>`; }
  function start(){
    pz = cxPickPuzzle(v.theme); if (!pz) return fb('No puzzle found');
    pz = [...pz]; c = new C(pz[1]); mv = pz[2].split(' '); idx = 0; state = 'wait'; hinted = false;
    me = cxOpp(c.turn());
    if (b.orient !== me) b.flip(me);
    b.arrows = []; b.marks = {}; b.badge = null;
    b.set(c.fen(), { instant: true, last: null, check: cxKing(c) }); b.allow(null);
    $('cxPzS').innerHTML = `Find the best move for <b>${me === 'w' ? 'White' : 'Black'}</b>`;
    $('cxPzD').innerHTML = ''; $('cxPzT').innerHTML = ''; fb(''); acts();
    setTimeout(() => { if (CX.view === v) reply(); }, 650);
  }
  function reply(){
    const u = mv[idx], m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); idx++;
    b.set(c.fen(), { last: [m.from, m.to], check: cxKing(c) }); cxMoveSound(m, c);
    state = 'play'; b.allow(cxDests(c)); acts();
  }
  function solved(){
    state = 'done'; b.allow(null); cxSound('good');
    result(!hinted); fb(hinted ? 'Solved, with a hint.' : 'Solved!', 'ok'); reveal(); acts();
  }
  b.onMove = (f, t, p) => {
    if (state !== 'play') return b.set(b.fen);
    const u = f + t + (p || '');
    let m; try { m = c.move({ from: f, to: t, promotion: p }); } catch { return b.set(b.fen); }
    if (u !== mv[idx] && !c.isCheckmate()) {
      c.undo(); cxSound('bad'); b.set(c.fen(), { check: cxKing(c) }); b.allow(cxDests(c));
      result(false); fb('Not that one. Try again, or look at the solution.', 'no'); return;
    }
    b.set(c.fen(), { last: [f, t], check: cxKing(c) }); cxMoveSound(m, c);
    idx++;
    if (c.isCheckmate() || idx >= mv.length) return solved();
    state = 'wait'; b.allow(null); fb('Good, keep going…', 'ok');
    setTimeout(() => { if (CX.view === v) reply(); }, 450);
  };
  async function solution(){
    hinted = true; result(false); state = 'show'; b.allow(null); acts();
    while (idx < mv.length && CX.view === v) {
      const u = mv[idx], m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); idx++;
      b.arrows = []; b.set(c.fen(), { last: [m.from, m.to], check: cxKing(c) }); cxMoveSound(m, c);
      await cxSleep(750);
    }
    state = 'done'; fb('That was the solution.'); reveal(); acts();
  }
  body.querySelector('.cx-side').onclick = e => {
    const t = e.target.closest('[data-pzt]'); if (t) { v.theme = t.dataset.pzt || null; body.querySelectorAll('[data-pzt]').forEach(x => x.classList.toggle('on', x === t)); return start(); }
    const a = e.target.closest('[data-pv]')?.dataset.pv; if (!a) return;
    if (a === 'back') { CX.view = null; CX.tab = 'learn'; cxRender(); }
    else if (a === 'next') start();
    else if (a === 'sol') solution();
    else if (a === 'hint' && state === 'play') { const u = mv[idx]; if (hinted) b.arrows = [{ from: u.slice(0, 2), to: u.slice(2, 4), c: 'b' }]; else b.marks = { [u.slice(0, 2)]: 'hl' }; hinted = true; b.paint(); }
  };
  CX.key = e => { if (e.key === 'ArrowRight' && state === 'done') start(); else return false; };
  start();
};
