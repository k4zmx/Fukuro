// Chess Coach tab: a chat with Haiku that knows your rating, recent games and lessons, and can take one reviewed game
// with Stockfish's facts attached. Also the "Board & pieces" screen (piece set, board colours, sounds).
CX.chat = store.get('cxChat', []);
// models put blank lines between list items, which would restart the numbering at 1
const cxMdc = t => mdToHtml(t.replace(/\n\n+(?=(\d+\.|[-*]) )/g, '\n'));
CX.clive = null;
const cxChatSave = () => store.set('cxChat', CX.chat.slice(-40));

// what the coach knows about you, kept short
function cxCoachCtx(){
  const r = CX.d.rating, rec = cxRecord(), P = CX.d.puz;
  const done = typeof CH_LESSONS !== 'undefined' ? CH_LESSONS.filter(l => CX.d.lessons[l.id]?.done).map(l => l.title) : Object.keys(CX.d.lessons).filter(k => CX.d.lessons[k].done);
  const games = CX.d.games.slice(0, 5).map(g => `${g.res} vs bot ${g.bot.elo} as ${g.me === 'w' ? 'White' : 'Black'} (${g.reason}, ${Math.ceil(g.uci.length / 2)} moves${g.opening ? ', ' + g.opening : ''}${g.rev ? `, accuracy ${g.rev.acc[g.me]}, ${g.rev.moves.filter(m => m.side === g.me && ['mistake', 'blunder', 'miss'].includes(m.k)).length} mistakes/blunders` : ''})`);
  const rep = typeof CH_OPENINGS !== 'undefined' ? CX.d.rep.map(id => CH_OPENINGS.find(o => o.id === id)?.name).filter(Boolean) : [];
  return `The player: rating ${r ?? 'not set'}${r != null ? ` (${cxRank(r).name})` : ''}, ranked record ${rec.w}W ${rec.l}L ${rec.d}D, puzzle rating ${P.rating} (${P.n} solved).
Lessons finished (${done.length}): ${done.slice(-12).join(', ') || 'none yet'}.
Next lessons in order (use these exact names): ${typeof CH_LESSONS !== 'undefined' ? CH_LESSONS.filter(l => !CX.d.lessons[l.id]?.done).slice(0, 8).map(l => l.title).join(', ') : 'see the Learn tab'}.
Last games: ${games.join('; ') || 'none yet'}.
Opening repertoire: ${rep.join(', ') || 'none chosen'}.
The app has tabs: Play (ranked bots and practice), Learn (lessons on basics, attacks, defences, endgames, strategy, plus themed puzzles), Openings (41 openings with a drill), Games (history and reviews).`;
}
const cxCoachSystem = () => `You are the chess coach inside Fukurō, a desktop app. The player is a beginner learning from zero; explain simply, like a patient friend. Plain English, short answers (under 150 words unless asked for more), **bold** and short lists are fine, no emojis.
You cannot see a board and you are not a chess engine: never invent concrete variations or claim what a specific position contains unless it is in the game data given, and do not name a tactic (fork, pin, skewer…) unless the given line clearly shows it. When a question needs calculation on a position you don't have, say so and point to the review (Retry, best-move arrows) or a Hint in practice. Suggest concrete next steps inside the app (a lesson, a puzzle theme, an opening drill) when useful.
${cxCoachCtx()}`;

async function cxCoachSend(text){
  text = text.trim(); if (!text || CX.clive) return;
  if (!aiReady()) return toast('Claude Code is not signed in on this PC');
  let gameTxt = '';
  const rec = CX.cgame && CX.d.games.find(g => g.id === CX.cgame);
  CX.chat = CX.chat.filter(m => !m.err);
  CX.chat.push({ r: 'u', t: text, g: rec ? rec.id : null }); cxChatSave();
  CX.clive = { id: uid('cq'), text: '' };
  cxCoachDraw();
  if (rec) {
    try {
      if (!rec.rev) { CX.clive.note = 'Reviewing the game first…'; cxCoachDraw(); await cxAnalyse(rec); delete CX.clive.note; }
      const C = await cxLoad(), c = new C(), fens = [c.fen()];
      for (const u of rec.uci) { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); fens.push(c.fen()); }
      const { pick, facts } = cxFacts(rec, fens, C);
      gameTxt = `\n\nThe game we are talking about (engine facts from Stockfish):\n${cxGameText(rec, pick, facts)}\n`;
    } catch {}
  }
  const hist = CX.chat.slice(-10).map(m => `${m.r === 'u' ? 'Player' : 'Coach'}: ${m.t}`).join('\n\n');
  const r = await desk.ai.chat({ id: CX.clive.id, system: cxCoachSystem() + gameTxt, prompt: hist + '\n\nCoach:', model: 'haiku' });
  CX.clive = null;
  if (r.ok) CX.chat.push({ r: 'a', t: r.text.trim() });
  else CX.chat.push({ r: 'a', t: /missing|not logged|login/i.test(r.error) ? 'Claude Code is not signed in on this PC.' : `No answer (${r.error})`, err: true });
  cxChatSave(); cxCoachDraw();
}
let cxCRaf = 0;
if (DESK && desk.ai?.onDelta) desk.ai.onDelta((id, t) => {
  if (CX.clive?.id !== id) return;
  CX.clive.text += t;
  if (!cxCRaf) cxCRaf = requestAnimationFrame(() => {
    cxCRaf = 0;
    const b = $('cxCLive'); if (!b || !CX.clive) return;
    b.innerHTML = cxMdc(CX.clive.text); b.classList.remove('wait'); cxCoachScroll();
  });
});
function cxCoachScroll(){ const s = $('cxCMsgs'); if (s) s.scrollTop = s.scrollHeight; }
const CX_ASK = ['What should I practise this week?', 'Explain my last game', 'How do I stop losing pieces for free?', 'Which opening should I learn as White?', 'How do I checkmate with a king and rook?'];
function cxCoachDraw(){
  const box = $('cxCMsgs'); if (!box) return;
  const rec = CX.cgame && CX.d.games.find(g => g.id === CX.cgame);
  $('cxCAbout').innerHTML = rec ? `<span class="cx-about">${svg(cxI.book, 13)}About: vs ${esc(rec.bot.name)} · ${rec.res === 'win' ? 'won' : rec.res === 'loss' ? 'lost' : 'draw'} · ${new Date(rec.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}<button data-cc="detach" title="Stop talking about this game">${svg(cxI.x, 12)}</button></span>` : '';
  const msgs = CX.chat.map(m => m.r === 'u' ? `<div class="ch-m u"><div class="ch-b">${esc(m.t).replace(/\n/g, '<br>')}</div></div>`
    : `<div class="ch-m a${m.err ? ' err' : ''}">${cxOwl('coach', 28)}<div class="ch-b md">${m.err ? `<p>${esc(m.t)}</p>` : cxMdc(m.t)}</div></div>`).join('');
  const live = CX.clive ? `<div class="ch-m a">${cxOwl('coach', 28)}<div class="ch-b md${CX.clive.text ? '' : ' wait'}" id="cxCLive">${CX.clive.text ? cxMdc(CX.clive.text) : `<span class="cx-think"><i></i><i></i><i></i></span>${CX.clive.note ? ' ' + esc(CX.clive.note) : ''}`}</div></div>` : '';
  box.innerHTML = msgs || live ? msgs + live : `<div class="cx-cempty">${cxOwl('coach', 64)}<h2>Your chess coach</h2><p>Ask anything: rules, plans, openings, why you keep losing. It knows your rating, your last games and your lessons. Open a game review and press <b>Ask the coach</b> to talk about that game move by move.</p>
    <div class="cx-csug">${CX_ASK.filter(q => q !== 'Explain my last game' || CX.d.games.length).map(q => `<button data-cq="${esc(q)}">${esc(q)}</button>`).join('')}</div></div>`;
  const btn = $('cxCForm')?.querySelector('button'); if (btn) btn.disabled = !!CX.clive;
  cxCoachScroll();
}
CX_T.coach = body => {
  body.innerHTML = `<div class="cx-coachpg"><div class="cx-chead"><div id="cxCAbout"></div><small>Haiku · knows your rating, last 5 games and lessons</small>${CX.chat.length ? `<button class="btn" data-cc="clear">Clear</button>` : ''}</div>
    <div class="ch-msgs cx-cmsgs" id="cxCMsgs"></div>
    <form class="td-add cx-cin" id="cxCForm"><input name="q" placeholder="Ask your coach…" autocomplete="off"><button class="btn primary">Send</button></form></div>`;
  cxCoachDraw();
  const f = $('cxCForm');
  f.onsubmit = e => { e.preventDefault(); const q = f.q.value; f.q.value = ''; cxCoachSend(q); };
  setTimeout(() => f.q.focus(), 50);
  body.querySelector('.cx-coachpg').onclick = e => {
    const q = e.target.closest('[data-cq]')?.dataset.cq;
    if (q) { if (q === 'Explain my last game' && CX.d.games[0]) { CX.cgame = CX.d.games[0].id; } return cxCoachSend(q); }
    const a = e.target.closest('[data-cc]')?.dataset.cc;
    if (a === 'detach') { CX.cgame = null; cxCoachDraw(); }
    else if (a === 'clear') { CX.chat = []; CX.cgame = null; cxChatSave(); cxRender(); }
  };
};

/* ---------- Board & pieces ---------- */
CX_V.style = async (body, v) => {
  const C = await cxLoad(); if (CX.view !== v) return;
  const draw = () => {
    body.innerHTML = `<div class="cx-play"><div class="cx-stage"><div class="cx-bwrap"><div class="cx-board" id="cxBoard"></div></div></div>
      <aside class="cx-side"><button class="cx-backlink" data-sv="back">${svg(cxI.back, 15)}Back</button>
        <div class="cx-card"><h3>Pieces</h3><div class="cx-sets">${CX_SETS.map(([k, n]) => `<button class="${CX.st.pieces === k ? 'on' : ''}" data-set="${k}"><span><img src="chess/pieces/${k}/wN.svg" alt=""><img src="chess/pieces/${k}/bQ.svg" alt=""></span><small>${n}</small></button>`).join('')}</div></div>
        <div class="cx-card"><h3>Board</h3><div class="cx-boards">${Object.entries(CX_BOARDS).map(([k, [n, l, d]]) => `<button class="${CX.st.board === k ? 'on' : ''}" data-bd="${k}" title="${n}"><i style="background:${l}"></i><i style="background:${d}"></i><i style="background:${d}"></i><i style="background:${l}"></i></button>`).join('')}</div></div>
        <div class="cx-card"><h3>Sounds</h3><div class="chipbar inline">${CX_SOUNDS.map(([k, n]) => `<button class="${CX.st.sound === k ? 'on' : ''}" data-sd="${k}">${n}</button>`).join('')}</div>
          <div class="cx-cacts"><button class="btn" data-sv="t:move">Move</button><button class="btn" data-sv="t:capture">Capture</button><button class="btn" data-sv="t:castle">Castle</button><button class="btn" data-sv="t:check">Check</button></div>
          ${CFG.chSound ? '' : '<p class="cx-sub">Board sounds are off in Settings.</p>'}</div>
      </aside></div>`;
    const c = new C(); for (const s of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4']) c.move(s);
    const b = CX.board = cxBoard($('cxBoard'), { fen: c.fen() });
    b.last = ['d2', 'd4']; b.arrows = [{ from: 'e5', to: 'd4', c: 'g' }]; b.allow(cxDests(c));
    b.onMove = (f, t, p) => { try { const m = c.move({ from: f, to: t, promotion: p }); b.set(c.fen(), { last: [f, t], check: cxKing(c) }); cxMoveSound(m, c); b.allow(cxDests(c)); } catch { b.set(b.fen); } };
  };
  const set = (k, val) => { CX.st[k] = val; store.set('cxStyle', CX.st); cxTheme(); draw(); };
  draw();
  body.onclick = e => {
    const t = e.target.closest('[data-set],[data-bd],[data-sd],[data-sv]'); if (!t) return;
    if (t.dataset.set) set('pieces', t.dataset.set);
    else if (t.dataset.bd) set('board', t.dataset.bd);
    else if (t.dataset.sd) { set('sound', t.dataset.sd); cxSound('capture'); }
    else if (t.dataset.sv === 'back') { CX.view = null; cxRender(); }
    else if (t.dataset.sv.startsWith('t:')) cxSound(t.dataset.sv.slice(2));
  };
};
