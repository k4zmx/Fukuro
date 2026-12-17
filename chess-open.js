// Chess Openings tab: a gallery of the main openings (chess/openings.js) with ideas, lines and traps, the full Lichess
// openings list (chess/openings-db.js) to browse, and a drill that has you play a line from memory.
const CX_OF = { all: 'All', w: 'For White', b: 'For Black', beginner: 'Beginner', Attacking: 'Attacking', Solid: 'Solid', Gambit: 'Gambit', Positional: 'Positional', Tricky: 'Tricky', rep: 'My repertoire' };
const CX_OG = { q: '', f: 'all' };
const cxSanList = pgn => (pgn || '').replace(/\{[^}]*\}/g, '').replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/).filter(Boolean);
const cxOpFen = {};
// SAN line → {uci, fen}; a bad move just ends the line
function cxLine(C, sans){
  const c = new C(), uci = [];
  for (const s of sans) { try { uci.push(cxUci(c.move(s))); } catch { break; } }
  return { uci, fen: c.fen() };
}
// the curated entry, or one from the full list (ids "db:<index>")
function cxOpening(C, id){
  if (String(id).startsWith('db:')) {
    const r = CH_ODB[+id.slice(3)]; if (!r) return null;
    const uci = r[2].split(' '), fam = r[1].split(':')[0];
    return { id, name: r[1], eco: r[0], side: uci.length % 2 ? 'w' : 'b', styles: [], db: true, family: fam, main: uci };
  }
  const o = CH_OPENINGS.find(x => x.id === id); if (!o) return null;
  return { ...o, main: cxLine(C, cxSanList(o.pgn)).uci };
}
const cxProg = id => CX.d.open[id] || { runs: 0, clean: 0 };

CX_T.openings = async body => {
  body.innerHTML = '<div class="pg cx-pg"><p class="cx-sub">Loading…</p></div>';
  try { await Promise.all([cxScript('chess/openings.js'), cxBook()]); } catch { body.innerHTML = '<div class="pg cx-pg"><div class="sd-empty"><b>Openings are missing</b></div></div>'; return; }
  const C = await cxLoad();
  if (CX.tab !== 'openings' || CX.view) return;
  for (const o of CH_OPENINGS) cxOpFen[o.id] ||= cxLine(C, cxSanList(o.pgn)).fen;
  const learned = CH_OPENINGS.filter(o => cxProg(o.id).clean >= 3).length;
  body.innerHTML = `<div class="pg cx-pg wide"><header class="pg-h"><div><h1>Openings</h1><p>${CH_OPENINGS.length} openings to learn · ${learned} learned · ${CH_ODB.length.toLocaleString()} named lines to browse</p></div></header>
    <form class="td-add cx-osearch" id="cxOS"><input name="q" placeholder="Search an opening: Sicilian, London, Caro-Kann…" value="${esc(CX_OG.q)}" autocomplete="off"></form>
    <div class="chipbar" id="cxOF">${Object.entries(CX_OF).map(([k, l]) => `<button class="${CX_OG.f === k ? 'on' : ''}" data-of="${k}">${l}</button>`).join('')}</div>
    <div class="cx-ogrid" id="cxOGrid"></div><div id="cxODb"></div></div>`;
  const draw = () => {
    const q = CX_OG.q.trim().toLowerCase(), f = CX_OG.f;
    const list = CH_OPENINGS.filter(o => (!q || (o.name + ' ' + o.family + ' ' + o.eco).toLowerCase().includes(q)) &&
      (f === 'all' || (f === 'w' || f === 'b' ? o.side === f : f === 'beginner' ? o.level === 1 : f === 'rep' ? CX.d.rep.includes(o.id) : o.styles?.includes(f))));
    $('cxOGrid').innerHTML = list.map(o => { const p = cxProg(o.id);
      return `<button class="cx-ocard" data-op="${o.id}">${cxMini(cxOpFen[o.id], o.side)}<span class="cx-oc-b"><b>${esc(o.name)}</b>
        <span class="cx-oc-tags"><span class="cx-sd ${o.side}">${o.side === 'w' ? 'White' : 'Black'}</span>${(o.styles || []).slice(0, 2).map(s => `<span>${s}</span>`).join('')}</span>
        <small>${esc(o.short || '')}</small>
        <span class="cx-oc-f"><span class="cx-lvl3">${[1, 2, 3].map(i => `<i class="${i <= o.level ? 'on' : ''}"></i>`).join('')}</span>${p.clean >= 3 ? `<span class="cx-ok">${svg(cxI.check, 12)}Learned</span>` : p.runs ? `<small>${p.clean}/3 clean runs</small>` : ''}${CX.d.rep.includes(o.id) ? `<span class="cx-rep">${svg(cxI.star, 12)}</span>` : ''}</span></span></button>`; }).join('') ||
      `<div class="sd-empty"><b>Nothing here yet</b><span>${f === 'rep' ? 'Star an opening to add it to your repertoire.' : 'Try another search.'}</span></div>`;
    const db = $('cxODb');
    if (q.length >= 3) {
      const hits = []; for (let i = 0; i < CH_ODB.length && hits.length < 60; i++) if ((CH_ODB[i][1] + ' ' + CH_ODB[i][0]).toLowerCase().includes(q)) hits.push(i);
      db.innerHTML = hits.length ? `<h2 class="cx-h2">In the full list <small>${hits.length >= 60 ? '60+' : hits.length}</small></h2><div class="cx-dblist">${hits.map(i => `<button data-op="db:${i}"><span class="cx-eco">${CH_ODB[i][0]}</span><b>${esc(CH_ODB[i][1])}</b><small>${Math.ceil(CH_ODB[i][2].split(' ').length / 2)} moves</small></button>`).join('')}</div>` : '';
    } else db.innerHTML = '';
  };
  draw();
  $('cxOS').oninput = e => { CX_OG.q = e.target.value; draw(); };
  $('cxOS').onsubmit = e => e.preventDefault();
  body.onclick = e => {
    const f = e.target.closest('[data-of]'); if (f) { CX_OG.f = f.dataset.of; body.querySelectorAll('[data-of]').forEach(x => x.classList.toggle('on', x === f)); return draw(); }
    const o = e.target.closest('[data-op]'); if (o) cxOpen({ kind: 'opening', id: o.dataset.op, line: 0, ply: null });
  };
};

CX_V.opening = async (body, v) => {
  await Promise.all([cxScript('chess/openings.js'), cxBook()]); const C = await cxLoad();
  const o = cxOpening(C, v.id); if (!o || CX.view !== v) { CX.view = null; return cxRender(); }
  // every line you can step through: main line, key lines, traps, then the named variations from the full list
  const lines = [{ name: 'Main line', uci: o.main }];
  for (const l of o.lines || []) lines.push({ name: l.name, uci: cxLine(C, cxSanList(l.pgn)).uci });
  for (const t of o.traps || []) lines.push({ name: 'Trap · ' + t.name, uci: cxLine(C, cxSanList(t.pgn)).uci, trap: t });
  const fam = (o.family || o.name.split(':')[0]).toLowerCase();
  const vars = CH_ODB.map((r, i) => [r, i]).filter(([r]) => r[1].toLowerCase().startsWith(fam) && r[1] !== o.name).slice(0, 80);
  const L = () => lines[v.line] || lines[0];
  const p = cxProg(o.id), inRep = CX.d.rep.includes(o.id);
  body.innerHTML = `<div class="cx-play"><div class="cx-stage"><div class="cx-bwrap"><div class="cx-board" id="cxBoard"></div></div>
      <div class="cx-nav"><button class="btn icon" data-ov="first">${svg(cxI.first, 16)}</button><button class="btn icon" data-ov="prev">${svg(cxI.back, 16)}</button><button class="btn icon" data-ov="next">${svg(cxI.next, 16)}</button><button class="btn icon" data-ov="last">${svg(cxI.last, 16)}</button></div></div>
    <aside class="cx-side"><button class="cx-backlink" data-ov="back">${svg(cxI.back, 15)}Openings</button>
      <div class="cx-card cx-ohead"><div class="cx-oc-tags"><span class="cx-eco">${o.eco}</span><span class="cx-sd ${o.side}">For ${o.side === 'w' ? 'White' : 'Black'}</span>${(o.styles || []).map(s => `<span>${s}</span>`).join('')}</div>
        <h2>${esc(o.name)}</h2>${o.short ? `<p>${esc(o.short)}</p>` : ''}
        <div class="cx-cacts"><button class="btn primary" data-ov="drill">${svg(cxI.bolt, 14)}Practise this line</button><button class="btn" data-ov="play">Play it vs the bot</button>${o.db ? '' : `<button class="btn icon ${inRep ? 'on' : ''}" data-ov="rep" title="${inRep ? 'In your repertoire' : 'Add to my repertoire'}">${svg(cxI.star, 15)}</button>`}</div>
        ${o.db ? '' : `<small class="cx-sub">${p.clean >= 3 ? 'Learned' : `${p.clean}/3 clean runs to learn it`}${p.runs ? ` · ${p.runs} run${p.runs > 1 ? 's' : ''}` : ''}</small>`}</div>
      <div class="cx-card"><b class="cx-lbl">Moves</b><div class="cx-oline" id="cxOLine"></div><div class="cx-ochips">${lines.map((l, i) => `<button class="${i === v.line ? 'on' : ''} ${l.trap ? 'trap' : ''}" data-ol="${i}">${esc(l.name)}</button>`).join('')}</div><p class="cx-sub" id="cxOTrap"></p></div>
      ${o.ideas?.length ? `<div class="cx-card"><b class="cx-lbl">The ideas</b><ul class="cx-ul">${o.ideas.map(x => `<li>${cxMd(x)}</li>`).join('')}</ul></div>` : ''}
      ${o.watch?.length ? `<div class="cx-card warn"><b class="cx-lbl">Watch out</b><ul class="cx-ul">${o.watch.map(x => `<li>${cxMd(x)}</li>`).join('')}</ul></div>` : ''}
      ${vars.length ? `<div class="cx-card"><b class="cx-lbl">Variations <small>${vars.length}${vars.length >= 80 ? '+' : ''}</small></b><div class="cx-dblist sm">${vars.map(([r, i]) => `<button data-op="db:${i}"><span class="cx-eco">${r[0]}</span><b>${esc(r[1].split(': ').slice(1).join(': ') || r[1])}</b></button>`).join('')}</div></div>` : ''}
    </aside></div>`;
  const b = CX.board = cxBoard($('cxBoard'), { orient: o.side });
  let fens = [];
  function setLine(){
    const c = new C(); fens = [c.fen()];
    for (const u of L().uci) { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); fens.push(c.fen()); }
    if (v.ply == null || v.ply > L().uci.length) v.ply = L().uci.length;
    $('cxOTrap').textContent = L().trap ? L().trap.text || '' : '';
    show(v.ply);
  }
  function show(p){
    const U = L().uci; v.ply = Math.max(0, Math.min(U.length, p));
    const u = U[v.ply - 1], nx = U[v.ply];
    b.arrows = nx ? [{ from: nx.slice(0, 2), to: nx.slice(2, 4), c: 'n' }] : [];
    b.set(fens[v.ply], { last: u ? [u.slice(0, 2), u.slice(2, 4)] : null, check: cxKing(new C(fens[v.ply])) });
    const sans = cxSans(C, fens[0], U);
    $('cxOLine').innerHTML = sans.map((s, i) => `${i % 2 ? '' : `<i>${i / 2 + 1}.</i>`}<span data-oply="${i + 1}" class="${i + 1 === v.ply ? 'on' : ''}">${s}</span>`).join('');
  }
  body.querySelector('.cx-play').onclick = e => {
    const ol = e.target.closest('[data-ol]'); if (ol) { v.line = +ol.dataset.ol; v.ply = null; body.querySelectorAll('[data-ol]').forEach(x => x.classList.toggle('on', x === ol)); return setLine(); }
    const op = e.target.closest('[data-op]'); if (op) return cxOpen({ kind: 'opening', id: op.dataset.op, line: 0, ply: null });
    const pl = e.target.closest('[data-oply]'); if (pl) return show(+pl.dataset.oply);
    const a = e.target.closest('[data-ov]')?.dataset.ov; if (!a) return;
    if (a === 'back') { CX.view = null; CX.tab = 'openings'; cxRender(); }
    else if (a === 'first') show(0); else if (a === 'prev') show(v.ply - 1); else if (a === 'next') show(v.ply + 1); else if (a === 'last') show(1e9);
    else if (a === 'drill') cxOpen({ kind: 'drill', id: o.id, line: v.line });
    else if (a === 'play') cxStart({ mode: 'practice', elo: Math.max(300, CX.d.rating ?? 400), me: o.side, pre: L().trap ? o.main : L().uci, from: o.id });
    else if (a === 'rep') { const i = CX.d.rep.indexOf(o.id); i >= 0 ? CX.d.rep.splice(i, 1) : CX.d.rep.push(o.id); cxSave(); e.target.closest('button').classList.toggle('on', i < 0); }
  };
  CX.key = e => { if (e.key === 'ArrowLeft') show(v.ply - 1); else if (e.key === 'ArrowRight') show(v.ply + 1); else if (e.key === 'Home') show(0); else if (e.key === 'End') show(1e9); else return false; };
  setLine();
};

// Drill: you play your side of the line from memory, the other side answers by the book
CX_V.drill = async (body, v) => {
  await Promise.all([cxScript('chess/openings.js'), cxBook()]); const C = await cxLoad();
  const o = cxOpening(C, v.id); if (!o || CX.view !== v) { CX.view = null; return cxRender(); }
  const lines = [{ name: 'Main line', uci: o.main }, ...(o.lines || []).map(l => ({ name: l.name, uci: cxLine(C, cxSanList(l.pgn)).uci })), ...(o.traps || []).map(t => ({ name: 'Trap · ' + t.name, uci: cxLine(C, cxSanList(t.pgn)).uci }))];
  const line = lines[v.line] || lines[0], me = o.side, U = line.uci;
  body.innerHTML = cxStageHTML(`<button class="cx-backlink" data-dv="back">${svg(cxI.back, 15)}${esc(o.name)}</button>
    <div class="cx-card"><small class="cx-sub">Practise · ${esc(line.name)}</small><h3>${esc(o.name)}</h3>
      <div class="cx-meter"><i id="cxDBar" style="width:0%"></i></div><div class="cx-status" id="cxDS"></div><div class="cx-fb" id="cxFb"></div><div class="cx-oline" id="cxOLine"></div><div class="cx-cacts" id="cxDA"></div></div>`);
  const b = CX.board = cxBoard($('cxBoard'), { orient: me });
  let c, i, miss, wrongHere;
  const fb = (t, k) => { const el = $('cxFb'); el.className = 'cx-fb ' + (k || ''); el.innerHTML = t ? cxMd(t) : ''; };
  function sync(){
    $('cxDBar').style.width = Math.round(i / U.length * 100) + '%';
    $('cxOLine').innerHTML = cxSans(C, new C().fen(), U.slice(0, i)).map((s, k) => `${k % 2 ? '' : `<i>${k / 2 + 1}.</i>`}<span>${s}</span>`).join('');
  }
  function start(){
    c = new C(); i = 0; miss = 0; wrongHere = 0;
    b.arrows = []; b.set(c.fen(), { instant: true, last: null }); fb(''); $('cxDA').innerHTML = `<button class="btn" data-dv="restart">${svg(cxI.retry, 14)}Restart</button>`;
    step();
  }
  function step(){
    sync();
    if (i >= U.length) return finish();
    if (c.turn() !== me) {
      b.allow(null); $('cxDS').textContent = 'Book reply…';
      setTimeout(() => { if (CX.view !== v) return; const u = U[i], m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); i++; b.set(c.fen(), { last: [m.from, m.to], check: cxKing(c) }); cxMoveSound(m, c); step(); }, 380);
      return;
    }
    $('cxDS').innerHTML = `Your move ${Math.floor(i / 2) + 1}: play the book move`;
    wrongHere = 0; b.allow(cxDests(c));
  }
  b.onMove = (f, t, p) => {
    const u = f + t + (p || '');
    if (u !== U[i]) {
      miss++; wrongHere++; cxSound('bad'); b.set(c.fen());
      if (wrongHere >= 2) { b.arrows = [{ from: U[i].slice(0, 2), to: U[i].slice(2, 4), c: 'b' }]; b.paint(); }
      return fb(wrongHere >= 2 ? 'The book move is shown with the arrow.' : 'Not the book move. Try again.', 'no');
    }
    const m = c.move({ from: f, to: t, promotion: p }); i++;
    b.arrows = []; b.set(c.fen(), { last: [f, t], check: cxKing(c) }); cxMoveSound(m, c); fb('');
    step();
  };
  function finish(){
    b.allow(null);
    if (!o.db) { const pr = CX.d.open[o.id] ||= { runs: 0, clean: 0 }; pr.runs++; if (!miss && v.line === 0) pr.clean++; pr.last = Date.now(); cxSave(); }
    cxSound(miss ? 'move' : 'win');
    const pr = cxProg(o.id);
    $('cxDS').innerHTML = `<b>Line complete</b> · ${miss ? `${miss} wrong move${miss > 1 ? 's' : ''}` : 'no mistakes'}`;
    fb(!o.db && v.line === 0 ? (pr.clean >= 3 ? 'You know this line.' : `${pr.clean}/3 clean runs of the main line.`) : '', miss ? '' : 'ok');
    $('cxDA').innerHTML = `<button class="btn primary" data-dv="restart">${svg(cxI.retry, 14)}Again</button><button class="btn" data-dv="play">Play on vs the bot</button>`;
  }
  body.querySelector('.cx-side').onclick = e => {
    const a = e.target.closest('[data-dv]')?.dataset.dv; if (!a) return;
    if (a === 'back') cxOpen({ kind: 'opening', id: o.id, line: v.line, ply: null });
    else if (a === 'restart') start();
    else if (a === 'play') cxStart({ mode: 'practice', elo: Math.max(300, CX.d.rating ?? 400), me, pre: U, from: o.id });
  };
  start();
};
