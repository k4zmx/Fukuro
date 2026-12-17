// Chess: play Stockfish with a rating that picks your next opponent, a review after every game, lessons, puzzles, openings.
// This file has the board, the engine link, sounds and the Play tab; chess-review.js, chess-learn.js and chess-open.js add the rest.
const CX = {
  d: Object.assign({ rating: null, peak: 0, games: [], streak: 0, lessons: {}, puz: { rating: 400, n: 0, done: [], streak: 0, best: 0 }, open: {}, rep: [] }, store.get('chess', {})),
  tab: store.get('cxTab', 'play'), view: null, lobby: Object.assign({ tc: 'none', color: 'random', elo: 600 }, store.get('cxLobby', {})),
  st: Object.assign({ pieces: 'cburnett', board: 'sage', sound: 'wood' }, store.get('cxStyle', {})),
  Chess: null, eng: false, dl: null, g: null, board: null, match: null, book: null, key: null,
};
const cxSave = () => store.set('chess', CX.d);
const CX_T = {}, CX_V = {};   // tabs and sub-screens, filled by the other chess files
const CX_FILES = 'abcdefgh', CX_VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const CX_NAMES = ['Hoot', 'Mochi', 'Kaze', 'Tsuki', 'Sora', 'Yuki', 'Kuro', 'Hana', 'Ren', 'Nori', 'Momo', 'Kiko', 'Taro', 'Miso', 'Pip', 'Juno', 'Ash', 'Bram', 'Cleo', 'Dax', 'Echo', 'Fenn', 'Gus', 'Ivy'];
const CX_TC = { none: null, '10': { base: 600, inc: 0 }, '5': { base: 300, inc: 0 }, '3+2': { base: 180, inc: 2 } };
const CX_TABS = [['play', 'Play', '<path d="M8 20h8M9 17h6l-1-6 2-2-2-3h-4L8 9l2 2z"/><circle cx="12" cy="4.5" r="1.5"/>'],
  ['learn', 'Learn', '<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11.2v4.6c1.6 1.5 3.5 2.2 5.5 2.2s3.9-.7 5.5-2.2v-4.6"/>'],
  ['openings', 'Openings', '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>'],
  ['games', 'Games', '<path d="M4 19V5M4 19h16"/><path d="m7.5 14 3.5-4 3 2.5 5-6"/>'],
  ['coach', 'Coach', '<path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-4.5 3.5v-3.5a2 2 0 0 1-1-1.7z"/><path d="M8.5 9.5h7M8.5 12.5h4.5"/>']];
// piece sets in chess/pieces/<set>, board colours as [light, dark]
const CX_SETS = [['cburnett', 'Classic'], ['chessnut', 'Chessnut'], ['fantasy', 'Fantasy'], ['celtic', 'Celtic'], ['spatial', 'Spatial'], ['papercut', 'Papercut'], ['totoy', 'Totoy'], ['firi', 'Firi'], ['rhosgfx', 'Pixel'], ['kiwen-suwi', 'Kiwen'], ['shapes', 'Shapes']];
const CX_BOARDS = { sage: ['Sage', '#ece6d3', '#8a9f78'], green: ['Green', '#eeeed2', '#769656'], brown: ['Brown', '#f0d9b5', '#b58863'], walnut: ['Walnut', '#e6c99d', '#93633e'], blue: ['Blue', '#dee3e6', '#8ca2ad'], ice: ['Ice', '#e8f1f8', '#7fa3c2'],
  purple: ['Purple', '#ebe4f3', '#9a7fbd'], rose: ['Rose', '#f5e6e8', '#c48b95'], coral: ['Coral', '#f6e3d6', '#d1866b'], slate: ['Slate', '#cfd4dc', '#6b7686'], night: ['Night', '#8f97a5', '#4b5462'], mono: ['Paper', '#f4f4f2', '#b9b9b4'] };
const CX_SOUNDS = [['wood', 'Wood'], ['soft', 'Soft'], ['click', 'Click'], ['off', 'Off']];
const cxPcDir = () => `chess/pieces/${CX.st.pieces}/`;
function cxTheme(){ const b = CX_BOARDS[CX.st.board] || CX_BOARDS.sage, v = $('v-chess'); if (v) { v.style.setProperty('--cxl', b[1]); v.style.setProperty('--cxd', b[2]); } }
const cxI = {
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', hand: '<path d="M8 11V6a1.5 1.5 0 0 1 3 0v4M11 10V4.5a1.5 1.5 0 0 1 3 0V10M14 10V6a1.5 1.5 0 0 1 3 0v6c0 4-2.5 7-6 7-2.5 0-4-1.2-5.5-3.5L4 13a1.5 1.5 0 0 1 2.5-1.6L8 13"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  flip: '<path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"/>', back: '<path d="m15 18-6-6 6-6"/>', next: '<path d="m9 18 6-6-6-6"/>',
  first: '<path d="m17 18-6-6 6-6M7 6v12"/>', last: '<path d="m7 18 6-6-6-6M17 6v12"/>', star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  fire: '<path d="M12 3c.8 3.2 5 5.3 5 10a5 5 0 0 1-10 0c0-2.4 1.3-3.9 2.4-5 .3 1.9 1.1 2.9 2.4 3.4C11.4 9.2 11 6 12 3z"/>', clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.4-4.4"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  retry: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/>', book: '<path d="M5.5 5a2 2 0 0 1 2-2H19v14.5H7.5a2 2 0 0 0-2 2z"/><path d="M5.5 19.5a2 2 0 0 0 2 2H19v-4"/>',
};
const cxSleep = ms => new Promise(r => setTimeout(r, ms));
const cxEpd = fen => fen.split(' ').slice(0, 4).join(' ');
const cxUci = m => m.from + m.to + (m.promotion || '');
const cxOpp = c => c === 'w' ? 'b' : 'w';
// win chance (0-100) for the side the score belongs to; the same curve Lichess uses
const cxWin = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
// engine line → centipawns for the side to move; mates become ±10000 minus the distance
const cxCp = l => l.mate != null ? (l.mate > 0 ? 10000 - l.mate * 10 : -10000 - l.mate * 10) : l.cp;
const cxFmt = cp => Math.abs(cp) >= 9000 ? (cp > 0 ? 'M' : '-M') + Math.ceil((10000 - Math.abs(cp)) / 10) : (cp > 0 ? '+' : '') + (cp / 100).toFixed(1);

async function cxLoad(){
  if (!CX.Chess) CX.Chess = (await import('./vendor/chessjs/chess.js')).Chess;
  return CX.Chess;
}
const cxJs = {};
function cxScript(src){
  return cxJs[src] ||= new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete cxJs[src]; rej(new Error('missing ' + src)); }; document.head.appendChild(s); });
}
// position key → the most general opening name that reaches it
async function cxBook(){
  if (CX.book) return CX.book;
  await cxScript('chess/openings-db.js');
  const m = new Map();
  for (const [eco, name, , epd] of CH_ODB) { const o = m.get(epd); if (!o || name.length < o.name.length) m.set(epd, { eco, name }); }
  return CX.book = m;
}

/* ---------- engine ---------- */
async function cxEnsure(){
  if (CX.eng) return true;
  if (!DESK || !desk.chess) { toast('Chess needs the desktop app'); return false; }
  if ((await desk.chess.state()).ready) return CX.eng = true;
  CX.dl = 0; cxDlShow();
  const r = await desk.chess.install();
  CX.dl = null; cxDlShow();
  if (!r.ok) { toast('Could not download Stockfish · ' + esc(r.error)); return false; }
  return CX.eng = true;
}
function cxDlShow(){
  const el = $('cxDl'); if (!el) return;
  el.hidden = CX.dl == null;
  el.innerHTML = CX.dl == null ? '' : `<span>Getting Stockfish, one time (80 MB)</span><div class="cx-meter"><i style="width:${CX.dl}%"></i></div><b>${CX.dl}%</b>`;
}
if (DESK && desk.chess) desk.chess.onDl(p => { CX.dl = p; cxDlShow(); });
const cxGo = async o => { const r = await desk.chess.go(o); if (!r.ok) throw new Error(r.error); return r; };

// The bot. Above 1400 Stockfish's own strength limit does it; below that (its floor is 1320) it looks at the top moves
// at a shallow depth, picks among them with some randomness, and now and then plays a careless move like a beginner.
async function cxPick(fen, elo){
  const c = new CX.Chess(fen), legal = c.moves({ verbose: true });
  if (legal.length === 1) return cxUci(legal[0]);
  if (elo >= 1400) return (await cxGo({ fen, movetime: elo > 2200 ? 900 : 500, elo })).best;
  const lvl = Math.max(0, Math.min(1, (elo - 250) / 1150));
  const r = await cxGo({ fen, depth: Math.round(1 + lvl * 9), multipv: Math.min(legal.length, 10) });
  if (Math.random() < 0.3 - 0.27 * lvl) return cxUci(legal[Math.floor(Math.random() * legal.length)]);
  const T = 200 - 175 * lvl, sc = r.lines.map(cxCp), top = Math.max(...sc);
  const w = sc.map(s => Math.exp((s - top) / T)), sum = w.reduce((a, b) => a + b, 0);
  let x = Math.random() * sum;
  for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return r.lines[i].pv[0]; }
  return r.best;
}

/* ---------- sounds (synthesised, no files) ---------- */
function cxSound(k){
  const kind = CX.st.sound;
  if (!CFG.chSound || kind === 'off') return;
  try {
    const a = CX.ac ||= new AudioContext(), t = a.currentTime, out = a.createGain();
    out.gain.value = 0.9; out.connect(a.destination);
    const noise = len => { const b = a.createBuffer(1, Math.ceil(a.sampleRate * len), a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4); return b; };
    const knock = (at, pitch = 1, vel = 1) => {
      const soft = kind === 'soft', n = a.createBufferSource(); n.buffer = noise(soft ? 0.012 : 0.006);
      const hp = a.createBiquadFilter(); hp.type = soft ? 'lowpass' : 'highpass'; hp.frequency.value = soft ? 1800 : 2200;
      const ng = a.createGain(); ng.gain.value = (soft ? 0.25 : 0.55) * vel; n.connect(hp); hp.connect(ng); ng.connect(out); n.start(t + at);
      const modes = soft ? [[260, 0.09, 0.5], [610, 0.05, 0.22]] : [[540, 0.07, 0.55], [1210, 0.04, 0.3], [2390, 0.022, 0.14], [3650, 0.012, 0.07]];
      for (const [f, dec, g] of modes) {
        const o = a.createOscillator(), gn = a.createGain(); o.type = 'sine'; o.frequency.value = f * pitch;
        gn.gain.setValueAtTime(0, t + at); gn.gain.linearRampToValueAtTime(g * vel * 0.5, t + at + 0.0015); gn.gain.exponentialRampToValueAtTime(0.0001, t + at + dec * 3);
        o.connect(gn); gn.connect(out); o.start(t + at); o.stop(t + at + dec * 3 + 0.02);
      }
    };
    const click = (at, f, g, len = 0.05) => {
      const n = a.createBufferSource(); n.buffer = noise(len);
      const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.2;
      const gn = a.createGain(); gn.gain.value = g; n.connect(bp); bp.connect(gn); gn.connect(out); n.start(t + at);
    };
    const tone = (at, f, len, g = 0.12, type = 'sine') => {
      const o = a.createOscillator(), gn = a.createGain(); o.type = type; o.frequency.value = f;
      gn.gain.setValueAtTime(0, t + at); gn.gain.linearRampToValueAtTime(g, t + at + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t + at + len);
      o.connect(gn); gn.connect(out); o.start(t + at); o.stop(t + at + len + 0.02);
    };
    const hit = (at, p, v) => kind === 'click' ? click(at, 1500 * p, 1.4 * v) : knock(at, p, v);
    if (k === 'move') hit(0, 1, 1);
    else if (k === 'capture') { hit(0, 0.9, 1.15); hit(0.055, 1.12, 0.75); }
    else if (k === 'castle') { hit(0, 1, 0.9); hit(0.12, 1.06, 0.8); }
    else if (k === 'check') { hit(0, 1, 1); tone(0.03, 988, 0.22, 0.06, 'triangle'); }
    else if (k === 'start') { tone(0, 523, 0.25, 0.07); tone(0.1, 784, 0.35, 0.07); }
    else if (k === 'win') { [523, 659, 784, 1047].forEach((f, i) => tone(i * 0.09, f, 0.45, 0.06, 'triangle')); }
    else if (k === 'lose') { tone(0, 392, 0.4, 0.07, 'triangle'); tone(0.16, 311, 0.6, 0.07, 'triangle'); }
    else if (k === 'good') { tone(0, 880, 0.18, 0.06); tone(0.08, 1318, 0.3, 0.06); }
    else if (k === 'bad') tone(0, 220, 0.3, 0.08, 'triangle');
  } catch {}
}
// the sound for a chess.js move
const cxMoveSound = (m, c) => cxSound(c.inCheck() ? 'check' : m.captured ? 'capture' : /[kq]/.test(m.flags) ? 'castle' : 'move');

/* ---------- board ---------- */
function cxParse(fen){
  const m = {};
  fen.split(' ')[0].split('/').forEach((row, i) => {
    let f = 0;
    for (const ch of row) { if (/\d/.test(ch)) f += +ch; else { m[CX_FILES[f] + (8 - i)] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase(); f++; } }
  });
  return m;
}
// A board on any element. The caller gives it legal moves (b.dests: Map from → [to]) and gets b.onMove(from, to, promo).
// Pieces are matched to the new position by type and distance, so moves, castling and takebacks slide on their own.
function cxBoard(host, o = {}){
  const b = { orient: o.orient || 'w', pcs: {}, sel: null, dests: null, onMove: null, arrows: [], user: [], marks: {}, last: null, check: null, badge: null, fen: null };
  host.classList.add('cxb');
  host.innerHTML = '<div class="cxb-sq"></div><div class="cxb-pc"></div><svg class="cxb-ar" viewBox="0 0 800 800" aria-hidden="true"></svg><div class="cxb-promo" hidden></div>';
  const [sqL, pcL, arL, promo] = host.children;
  const xy = sq => { const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1; return b.orient === 'w' ? [f, 7 - r] : [7 - f, r]; };
  const at = (x, y) => b.orient === 'w' ? CX_FILES[x] + (8 - y) : CX_FILES[7 - x] + (y + 1);
  const place = (el, sq) => { const [x, y] = xy(sq); el.style.transform = `translate(${x * 100}%,${y * 100}%)`; };
  function squares(){
    let h = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const sq = at(x, y), light = (sq.charCodeAt(0) - 97 + +sq[1]) % 2 === 0;
      h += `<div class="${light ? 'l' : 'd'}" data-sq="${sq}">${o.coords !== false && x === 0 ? `<i class="rk">${sq[1]}</i>` : ''}${o.coords !== false && y === 7 ? `<i class="fl">${sq[0]}</i>` : ''}</div>`;
    }
    sqL.innerHTML = h;
  }
  function arrow(a){
    const [x1, y1] = xy(a.from), [x2, y2] = xy(a.to), X1 = x1 * 100 + 50, Y1 = y1 * 100 + 50, X2 = x2 * 100 + 50, Y2 = y2 * 100 + 50;
    const L = Math.hypot(X2 - X1, Y2 - Y1), ux = (X2 - X1) / L, uy = (Y2 - Y1) / L, ex = X2 - ux * 34, ey = Y2 - uy * 34, px = -uy * 25, py = ux * 25;
    return `<g class="ar ${a.c || 'g'}"><line x1="${X1 + ux * 16}" y1="${Y1 + uy * 16}" x2="${ex}" y2="${ey}"/><polygon points="${X2},${Y2} ${ex + px},${ey + py} ${ex - px},${ey - py}"/></g>`;
  }
  function paint(){
    for (const el of sqL.children) {
      const s = el.dataset.sq, ds = b.sel && b.dests?.get(b.sel);
      el.className = el.className[0];
      if (b.last?.includes(s)) el.classList.add('last');
      if (b.sel === s) el.classList.add('sel');
      if (b.check === s) el.classList.add('chk');
      if (b.marks[s]) el.classList.add('mk-' + b.marks[s]);
      if (ds?.includes(s)) el.classList.add(b.pcs[s] ? 'cap' : 'dot');
    }
    arL.innerHTML = [...b.arrows, ...b.user.filter(u => u.to)].map(arrow).join('') +
      b.user.filter(u => !u.to).map(u => { const [x, y] = xy(u.from); return `<circle class="ring" cx="${x * 100 + 50}" cy="${y * 100 + 50}" r="44"/>`; }).join('');
    pcL.querySelector('.cxb-bw')?.remove();
    if (b.badge) { const w = document.createElement('div'); w.className = 'cxb-bw'; w.innerHTML = b.badge.html; place(w, b.badge.sq); pcL.appendChild(w); }
  }
  b.paint = paint;
  b.set = (fen, opt = {}) => {
    b.fen = fen;
    const want = cxParse(fen), keep = {}, orphans = [];
    if (opt.instant) { pcL.querySelectorAll('.cxp').forEach(e => e.remove()); b.pcs = {}; }
    for (const [sq, el] of Object.entries(b.pcs)) (want[sq] === el.dataset.p ? (keep[sq] = el) : orphans.push(el));
    for (const [sq, p] of Object.entries(want)) {
      if (keep[sq]) { place(keep[sq], sq); continue; }
      let el = null, bd = 99;
      for (const e of orphans) if (e.dataset.p === p) { const [a1, b1] = xy(e.dataset.sq), [a2, b2] = xy(sq), d = Math.abs(a1 - a2) + Math.abs(b1 - b2); if (d < bd) { bd = d; el = e; } }
      if (el) orphans.splice(orphans.indexOf(el), 1);
      else { el = document.createElement('div'); el.className = 'cxp'; el.dataset.p = p; el.style.backgroundImage = `url(${cxPcDir()}${p}.svg)`; place(el, sq); pcL.appendChild(el); }
      el.dataset.sq = sq; el.classList.remove('drag'); place(el, sq); keep[sq] = el;
    }
    for (const e of orphans) { e.classList.add('gone'); setTimeout(() => e.remove(), 200); }
    b.pcs = keep;
    if ('last' in opt) b.last = opt.last;
    if ('check' in opt) b.check = opt.check;
    b.sel = null; paint();
  };
  b.flip = side => { b.orient = side || cxOpp(b.orient); squares(); for (const [sq, el] of Object.entries(b.pcs)) place(el, sq); paint(); };
  b.allow = map => { b.dests = map; b.sel = null; paint(); };
  b.square = at; b.xy = xy;
  function promote(from, to, c){
    promo.hidden = false;
    promo.innerHTML = `<div>${'qrbn'.split('').map(p => `<button data-pr="${p}" style="background-image:url(${cxPcDir()}${c}${p.toUpperCase()}.svg)"></button>`).join('')}</div>`;
    promo.onclick = e => { const p = e.target.closest('[data-pr]')?.dataset.pr; promo.hidden = true; if (p) b.onMove?.(from, to, p); else b.set(b.fen); };
  }
  function tryMove(from, to){
    const p = b.pcs[from]?.dataset.p;
    b.sel = null; paint();
    if (p?.[1] === 'P' && (to[1] === '8' || to[1] === '1')) return promote(from, to, p[0]);
    b.onMove?.(from, to);
  }
  let drag = null;
  const sqAt = e => { const r = host.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8); return x < 0 || y < 0 || x > 7 || y > 7 ? null : at(x, y); };
  host.addEventListener('contextmenu', e => e.preventDefault());
  host.addEventListener('pointerdown', e => {
    if (!promo.hidden) return;
    const sq = sqAt(e); if (!sq) return;
    if (e.button === 2) { drag = { right: sq }; return; }
    if (e.button !== 0) return;
    if (b.user.length) { b.user = []; paint(); }
    if (b.sel && b.dests?.get(b.sel)?.includes(sq)) return tryMove(b.sel, sq);
    if (b.pcs[sq] && b.dests?.has(sq)) {
      b.sel = sq; paint();
      drag = { from: sq, el: b.pcs[sq], r: host.getBoundingClientRect(), x0: e.clientX, y0: e.clientY, moved: false };
      host.setPointerCapture(e.pointerId);
    } else if (b.sel) { b.sel = null; paint(); }
  });
  host.addEventListener('pointermove', e => {
    if (!drag?.from) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 4) return;
    drag.moved = true; drag.el.classList.add('drag');
    const w = drag.r.width / 8;
    drag.el.style.transform = `translate(${e.clientX - drag.r.left - w / 2}px,${e.clientY - drag.r.top - w / 2}px)`;
  });
  host.addEventListener('pointerup', e => {
    const d = drag; drag = null; if (!d) return;
    const sq = sqAt(e);
    if (d.right) {
      if (!sq) return;
      const to = sq === d.right ? null : sq, i = b.user.findIndex(u => u.from === d.right && u.to === to);
      i >= 0 ? b.user.splice(i, 1) : b.user.push({ from: d.right, to, c: 'u' });
      return paint();
    }
    d.el.classList.remove('drag');
    if (d.moved && sq && sq !== d.from && b.dests?.get(d.from)?.includes(sq)) return tryMove(d.from, sq);
    place(d.el, d.from);
    if (d.moved) { b.sel = null; paint(); }
  });
  squares();
  if (o.fen) b.set(o.fen, { instant: true });
  return b;
}
// legal moves of the side to move, for b.allow()
function cxDests(c){
  const m = new Map();
  for (const mv of c.moves({ verbose: true })) { if (!m.has(mv.from)) m.set(mv.from, []); m.get(mv.from).push(mv.to); }
  return m;
}
function cxKing(c){
  if (!c.inCheck()) return null;
  for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === c.turn()) return p.square;
  return null;
}
// a static little board for cards, no interaction
function cxMini(fen, orient = 'w'){
  const m = cxParse(fen); let h = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const sq = orient === 'w' ? CX_FILES[x] + (8 - y) : CX_FILES[7 - x] + (y + 1), light = (sq.charCodeAt(0) - 97 + +sq[1]) % 2 === 0;
    h += `<i class="${light ? 'l' : 'd'}">${m[sq] ? `<img src="${cxPcDir()}${m[sq]}.svg" alt="">` : ''}</i>`;
  }
  return `<div class="cx-mini">${h}</div>`;
}
// captured pieces and the material lead, from the position alone
function cxMaterial(fen){
  const left = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const p of Object.values(cxParse(fen))) if (p[1] !== 'K') left[p[0]][p[1].toLowerCase()]++;
  const full = { p: 8, n: 2, b: 2, r: 2, q: 1 }, gone = { w: [], b: [] };
  let sw = 0, sb = 0;
  for (const k of 'qrbnp') {
    for (let i = left.b[k]; i < full[k]; i++) gone.w.push('b' + k.toUpperCase());   // white captured these
    for (let i = left.w[k]; i < full[k]; i++) gone.b.push('w' + k.toUpperCase());
    sw += left.w[k] * CX_VAL[k]; sb += left.b[k] * CX_VAL[k];
  }
  return { gone, lead: sw - sb };
}
function cxEvalBar(el, cpW){
  if (!el) return;
  const p = Math.max(3, Math.min(97, cxWin(cpW)));
  el.style.setProperty('--w', p + '%');
  el.dataset.t = cxFmt(cpW).replace('+', '');
  el.classList.toggle('bl', cpW < 0);
}

/* ---------- rating and ranks ---------- */
const CX_TIERS = [['Pawn', 'P', '#8f969e'], ['Knight', 'N', '#b5814f'], ['Bishop', 'B', '#9fb0c2'], ['Rook', 'R', '#d6a73c'], ['Queen', 'Q', '#3db3a5'], ['King', 'K', '#6f8cff'], ['Grandmaster', 'K', '#e0567b']];
function cxRank(r){
  if (r >= 2100) return { t: 6, name: 'Grandmaster', from: 2100, to: null };
  const t = Math.max(0, Math.floor((r - 300) / 300)), base = 300 + t * 300, d = Math.max(0, Math.min(2, Math.floor((r - base) / 100)));
  return { t, name: CX_TIERS[t][0] + ' ' + ['III', 'II', 'I'][d], from: r < 300 ? 0 : base + d * 100, to: base + (d + 1) * 100 };
}
const cxBadge = (t, size = 44) => `<span class="cx-badge" style="--tc:${CX_TIERS[t][2]};width:${size}px;height:${size}px"><img src="${cxPcDir()}w${CX_TIERS[t][1]}.svg" alt=""></span>`;
const cxRanked = () => CX.d.games.filter(g => g.mode === 'ranked');
function cxRecord(){ const r = cxRanked(); return { w: r.filter(g => g.res === 'win').length, l: r.filter(g => g.res === 'loss').length, d: r.filter(g => g.res === 'draw').length }; }
function cxOwl(seed, size = 40){
  const hue = [...String(seed)].reduce((a, c) => a + c.charCodeAt(0) * 37, 0) % 360;
  return `<svg class="cx-owl" width="${size}" height="${size}" viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="hsl(${hue} 45% 52%)"/><path d="M11 13l3 4M29 13l-3 4" stroke="hsl(${hue} 40% 30%)" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="20" cy="24" rx="11" ry="10" fill="hsl(${hue} 50% 88%)"/><circle cx="15.5" cy="22" r="3.6" fill="#2b2622"/><circle cx="24.5" cy="22" r="3.6" fill="#2b2622"/><circle cx="16.4" cy="21" r="1.1" fill="#fff"/><circle cx="25.4" cy="21" r="1.1" fill="#fff"/><path d="M18.5 26.5h3L20 29z" fill="#e2a33b"/></svg>`;
}

/* ---------- page ---------- */
function cxRender(){
  const v = $('v-chess'); if (!v) return;
  CX.key = null;
  v.innerHTML = `<nav class="cx-tabs"><div class="vseg">${CX_TABS.map(([k, n, ic]) => `<button data-cxt="${k}" class="${!CX.view && CX.tab === k ? 'on' : ''}">${svg(ic, 15)}${n}</button>`).join('')}</div>
    <div class="cx-dl" id="cxDl" hidden></div><button class="btn cx-stbtn" data-cxstyle title="Pieces, board colours, sounds">${svg('<circle cx="12" cy="12" r="8.5"/><circle cx="8.5" cy="10" r="1.3"/><circle cx="12" cy="7.5" r="1.3"/><circle cx="15.5" cy="10" r="1.3"/><path d="M12 20.5a2.5 2.5 0 0 1 0-5h1.5a2 2 0 0 0 2-2"/>', 15)}Board &amp; pieces</button></nav><div class="cx-body" id="cxBody"></div>`;
  cxDlShow(); cxTheme();
  const body = $('cxBody');
  if (CX.view) return CX_V[CX.view.kind]?.(body, CX.view);
  if (CX.tab === 'play') return cxPlay(body);
  if (CX.tab === 'coach' && typeof CH_LESSONS === 'undefined') cxScript('chess/lessons.js').catch(() => {});
  CX_T[CX.tab]?.(body);
}
function cxTab(k){ CX.tab = k; CX.view = null; store.set('cxTab', k); cxRender(); }
function cxOpen(view){ CX.view = view; cxRender(); }
MODS.chess = { render: cxRender };
document.addEventListener('click', e => {
  const t = e.target.closest('[data-cxt]'); if (t) return cxTab(t.dataset.cxt);
  if (e.target.closest('[data-cxstyle]')) cxOpen({ kind: 'style' });
});
document.addEventListener('keydown', e => {
  if (window.VIEW !== 'chess' || !CX.key || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
  if (CX.key(e) !== false && /^Arrow|^Home$|^End$/.test(e.key)) e.preventDefault();
});

/* ---------- Play tab ---------- */
function cxPlay(body){
  const g = CX.g;
  body.innerHTML = `<div class="cx-play">
    <div class="cx-stage">
      <div class="cx-pbar" id="cxTop"></div>
      <div class="cx-bwrap"><div class="cx-eval" id="cxEval" hidden></div><div class="cx-board" id="cxBoard"></div><div class="cx-end" id="cxEnd" hidden></div></div>
      <div class="cx-pbar" id="cxBot"></div>
    </div>
    <aside class="cx-side" id="cxSide"></aside></div>`;
  const b = CX.board = cxBoard($('cxBoard'), { orient: g ? g.me : 'w' });
  b.onMove = (f, t, p) => cxUserMove(f + t + (p || ''));
  if (g) { b.set(g.ch.fen(), { instant: true, last: g.last || null, check: cxKing(g.ch) }); if (!g.over && g.ch.turn() === g.me) b.allow(cxDests(g.ch)); }
  else cxLoad().then(C => { if (CX.board === b && !CX.g) b.set(new C().fen(), { instant: true }); });
  cxBars(); cxSideRender();
  if (g?.over) cxEndShow();
  CX.key = e => {
    if (CX.g?.mode === 'practice' && (e.ctrlKey && e.key === 'z')) { cxUndo(); return; }
    return false;
  };
}
function cxBars(){
  const g = CX.g, top = $('cxTop'), bot = $('cxBot'); if (!top) return;
  const r = CX.d.rating ?? 400;
  if (!g) {
    top.innerHTML = CX.match?.bot ? cxBarHTML(CX.match.bot.name, CX.match.bot.elo, null, null, 'b') : `<span class="cx-pb-ghost">${CX.match ? 'Finding an opponent…' : 'Opponent'}</span>`;
    bot.innerHTML = cxBarHTML('You', CX.d.rating == null ? '?' : r, null, null, 'w', true);
    return;
  }
  const m = cxMaterial(g.ch.fen()), them = cxOpp(g.me);
  top.innerHTML = cxBarHTML(g.bot.name, g.bot.elo, m.gone[them], m.lead * (them === 'w' ? 1 : -1), them);
  bot.innerHTML = cxBarHTML('You', g.mode === 'ranked' ? g.before : r, m.gone[g.me], m.lead * (g.me === 'w' ? 1 : -1), g.me, true);
  cxClocks();
}
function cxBarHTML(name, elo, gone, lead, side, me){
  const g = CX.g;
  return `<span class="cx-pb-av">${me ? `<span class="cx-me">${svg('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>', 20)}</span>` : cxOwl(name, 36)}</span>
    <span class="cx-pb-n"><b>${esc(name)}</b> <small>${elo}</small>${g && g.ch.turn() === side && !g.over ? '<em class="cx-turn"></em>' : ''}
    <span class="cx-caps">${(gone || []).map(p => `<img src="${cxPcDir()}${p}.svg" alt="">`).join('')}${lead > 0 ? `<small>+${lead}</small>` : ''}</span></span>
    ${g?.clock ? `<span class="cx-clock" data-side="${side}"></span>` : ''}`;
}
const cxClockTxt = s => { s = Math.max(0, s); return s < 20 ? s.toFixed(1) : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
function cxClocks(){
  const g = CX.g; if (!g?.clock) return;
  document.querySelectorAll('.cx-clock').forEach(el => {
    const s = el.dataset.side; el.textContent = cxClockTxt(g.clock[s]);
    el.classList.toggle('on', !g.over && g.ch.turn() === s); el.classList.toggle('low', g.clock[s] < 20);
  });
}
setInterval(() => {
  const g = CX.g; if (!g?.clock || g.over || !g.started) return;
  const now = performance.now(), s = g.ch.turn();
  g.clock[s] -= (now - (g.tick || now)) / 1000; g.tick = now;
  if (g.clock[s] <= 0) { g.clock[s] = 0; cxEnd(s === g.me ? 'loss' : 'win', 'on time'); }
  if (window.VIEW === 'chess') cxClocks();
}, 100);

function cxSideRender(){
  const el = $('cxSide'); if (!el) return;
  const g = CX.g;
  if (!g) return el.innerHTML = cxLobbyHTML();
  const n = g.sans.length;
  let mv = '';
  for (let i = 0; i < n; i += 2) mv += `<li><i>${(g.base || 1) + i / 2}.</i><span class="${i === n - 1 ? 'on' : ''}">${g.sans[i]}</span><span class="${i + 1 === n - 1 ? 'on' : ''}">${g.sans[i + 1] || ''}</span></li>`;
  const ranked = g.mode === 'ranked';
  el.innerHTML = `<div class="cx-card cx-ginfo">
      <div class="cx-gmode"><span class="cx-pill ${ranked ? 'rk' : ''}">${ranked ? 'Ranked' : 'Practice'}</span>${g.tc ? `<span>${svg(cxI.clock, 14)}${g.tcName}</span>` : '<span>No clock</span>'}<span>vs ${esc(g.bot.name)} · ${g.bot.elo}</span></div>
      <div class="cx-status" id="cxStatus">${cxStatus()}</div>
      <div class="cx-opening" id="cxOpenName">${g.opening ? `${svg(cxI.book, 14)}<span>${esc(g.opening.name)}</span>` : ''}</div></div>
    <ol class="cx-moves" id="cxMoves">${mv || '<li class="cx-none">Moves show up here</li>'}</ol>
    <div class="cx-acts">${g.over ? `<button class="btn primary" data-cx="review">${svg(cxI.star, 15)}Game review</button><button class="btn" data-cx="again">${ranked ? 'Next match' : 'Rematch'}</button><button class="btn" data-cx="lobby">Back</button>` :
      `${!ranked ? `<button class="btn" data-cx="undo" title="Take back (Ctrl+Z)">${svg(cxI.undo, 15)}Undo</button><button class="btn" data-cx="hint">${svg(cxI.bulb, 15)}Hint</button><button class="btn icon" data-cx="flip" title="Flip board">${svg(cxI.flip, 15)}</button>` : ''}
      <button class="btn" data-cx="draw">${svg(cxI.hand, 15)}Draw</button><button class="btn" data-cx="resign">${svg(cxI.flag, 15)}Resign</button>`}</div>`;
  const ml = $('cxMoves'); ml.scrollTop = ml.scrollHeight;
}
function cxStatus(){
  const g = CX.g;
  if (g.over) return `<b>${g.over.res === 'win' ? 'You won' : g.over.res === 'loss' ? 'You lost' : 'Draw'}</b> · ${g.over.reason}`;
  if (g.ch.turn() !== g.me) return `<span class="cx-think"><i></i><i></i><i></i></span>${esc(g.bot.name)} is thinking`;
  return g.ch.inCheck() ? '<b>Check!</b> Your move' : 'Your move';
}
function cxLobbyHTML(){
  const r = CX.d.rating, rec = cxRecord(), L = CX.lobby;
  if (r == null) return `<div class="cx-card cx-start"><h2>Welcome to Chess</h2><p>You play Stockfish bots that match your level. Win and the next one is stronger; lose and it gets easier. Every game gets a review.</p>
    <b class="cx-lbl">Where do you start?</b>
    <button class="cx-lv" data-cxlv="400"><b>New to chess</b><small>I barely know how the pieces move · starts at 400</small></button>
    <button class="cx-lv" data-cxlv="700"><b>I know the rules</b><small>I've played a few games · 700</small></button>
    <button class="cx-lv" data-cxlv="1000"><b>I play sometimes</b><small>I know some openings and tactics · 1000</small></button>
    <p class="cx-tip">New? The Learn tab starts with how each piece moves.</p></div>`;
  const k = cxRank(r), pct = k.to ? Math.round((r - k.from) / (k.to - k.from) * 100) : 100, st = CX.d.streak;
  const chips = (key, opts) => `<div class="chipbar inline">${opts.map(([v, l]) => `<button class="${L[key] === v ? 'on' : ''}" data-cxl="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const m = CX.match;
  return `<div class="cx-card cx-rank">${cxBadge(k.t, 58)}<div><small>Your rank</small><b>${k.name}</b><span class="cx-rt">${r}<small>MMR</small></span></div>
      <div class="cx-rbar"><div class="cx-meter"><i style="width:${pct}%"></i></div><small>${k.to ? `${k.to - r} to ${cxRank(k.to).name}` : 'Top rank'}</small></div>
      <div class="cx-rstats"><span><b>${rec.w}</b>W</span><span><b>${rec.l}</b>L</span><span><b>${rec.d}</b>D</span><span>Peak <b>${CX.d.peak || r}</b></span>${st >= 2 ? `<span class="cx-hot">${svg(cxI.fire, 14)}${st} wins</span>` : st <= -2 ? `<span class="cx-cold">${st * -1} losses</span>` : ''}</div></div>
    <div class="cx-card"><h3>Ranked match</h3><p class="cx-sub">An opponent near ${r}${st >= 2 ? ', a bit stronger after your wins' : st <= -2 ? ', a bit easier after those losses' : ''}.</p>
      <b class="cx-lbl">Clock</b>${chips('tc', [['none', 'No clock'], ['10', '10 min'], ['5', '5 min'], ['3+2', '3 | 2']])}
      <b class="cx-lbl">Play as</b>${chips('color', [['random', 'Random'], ['w', 'White'], ['b', 'Black']])}
      <button class="btn primary cx-find" data-cx="find"${m ? ' disabled' : ''}>${m ? '<span class="cx-spin"></span>Finding an opponent…' : `${svg(cxI.search, 16)}Find match`}</button></div>
    <div class="cx-card"><h3>Practice</h3><p class="cx-sub">No rating. Undo, hints and the engine bar are on.</p>
      <div class="cx-lvl"><input type="range" min="250" max="3000" step="50" value="${L.elo}" data-cxl="elo"><b id="cxEloV">${L.elo}</b></div>
      <button class="btn" data-cx="practice">Play the bot</button></div>`;
}

$('v-chess')?.addEventListener('click', e => {
  const a = e.target.closest('[data-cx]')?.dataset.cx;
  const lv = e.target.closest('[data-cxlv]');
  if (lv) { CX.d.rating = +lv.dataset.cxlv; CX.d.peak = CX.d.rating; cxSave(); return cxSideRender(), cxBars(); }
  const ch = e.target.closest('button[data-cxl]');
  if (ch) { CX.lobby[ch.dataset.cxl] = ch.dataset.v; store.set('cxLobby', CX.lobby); return cxSideRender(); }
  if (!a) return;
  if (a === 'find') cxFind();
  else if (a === 'practice') cxStart({ mode: 'practice', elo: +CX.lobby.elo, me: CX.lobby.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : CX.lobby.color });
  else if (a === 'resign') { const btn = e.target.closest('button'); if (btn.dataset.sure) cxEnd('loss', 'resigned'); else { btn.dataset.sure = 1; btn.lastChild.textContent = 'Sure?'; setTimeout(() => { if (btn.isConnected) { delete btn.dataset.sure; btn.lastChild.textContent = 'Resign'; } }, 3000); } }
  else if (a === 'draw') cxDraw();
  else if (a === 'undo') cxUndo();
  else if (a === 'hint') cxHint();
  else if (a === 'flip') CX.board?.flip();
  else if (a === 'review') cxReview(CX.d.games.find(x => x.id === CX.g.id));
  else if (a === 'again') { const g = CX.g; CX.g = null; store.set('cxLive', null); g.mode === 'ranked' ? (cxRender(), cxFind()) : cxStart({ mode: 'practice', elo: g.bot.elo, me: cxOpp(g.me) }); }
  else if (a === 'lobby') { CX.g = null; store.set('cxLive', null); cxRender(); }
});
$('v-chess')?.addEventListener('input', e => {
  if (e.target.dataset.cxl !== 'elo') return;
  CX.lobby.elo = e.target.value; store.set('cxLobby', CX.lobby);
  const v = $('cxEloV'); if (v) v.textContent = e.target.value;
});

async function cxFind(){
  if (CX.match || CX.g) return;
  CX.match = { t0: Date.now() };
  cxSideRender(); cxBars();
  const ok = await cxEnsure();
  await cxLoad();
  await cxSleep(Math.max(0, 1300 - (Date.now() - CX.match.t0)));
  if (!ok) { CX.match = null; cxSideRender(); cxBars(); return; }
  const r = CX.d.rating, st = CX.d.streak;
  const adj = st >= 2 ? Math.min(200, 40 * (st - 1)) : st <= -2 ? -Math.min(200, 40 * (-st - 1)) : 0;
  const elo = Math.max(250, Math.min(3000, Math.round((r + adj + (Math.random() * 2 - 1) * 40) / 5) * 5));
  CX.match.bot = { name: CX_NAMES[Math.floor(Math.random() * CX_NAMES.length)], elo };
  cxBars(); cxSideRender();
  await cxSleep(900);
  const bot = CX.match.bot; CX.match = null;
  const col = CX.lobby.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : CX.lobby.color;
  cxStart({ mode: 'ranked', bot, me: col, tc: CX.lobby.tc });
}

async function cxStart(o){
  if (!(await cxEnsure())) return;
  const C = await cxLoad(); await cxBook();
  const tc = CX_TC[o.tc || 'none'] || null;
  const g = CX.g = { id: uid('cg'), mode: o.mode, me: o.me, bot: o.bot || { name: CX_NAMES[Math.floor(Math.random() * CX_NAMES.length)], elo: o.elo }, tc, tcName: tc ? (o.tc.includes('+') ? o.tc.replace('+', ' | ') : o.tc + ' min') : '',
    clock: tc ? { w: tc.base, b: tc.base } : null, ch: new C(), uci: [], sans: [], over: null, before: CX.d.rating ?? 400, hints: 0, undos: 0, opening: null, at: Date.now(), from: o.from || null };
  desk.chess.newGame();
  for (const u of o.pre || []) cxPush(g, u);
  CX.tab = 'play'; CX.view = null; store.set('cxTab', 'play');
  if (window.VIEW !== 'chess') go('chess'); else cxRender();
  cxSound('start'); cxLive();
  g.started = true; g.tick = performance.now();
  if (g.ch.turn() !== g.me) cxBotMove();
}
function cxPush(g, uci){
  const m = g.ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  g.uci.push(uci); g.sans.push(m.san); g.last = [m.from, m.to];
  const o = CX.book?.get(cxEpd(g.ch.fen())); if (o) g.opening = o;
  return m;
}
// the game in progress survives a restart
function cxLive(){
  const g = CX.g;
  store.set('cxLive', g && !g.over ? { ...g, ch: null, started: false, tick: 0 } : null);
}
async function cxResume(){
  const s = store.get('cxLive'); if (!s || CX.g) return;
  const C = await cxLoad(); await cxBook();
  const g = { ...s, ch: new C(), uci: [], sans: [] };
  for (const u of s.uci) cxPush(g, u);
  CX.g = g; g.started = true; g.tick = performance.now();
  if (window.VIEW === 'chess') cxRender();
  if (g.ch.turn() !== g.me) cxBotMove();
}
function cxUserMove(uci){
  const g = CX.g;
  if (!g || g.over || g.ch.turn() !== g.me) return CX.board.set(CX.board.fen);
  let m; try { m = cxPush(g, uci); } catch { return CX.board.set(CX.board.fen); }
  cxAfter(g, m);
}
function cxAfter(g, m){
  if (g.clock && g.tc.inc) g.clock[m.color] += g.tc.inc;
  cxMoveSound(m, g.ch);
  if (CX.board && window.VIEW === 'chess' && CX.g === g) { CX.board.set(g.ch.fen(), { last: [m.from, m.to], check: cxKing(g.ch) }); CX.board.arrows = []; CX.board.paint(); }
  const c = g.ch;
  if (c.isCheckmate()) return cxEnd(c.turn() === g.me ? 'loss' : 'win', 'checkmate');
  if (c.isStalemate()) return cxEnd('draw', 'stalemate');
  if (c.isInsufficientMaterial()) return cxEnd('draw', 'not enough pieces to mate');
  if (c.isThreefoldRepetition()) return cxEnd('draw', 'repetition');
  if (c.isDrawByFiftyMoves()) return cxEnd('draw', '50-move rule');
  cxLive(); cxSideRender(); cxBars(); cxPracticeEval();
  if (c.turn() !== g.me) cxBotMove(); else CX.board?.allow(cxDests(c));
}
async function cxBotMove(){
  const g = CX.g; if (!g || g.over) return;
  CX.board?.allow(null);
  const t0 = Date.now(), fen = g.ch.fen();
  let uci;
  try { uci = await cxPick(fen, g.bot.elo); } catch (e) { toast('Engine problem · ' + esc(e.message)); return; }
  // a human-looking pause; on a clock it thinks less when short of time
  const left = g.clock ? g.clock[g.ch.turn()] : 999;
  const want = Math.min(left > 60 ? 2600 : 700, 450 + Math.random() * (g.sans.length < 8 ? 600 : 1400));
  await cxSleep(Math.max(0, want - (Date.now() - t0)));
  if (CX.g !== g || g.over || g.ch.fen() !== fen) return;
  const m = cxPush(g, uci);
  cxAfter(g, m);
}
async function cxPracticeEval(){
  const g = CX.g, bar = $('cxEval');
  if (!bar || !g || g.mode !== 'practice' || !CFG.chEval) { if (bar) bar.hidden = true; return; }
  bar.hidden = false;
  const fen = g.ch.fen();
  try {
    const r = await cxGo({ fen, depth: 11 }), l = r.lines[0]; if (!l || g.ch.fen() !== fen) return;
    cxEvalBar(bar, cxCp(l) * (g.ch.turn() === 'w' ? 1 : -1)); bar.classList.toggle('fl', CX.board?.orient === 'b');
  } catch {}
}
function cxUndo(){
  const g = CX.g; if (!g || g.over || g.mode !== 'practice' || g.ch.turn() !== g.me || g.uci.length < 2) return;
  const keep = g.uci.slice(0, -2), C = CX.Chess;
  g.ch = new C(); g.uci = []; g.sans = []; g.opening = null; g.last = null;
  for (const u of keep) cxPush(g, u);
  g.undos++;
  CX.board.set(g.ch.fen(), { last: g.last, check: cxKing(g.ch) }); CX.board.allow(cxDests(g.ch));
  cxLive(); cxSideRender(); cxBars(); cxPracticeEval();
}
async function cxHint(){
  const g = CX.g; if (!g || g.over || g.ch.turn() !== g.me) return;
  try {
    const r = await cxGo({ fen: g.ch.fen(), depth: 14 });
    g.hints++;
    CX.board.arrows = [{ from: r.best.slice(0, 2), to: r.best.slice(2, 4), c: 'b' }]; CX.board.paint();
  } catch (e) { toast(esc(e.message)); }
}
async function cxDraw(){
  const g = CX.g; if (!g || g.over) return;
  if (g.sans.length < 30) return toast(`${esc(g.bot.name)} wants to play on`);
  try {
    const r = await cxGo({ fen: g.ch.fen(), depth: 12 }), cp = cxCp(r.lines[0]) * (g.ch.turn() === g.me ? -1 : 1);   // from the bot's side
    if (cp <= 30) cxEnd('draw', 'agreed'); else toast(`${esc(g.bot.name)} declines: it thinks it's better`);
  } catch {}
}

function cxEnd(res, reason){
  const g = CX.g; if (!g || g.over) return;
  g.over = { res, reason };
  CX.board?.allow(null);
  cxSound(res === 'win' ? 'win' : res === 'loss' ? 'lose' : 'move');
  let delta = 0;
  if (g.mode === 'ranked') {
    const me = CX.d.rating ?? 400, n = cxRanked().length, E = 1 / (1 + Math.pow(10, (g.bot.elo - me) / 400)), S = res === 'win' ? 1 : res === 'draw' ? 0.5 : 0;
    delta = Math.round((n < 10 ? 40 : n < 30 ? 32 : 24) * (S - E));
    if (res === 'win') delta = Math.max(delta, 3); if (res === 'loss') delta = Math.min(delta, -3);
    CX.d.rating = Math.max(100, me + delta);
    CX.d.peak = Math.max(CX.d.peak || 0, CX.d.rating);
    CX.d.streak = res === 'win' ? Math.max(0, CX.d.streak) + 1 : res === 'loss' ? Math.min(0, CX.d.streak) - 1 : 0;
  }
  g.delta = delta;
  const rec = { id: g.id, at: g.at, mode: g.mode, me: g.me, bot: g.bot, tc: g.tcName, res, reason, uci: g.uci, sans: g.sans, before: g.before, delta, after: CX.d.rating, opening: g.opening?.name || null, hints: g.hints, undos: g.undos, from: g.from };
  CX.d.games.unshift(rec); CX.d.games = CX.d.games.slice(0, 150);
  cxSave(); cxLive();
  if (window.VIEW === 'chess' && !CX.view) { cxSideRender(); cxBars(); cxEndShow(); }
  if (CFG.chAutoReview && g.uci.length >= 4 && typeof cxAnalyse === 'function') cxAnalyse(rec).catch(() => {});
}
function cxEndShow(){
  const g = CX.g, el = $('cxEnd'); if (!el || !g?.over) return;
  const { res, reason } = g.over, ranked = g.mode === 'ranked';
  const before = g.before, after = before + g.delta, k0 = cxRank(before), k1 = cxRank(after);
  const pct = r => { const k = cxRank(r); return k.to ? Math.round((r - k.from) / (k.to - k.from) * 100) : 100; };
  el.hidden = false;
  el.innerHTML = `<div class="cx-endc ${res}">
    <b class="cx-end-t">${res === 'win' ? 'You won' : res === 'loss' ? 'You lost' : 'Draw'}</b><small>${reason}</small>
    ${ranked ? `<div class="cx-end-r">${cxBadge(k1.t, 48)}<div><span class="cx-delta ${g.delta >= 0 ? 'up' : 'dn'}">${g.delta >= 0 ? '+' : ''}<span id="cxDelta">0</span></span><b>${k1.name}</b>
      <div class="cx-meter"><i id="cxEndBar" style="width:${pct(before)}%"></i></div><small id="cxEndR">${before} MMR</small></div></div>
      ${k1.name !== k0.name ? `<div class="cx-promo-t ${after > before ? 'up' : 'dn'}">${after > before ? 'Promoted to' : 'Down to'} ${k1.name}</div>` : ''}` : ''}
    <div class="cx-end-a"><button class="btn primary" data-cx="review">${svg(cxI.star, 15)}Game review</button><button class="btn" data-cx="again">${ranked ? 'Next match' : 'Rematch'}</button></div></div>`;
  el.onclick = e => { if (e.target === el) el.hidden = true; };
  if (!ranked) return;
  const t0 = performance.now(), step = t => {
    const p = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - p, 3), d = $('cxDelta'), r = $('cxEndR'), bar = $('cxEndBar');
    if (!d) return;
    d.textContent = Math.round(Math.abs(g.delta) * e); r.textContent = Math.round(before + g.delta * e) + ' MMR';
    if (p >= 1 && bar) bar.style.width = pct(after) + '%';
    if (p < 1) requestAnimationFrame(step);
  };
  setTimeout(() => requestAnimationFrame(step), 350);
}
cxResume();
