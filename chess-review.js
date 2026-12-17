// Game review like the big chess sites: Stockfish checks every position, each move gets a label from how much
// winning chance it lost, plus accuracy, an eval graph, retry for mistakes and a short Haiku coach note on the key moments.
const CX_CLS = {
  brilliant: { l: 'Brilliant', s: '!!', c: '#26b5ad' }, great: { l: 'Great', s: '!', c: '#5b8fd6' }, best: { l: 'Best', s: svg(cxI.star, 12), c: '#7fb244' },
  excellent: { l: 'Excellent', s: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 12), c: '#8fbf4f' }, good: { l: 'Good', s: svg('<path d="m6 12.5 4 4L18 8.5"/>', 12), c: '#93a88a' },
  book: { l: 'Book', s: svg(cxI.book, 12), c: '#a8865f' }, forced: { l: 'Forced', s: svg('<path d="M5 12h13M13 7l5 5-5 5"/>', 12), c: '#8d929a' },
  inaccuracy: { l: 'Inaccuracy', s: '?!', c: '#e8b83a' }, mistake: { l: 'Mistake', s: '?', c: '#e58a2e' },
  miss: { l: 'Miss', s: svg(cxI.x, 12), c: '#ee6b5f' }, blunder: { l: 'Blunder', s: '??', c: '#d0393a' },
};
const CX_IS = { brilliant: 'is brilliant', great: 'is a great move', best: 'is best', excellent: 'is excellent', good: 'is good', book: 'is a book move', forced: 'is forced', inaccuracy: 'is an inaccuracy', mistake: 'is a mistake', miss: 'is a miss', blunder: 'is a blunder' };
const CX_KEYS = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'];
const CX_BAD = ['inaccuracy', 'mistake', 'miss', 'blunder'];
const CX_DEPTH = 14, CX_RUN = {};
const cxIco = k => `<span class="cx-cls" style="--k:${CX_CLS[k].c}">${CX_CLS[k].s}</span>`;

// a piece moved where something cheaper can take it, or left with no defender, for less than it is worth
function cxSac(C, fen, uci){
  const c = new C(fen), m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const v = CX_VAL[m.piece], cv = m.captured ? CX_VAL[m.captured] : 0;
  if (v < 3 || v - cv < 2) return false;
  const att = c.attackers(m.to, c.turn()); if (!att.length) return false;
  const def = c.attackers(m.to, m.color).length;
  const low = Math.min(...att.map(sq => { const t = c.get(sq).type; return t === 'k' ? (def ? 99 : 0) : CX_VAL[t]; }));
  return low < v || !def;
}
const cxAccOf = loss => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
function cxGameAcc(list){
  if (!list.length) return null;
  const mean = list.reduce((a, b) => a + b, 0) / list.length, harm = list.length / list.reduce((a, b) => a + 1 / Math.max(1, b), 0);
  return (mean + harm) / 2;
}
// a rough "played like" number from accuracy; it is a feel, not a measurement
function cxAccElo(a){
  const T = [[0, 100], [40, 300], [55, 600], [65, 900], [72, 1200], [78, 1500], [84, 1800], [89, 2100], [93, 2400], [96, 2700], [100, 3000]];
  for (let i = 1; i < T.length; i++) if (a <= T[i][0]) { const [a0, e0] = T[i - 1], [a1, e1] = T[i]; return Math.round((e0 + (a - a0) / (a1 - a0) * (e1 - e0)) / 50) * 50; }
  return 3000;
}

function cxAnalyse(rec, onp){
  if (rec.rev?.v === 1) return Promise.resolve(rec.rev);
  const run = CX_RUN[rec.id] ||= { p: null, on: null, i: 0, n: rec.uci.length + 1 };
  if (onp) run.on = onp;
  return run.p ||= (async () => {
    if (!(await cxEnsure())) throw new Error('no engine');
    const C = await cxLoad(), book = await cxBook();
    const c = new C(), fens = [c.fen()], legal = [];
    for (const u of rec.uci) { legal.push(c.moves().length); c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); fens.push(c.fen()); }
    const ev = [];
    for (let i = 0; i < fens.length; i++) {
      const p = new C(fens[i]), w = p.turn() === 'w' ? 1 : -1;
      if (p.isCheckmate()) ev.push({ cp: -10000 * w });
      else if (p.isStalemate() || p.isInsufficientMaterial()) ev.push({ cp: 0 });
      else {
        const r = await cxGo({ fen: fens[i], depth: CX_DEPTH, multipv: 2 }), [l1, l2] = r.lines;
        ev.push({ cp: l1 ? cxCp(l1) * w : 0, best: r.best, pv: (l1?.pv || []).slice(0, 6), cp2: l2 ? cxCp(l2) * w : null });
      }
      run.i = i + 1; run.on?.(run.i, fens.length);
    }
    let inBook = true;
    const moves = rec.uci.map((u, i) => {
      const side = new C(fens[i]).turn(), s = side === 'w' ? 1 : -1, a = ev[i], b = ev[i + 1];
      const before = cxWin(s * a.cp), after = cxWin(s * b.cp), loss = Math.max(0, before - after), isBest = a.best === u;
      inBook = inBook && i < 30 && book.has(cxEpd(fens[i + 1]));
      let k;
      if (inBook) k = 'book';
      else if (legal[i] === 1) k = 'forced';
      else if ((isBest || loss < 2) && after > 45 && before < 92 && cxSac(C, fens[i], u)) k = 'brilliant';
      else if (isBest && a.cp2 != null && before - cxWin(s * a.cp2) >= 18 && before < 88 && after > 40) k = 'great';
      else if (isBest) k = 'best';
      else if (loss <= 2) k = 'excellent';
      else if (loss <= 5) k = 'good';
      else if (loss <= 10) k = 'inaccuracy';
      else if (loss <= 20) k = 'mistake';
      else k = 'blunder';
      if (before >= 97 && after >= 90 && CX_BAD.includes(k)) k = 'good';   // still completely winning
      return { k, loss: Math.round(loss * 10) / 10, side };
    });
    moves.forEach((m, i) => { if (i && ['mistake', 'blunder'].includes(moves[i - 1].k) && CX_BAD.includes(m.k) && m.loss >= 8) m.k = 'miss'; });
    const acc = {}, elo = {};
    for (const sd of ['w', 'b']) { const a = cxGameAcc(moves.filter(m => m.side === sd && m.k !== 'book' && m.k !== 'forced').map(m => cxAccOf(m.loss))); acc[sd] = a == null ? null : Math.round(a * 10) / 10; elo[sd] = a == null ? null : cxAccElo(a); }
    rec.rev = { v: 1, at: Date.now(), cp: ev.map(e => e.cp), best: ev.map(e => e.best || null), pv: ev.map(e => e.pv || []), moves, acc, elo };
    cxSave();
    return rec.rev;
  })().finally(() => { delete CX_RUN[rec.id]; });
}
function cxReview(rec, ply){
  if (!rec) return;
  cxOpen({ kind: 'review', id: rec.id, ply: ply ?? 0 });
}

// UCI line → SAN list from a position, stopping at anything illegal
function cxSans(C, fen, line){
  const c = new C(fen), out = [];
  for (const u of line) { try { out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; } }
  return out;
}
function cxSay(k, san, best, mine){
  const you = mine ? 'You' : 'They';
  return { brilliant: `A sacrifice that works. ${san} gives up material for something better.`, great: `${san} was the only strong move here. ${mine ? 'Well found.' : ''}`,
    best: `${san} is the engine's top choice.`, excellent: `Very close to the best move.`, good: `A fine move. ${best} was a bit stronger.`, book: `A known opening move.`,
    forced: `The only legal move.`, inaccuracy: `Not the most precise. ${best} was better.`, mistake: `This gives away part of the advantage. ${best} was better.`,
    miss: `${you} missed the chance to punish the last move: ${best} was the move.`, blunder: `A big slip. ${best} was much better.` }[k].trim();
}

CX_V.review = async (body, v) => {
  const rec = CX.d.games.find(g => g.id === v.id);
  if (!rec) { CX.view = null; return cxRender(); }
  const C = await cxLoad();
  if (CX.view !== v) return;
  if (!rec.rev) {
    body.innerHTML = `<div class="cx-wait"><div class="cx-card"><h3>Reviewing your game</h3><p class="cx-sub">Stockfish checks every move (depth ${CX_DEPTH}).</p>
      <div class="cx-meter big"><i id="cxRevBar" style="width:0%"></i></div><small id="cxRevTxt">Starting…</small></div></div>`;
    try {
      await cxAnalyse(rec, (i, n) => { const b = $('cxRevBar'), t = $('cxRevTxt'); if (b) { b.style.width = Math.round(i / n * 100) + '%'; t.textContent = `Position ${i} of ${n}`; } });
    } catch (e) { body.innerHTML = `<div class="cx-wait"><div class="cx-card"><h3>Review failed</h3><p class="cx-sub">${esc(e.message)}</p></div></div>`; return; }
    if (CX.view === v) cxRender();
    return;
  }
  const R = rec.rev, me = rec.me, them = cxOpp(me), fens = [new C().fen()];
  { const c = new C(); for (const u of rec.uci) { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); fens.push(c.fen()); } }
  const N = rec.uci.length, cnt = s => Object.fromEntries(CX_KEYS.map(k => [k, R.moves.filter(m => m.side === s && m.k === k).length]));
  const cm = cnt(me), ct = cnt(them);
  body.innerHTML = `<div class="cx-play cx-rev">
    <div class="cx-stage">
      <div class="cx-pbar">${cxOwl(rec.bot.name, 36)}<span class="cx-pb-n"><b>${esc(rec.bot.name)}</b> <small>${rec.bot.elo}</small></span><span class="cx-acc-p">${R.acc[them] ?? '–'}</span></div>
      <div class="cx-bwrap"><div class="cx-eval" id="cxEval"></div><div class="cx-board" id="cxBoard"></div></div>
      <div class="cx-pbar"><span class="cx-me">${svg('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>', 20)}</span><span class="cx-pb-n"><b>You</b> <small>${rec.before}</small></span><span class="cx-acc-p me">${R.acc[me] ?? '–'}</span></div>
      <div class="cx-nav"><button class="btn icon" data-rv="first">${svg(cxI.first, 16)}</button><button class="btn icon" data-rv="prev">${svg(cxI.back, 16)}</button>
        <button class="btn icon" data-rv="next">${svg(cxI.next, 16)}</button><button class="btn icon" data-rv="last">${svg(cxI.last, 16)}</button>
        <button class="btn" data-rv="key">Next key moment</button></div>
    </div>
    <aside class="cx-side">
      <button class="cx-backlink" data-rv="back">${svg(cxI.back, 15)}${rec.mode === 'ranked' ? 'Ranked' : 'Practice'} · ${rec.res === 'win' ? 'Won' : rec.res === 'loss' ? 'Lost' : 'Draw'} · ${new Date(rec.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</button>
      <div class="cx-card cx-coach"><span class="cx-cav">${cxOwl('coach', 42)}</span><div class="cx-bubble" id="cxCoach"></div></div>
      ${DESK ? `<button class="btn cx-askc" data-rv="ask">${svg('<path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-4.5 3.5v-3.5a2 2 0 0 1-1-1.7z"/>', 15)}Ask the coach about this game</button>` : ''}
      <div class="cx-card cx-accs"><div><small>Your accuracy</small><b>${R.acc[me] ?? '–'}</b><small>played like ~${R.elo[me] ?? '–'}</small></div><div><small>${esc(rec.bot.name)}</small><b>${R.acc[them] ?? '–'}</b><small>~${R.elo[them] ?? '–'}</small></div></div>
      <div class="cx-graph" id="cxGraph"></div>
      <div class="cx-card cx-counts"><table><thead><tr><th></th><th>You</th><th>${esc(rec.bot.name)}</th></tr></thead><tbody>${CX_KEYS.map(k => `<tr class="${cm[k] || ct[k] ? '' : 'zero'}"><td>${cxIco(k)}${CX_CLS[k].l}</td><td>${cm[k]}</td><td>${ct[k]}</td></tr>`).join('')}</tbody></table></div>
      <ol class="cx-moves rev" id="cxMoves"></ol>
    </aside></div>`;
  const b = CX.board = cxBoard($('cxBoard'), { orient: me });
  let ply = Math.min(v.ply || 0, N), retry = null;
  const graph = $('cxGraph');
  {
    const pts = R.cp.map((cp, i) => [i / Math.max(1, N) * 100, 100 - cxWin(cp)]);
    const line = pts.map(p => p.join(',')).join(' ');
    graph.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon class="w" points="0,100 ${line} 100,100"/><line class="mid" x1="0" y1="50" x2="100" y2="50"/><polyline class="ln" points="${line}"/><line class="cur" id="cxGCur" y1="0" y2="100"/></svg>
      ${R.moves.map((m, i) => ['brilliant', 'great', 'mistake', 'miss', 'blunder'].includes(m.k) ? `<i class="cx-gdot" style="left:${pts[i + 1][0]}%;top:${pts[i + 1][1]}%;--k:${CX_CLS[m.k].c}"></i>` : '').join('')}
      <span class="cx-gtip" id="cxGTip" hidden></span>`;
    const at = e => { const r = graph.getBoundingClientRect(); return Math.max(0, Math.min(N, Math.round((e.clientX - r.left) / r.width * N))); };
    graph.onmousemove = e => {
      const i = at(e), t = $('cxGTip'), r = graph.getBoundingClientRect();
      t.hidden = false; t.style.left = (i / Math.max(1, N) * r.width) + 'px';
      t.innerHTML = i ? `<b>${Math.ceil(i / 2)}${i % 2 ? '.' : '...'} ${rec.sans[i - 1]}</b> ${cxFmt(R.cp[i])}${R.moves[i - 1] ? ` · ${CX_CLS[R.moves[i - 1].k].l}` : ''}` : `Start ${cxFmt(R.cp[0])}`;
    };
    graph.onmouseleave = () => { $('cxGTip').hidden = true; };
    graph.onclick = e => show(at(e));
  }
  function movesHTML(){
    let h = '';
    for (let i = 0; i < N; i += 2) h += `<li><i>${i / 2 + 1}.</i>${[i, i + 1].map(j => j < N ? `<span data-ply="${j + 1}" class="${ply === j + 1 ? 'on' : ''}">${CX_BAD.includes(R.moves[j].k) || ['brilliant', 'great'].includes(R.moves[j].k) ? cxIco(R.moves[j].k) : ''}${rec.sans[j]}</span>` : '<span></span>').join('')}</li>`;
    return h;
  }
  function coach(){
    const el = $('cxCoach'); if (!el) return;
    if (retry) {
      el.innerHTML = `<b>${retry.state === 'ok' ? `${cxIco('best')}Correct!` : 'Your turn: find a better move'}</b><p>${retry.state === 'ok' ? retry.msg : retry.state === 'no' ? 'Not that one. Try again.' : 'The position before your mistake.'}</p>
        <div class="cx-cacts">${retry.state === 'ok' ? '' : '<button class="btn" data-rv="answer">Show answer</button>'}<button class="btn" data-rv="stopretry">Back to review</button></div>`;
      return;
    }
    if (!ply) {
      const sum = R.ai?.summary;
      el.innerHTML = `<b>${rec.res === 'win' ? 'You won' : rec.res === 'loss' ? 'You lost' : 'Draw'} · ${esc(rec.reason)}</b>${rec.opening ? `<p class="cx-op">${svg(cxI.book, 13)}${esc(rec.opening)}</p>` : ''}
        <p>${sum ? esc(sum) : CFG.chCoach && R.aiState === 'busy' ? '<span class="cx-think"><i></i><i></i><i></i></span>The coach is reading your game…' : 'Use the arrows or click a move. Key moments are marked on the graph.'}</p>
        <div class="cx-cacts"><button class="btn primary" data-rv="key">Start with the key moments</button></div>`;
      return;
    }
    const i = ply - 1, m = R.moves[i], mine = m.side === me, san = rec.sans[i];
    const best = R.best[i] ? cxSans(C, fens[i], [R.best[i]])[0] : '';
    const ai = R.ai?.moments?.find(x => x.ply === ply)?.text;
    el.innerHTML = `<b>${cxIco(m.k)}${san} ${CX_IS[m.k]}</b><span class="cx-ev">${cxFmt(R.cp[ply])}</span>
      <p>${esc(cxSay(m.k, san, best, mine))}${ai ? `</p><p class="cx-ai">${esc(ai)}` : ''}</p>
      ${mine && CX_BAD.includes(m.k) ? `<div class="cx-cacts"><button class="btn primary" data-rv="retry">${svg(cxI.retry, 14)}Retry</button>${best ? `<button class="btn" data-rv="showbest">Show ${best}</button>` : ''}</div>` : ''}`;
  }
  function show(p){
    retry = null;
    ply = Math.max(0, Math.min(N, p)); v.ply = ply;
    const i = ply - 1, m = R.moves[i];
    b.arrows = [];
    if (m && R.best[i] && R.best[i] !== rec.uci[i] && m.k !== 'book') b.arrows.push({ from: R.best[i].slice(0, 2), to: R.best[i].slice(2, 4), c: 'g' });
    b.badge = m ? { sq: rec.uci[i].slice(2, 4), html: cxIco(m.k) } : null;
    const c = new C(fens[ply]);
    b.allow(null);
    b.set(fens[ply], { last: m ? [rec.uci[i].slice(0, 2), rec.uci[i].slice(2, 4)] : null, check: cxKing(c) });
    cxEvalBar($('cxEval'), R.cp[ply]); $('cxEval').classList.toggle('fl', me === 'b');
    const cur = $('cxGCur'); if (cur) { const x = ply / Math.max(1, N) * 100; cur.setAttribute('x1', x); cur.setAttribute('x2', x); }
    const ml = $('cxMoves'); ml.innerHTML = movesHTML(); const on = ml.querySelector('.on'); if (on) ml.scrollTop = on.offsetTop - ml.clientHeight / 2;
    coach();
  }
  function nextKey(){
    for (let p = ply + 1; p <= N; p++) { const m = R.moves[p - 1]; if (m.side === me && (CX_BAD.includes(m.k) || ['brilliant', 'great'].includes(m.k))) return show(p); }
    toast('No more key moments');
  }
  function startRetry(){
    const i = ply - 1; retry = { i, state: 'try', tries: 0 };
    b.arrows = []; b.badge = null;
    const c = new C(fens[i]);
    b.set(fens[i], { last: i ? [rec.uci[i - 1].slice(0, 2), rec.uci[i - 1].slice(2, 4)] : null, check: cxKing(c) });
    b.allow(cxDests(c)); coach();
  }
  b.onMove = async (f, t, pr) => {
    if (!retry) return;
    const i = retry.i, u = f + t + (pr || ''), c = new C(fens[i]);
    let mv; try { mv = c.move({ from: f, to: t, promotion: pr }); } catch { return b.set(b.fen); }
    b.set(c.fen(), { last: [f, t], check: cxKing(c) }); b.allow(null);
    cxMoveSound(mv, c);
    const s = me === 'w' ? 1 : -1, target = cxWin(s * R.cp[i]);
    let okay = u === R.best[i];
    if (!okay) { try { const r = await cxGo({ fen: c.fen(), depth: 12 }); okay = target - cxWin(-cxCp(r.lines[0])) <= 5; } catch {} }
    if (!retry) return;
    if (okay) { retry.state = 'ok'; retry.msg = u === R.best[i] ? `${mv.san} is the best move.` : `${mv.san} works too.`; cxSound('good'); coach(); return; }
    retry.state = 'no'; retry.tries++; cxSound('bad'); coach();
    await cxSleep(700);
    if (!retry) return;
    b.set(fens[i], { last: null, check: cxKing(new C(fens[i])) }); b.allow(cxDests(new C(fens[i])));
  };
  body.querySelector('.cx-rev').addEventListener('click', e => {
    const p = e.target.closest('[data-ply]'); if (p) return show(+p.dataset.ply);
    const a = e.target.closest('[data-rv]')?.dataset.rv; if (!a) return;
    if (a === 'first') show(0); else if (a === 'prev') show(ply - 1); else if (a === 'next') show(ply + 1); else if (a === 'last') show(N);
    else if (a === 'key') nextKey();
    else if (a === 'back') { CX.view = null; CX.tab = CX.g?.id === rec.id ? 'play' : 'games'; cxRender(); }
    else if (a === 'ask') { CX.cgame = rec.id; cxTab('coach'); }
    else if (a === 'retry') startRetry();
    else if (a === 'stopretry') show(ply);
    else if (a === 'answer' && retry) { const i = retry.i; show(i + 1); b.arrows = [{ from: R.best[i].slice(0, 2), to: R.best[i].slice(2, 4), c: 'g' }]; b.paint(); }
    else if (a === 'showbest') { const i = ply - 1; b.set(fens[i], { last: null }); b.badge = null; b.arrows = [{ from: R.best[i].slice(0, 2), to: R.best[i].slice(2, 4), c: 'g' }]; b.paint(); }
  });
  CX.key = e => {
    if (e.key === 'ArrowLeft') show(ply - 1); else if (e.key === 'ArrowRight') show(ply + 1);
    else if (e.key === 'Home') show(0); else if (e.key === 'End') show(N); else return false;
  };
  show(ply);
  cxCoachAI(rec, fens, C).then(() => { if (CX.view === v && !retry) coach(); });
};

// One small Haiku call per game: the engine's facts go in, plain words come out. Cached on the game.
async function cxCoachAI(rec, fens, C){
  const R = rec.rev;
  if (!CFG.chCoach || !DESK || R.ai || R.aiState === 'busy' || R.aiState === 'fail') return;
  const me = rec.me, { pick, facts } = cxFacts(rec, fens, C);
  const system = cxCoachSys(rec);
  return cxCoachCall(rec, R, me, pick, facts, system);
}
// the engine's view of your key moments, as plain lines a model can't misread
function cxFacts(rec, fens, C){
  const R = rec.rev, me = rec.me, pick = R.moves.map((m, i) => ({ ...m, i })).filter(m => m.side === me);
  const bad = pick.filter(m => CX_BAD.includes(m.k)).sort((a, b) => b.loss - a.loss).slice(0, 5);
  const good = pick.filter(m => ['brilliant', 'great'].includes(m.k)).slice(0, 2);
  const keys = [...bad, ...good].sort((a, b) => a.i - b.i);
  const s = me === 'w' ? 1 : -1, pct = cp => Math.round(cxWin(s * cp));
  const lead = (fen, line) => { const c = new C(fen); for (const u of line) { try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; } } return cxMaterial(c.fen()).lead * s; };
  const facts = keys.map(m => {
    const i = m.i, bestLine = cxSans(C, fens[i], R.pv[i]).slice(0, 5), reply = cxSans(C, fens[i + 1], R.pv[i + 1]).slice(0, 4);
    return `ply ${i + 1} (your move ${Math.floor(i / 2) + 1} as ${me === 'w' ? 'White' : 'Black'}): you played ${rec.sans[i]}, labelled ${CX_CLS[m.k].l}. Your winning chance went ${pct(R.cp[i])}% -> ${pct(R.cp[i + 1])}%.` +
      (R.best[i] && R.best[i] !== rec.uci[i] ? ` Engine best: ${bestLine.join(' ')} (material for you after that line: ${lead(fens[i], R.pv[i]) >= 0 ? '+' : ''}${lead(fens[i], R.pv[i])}).` : '') +
      (reply.length ? ` After your move the opponent's best line: ${reply.join(' ')} (material for you after it: ${lead(fens[i + 1], R.pv[i + 1]) >= 0 ? '+' : ''}${lead(fens[i + 1], R.pv[i + 1])}).` : '');
  });
  return { pick, facts };
}
const cxCoachSys = rec => `You are a warm, concise chess coach for a beginner rated about ${rec.before}. Explain in plain English for someone who just learned the rules. Use ONLY the facts and move lines given, which come from Stockfish; never invent other moves, threats or tactics. Say piece names (knight, bishop) rather than letters when it reads better. No emojis, no markdown. Reply with JSON only: {"summary":"2-3 sentences about the whole game and one thing to practise next","moments":[{"ply":number,"text":"at most 35 words: what the move allowed or missed, and the idea of the better move"}]}`;
// the game in a few lines: result, opening, accuracy, moves, then the engine facts
function cxGameText(rec, pick, facts){
  const R = rec.rev, me = rec.me;
  return `Game: you played ${me === 'w' ? 'White' : 'Black'} against a bot rated ${rec.bot.elo}. Result: ${rec.res} (${rec.reason}) after ${rec.uci.length} plies. Opening: ${rec.opening || 'unknown'}. Accuracy: you ${R.acc[me]}, bot ${R.acc[cxOpp(me)]}. Your mistakes: ${pick.filter(m => CX_BAD.includes(m.k)).length}.
Moves: ${rec.sans.map((x, i) => (i % 2 ? '' : (i / 2 + 1) + '. ') + x).join(' ')}
Key moments:
${facts.join('\n') || 'none (a clean game)'}`;
}
async function cxCoachCall(rec, R, me, pick, facts, system){
  const prompt = cxGameText(rec, pick, facts);
  R.aiState = 'busy';
  try {
    const r = await desk.ai.ask({ system, prompt, model: 'haiku', timeout: 60000 });
    if (!r.ok) throw new Error(r.error);
    const j = JSON.parse(r.text.slice(r.text.indexOf('{'), r.text.lastIndexOf('}') + 1));
    R.ai = { summary: String(j.summary || ''), moments: (j.moments || []).map(x => ({ ply: +x.ply, text: String(x.text || '') })) };
    delete R.aiState; cxSave();
  } catch (e) { R.aiState = 'fail'; R.aiErr = String(e.message || e).slice(0, 200); }
}

/* ---------- Games tab: history and rating ---------- */
CX_T.games = body => {
  const games = CX.d.games, ranked = cxRanked(), rec = cxRecord(), r = CX.d.rating;
  const pts = ranked.slice(0, 60).reverse().map(g => g.after);
  if (ranked.length) pts.unshift(ranked[Math.min(59, ranked.length - 1)].before);
  body.innerHTML = `<div class="pg cx-pg"><header class="pg-h"><div><h1>Games</h1><p>${games.length ? `${games.length} game${games.length > 1 ? 's' : ''} · ranked ${rec.w}W ${rec.l}L ${rec.d}D` : 'Your games show up here'}</p></div></header>
    ${r != null ? `<div class="cx-gtop"><div class="cx-card cx-rank sm">${cxBadge(cxRank(r).t, 46)}<div><small>Rating</small><b>${r}</b><small>${cxRank(r).name} · peak ${CX.d.peak || r}</small></div></div>
      <div class="cx-card cx-rchart" id="cxRChart">${pts.length > 1 ? '' : '<p class="cx-sub">Play ranked games to see your rating line.</p>'}</div></div>` : ''}
    <div class="cx-glist">${games.map(g => `<button class="cx-grow" data-gid="${g.id}"><span class="cx-res ${g.res}">${g.res === 'win' ? 'W' : g.res === 'loss' ? 'L' : 'D'}</span>
      <span class="cx-gw"><b>vs ${esc(g.bot.name)} <small>${g.bot.elo}</small></b><small>${g.mode === 'ranked' ? 'Ranked' : 'Practice'}${g.tc ? ' · ' + g.tc : ''} · ${esc(g.reason)} · ${Math.ceil(g.uci.length / 2)} moves${g.opening ? ' · ' + esc(g.opening) : ''}</small></span>
      ${g.rev ? `<span class="cx-gacc"><b>${g.rev.acc[g.me] ?? '–'}</b><small>accuracy</small></span>` : '<span class="cx-gacc"><small>not reviewed</small></span>'}
      ${g.mode === 'ranked' ? `<span class="cx-gd ${g.delta >= 0 ? 'up' : 'dn'}">${g.delta >= 0 ? '+' : ''}${g.delta}</span>` : '<span class="cx-gd"></span>'}
      <small class="cx-gdate">${new Date(g.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small></button>`).join('') || `<div class="sd-empty"><b>No games yet</b><span>Find a ranked match in the Play tab.</span></div>`}</div></div>`;
  body.querySelector('.cx-glist').onclick = e => { const g = e.target.closest('[data-gid]'); if (g) cxReview(games.find(x => x.id === g.dataset.gid)); };
  const ch = $('cxRChart');
  if (ch && pts.length > 1) {
    const lo = Math.min(...pts) - 20, hi = Math.max(...pts) + 20, W = 600, H = 120, X = i => i / (pts.length - 1) * W, Y = v => H - (v - lo) / (hi - lo) * H;
    const grid = [lo + 20, (lo + hi) / 2, hi - 20].map(v => Math.round(v));
    ch.innerHTML = `<small class="cx-rch-t">Rating, last ${pts.length - 1} ranked games</small><div class="cx-rch"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${grid.map(v => `<line class="gl" x1="0" x2="${W}" y1="${Y(v)}" y2="${Y(v)}"/>`).join('')}
      <polyline class="ln" points="${pts.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}"/></svg>${grid.map(v => `<span class="cx-rch-y" style="top:${Y(v) / H * 100}%">${v}</span>`).join('')}
      <i class="cx-rch-dot" id="cxRDot" hidden></i><span class="cx-gtip" id="cxRTip" hidden></span></div>`;
    const box = ch.querySelector('.cx-rch');
    box.onmousemove = e => {
      const r = box.getBoundingClientRect(), i = Math.max(0, Math.min(pts.length - 1, Math.round((e.clientX - r.left) / r.width * (pts.length - 1))));
      const d = $('cxRDot'), t = $('cxRTip'); d.hidden = t.hidden = false;
      d.style.left = t.style.left = (i / (pts.length - 1) * 100) + '%'; d.style.top = (Y(pts[i]) / H * 100) + '%';
      t.textContent = i ? `Game ${i}: ${pts[i]} (${pts[i] - pts[i - 1] >= 0 ? '+' : ''}${pts[i] - pts[i - 1]})` : `Start: ${pts[0]}`;
    };
    box.onmouseleave = () => { $('cxRDot').hidden = $('cxRTip').hidden = true; };
  }
};
