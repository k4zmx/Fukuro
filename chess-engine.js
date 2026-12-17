// Stockfish for the Chess page (main process). Fetched from its GitHub release on first use, like yt-dlp,
// and run as one UCI process that does one search at a time; it quits after a few idle minutes.
const { spawn, execFile } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');

module.exports = ({ ipcMain, net, app, getWin }) => {
  const bin = path.join(app.getPath('userData'), 'bin'), exe = path.join(bin, 'stockfish.exe');
  const URLS = ['https://github.com/official-stockfish/Stockfish/releases/latest/download/stockfish-windows-x86-64-universal.zip',
    'https://github.com/official-stockfish/Stockfish/releases/download/sf_19/stockfish-windows-x86-64-universal.zip'];
  let proc = null, buf = '', waiters = [], chain = Promise.resolve(), opts = {}, idle = null, getting = null;

  const send = s => { if (proc) proc.stdin.write(s + '\n'); };
  const until = (pred, onLine) => new Promise(res => {
    const w = l => { if (l === null) return done(null); onLine?.(l); if (pred(l)) done(l); };
    const done = v => { waiters = waiters.filter(x => x !== w); res(v); };
    waiters.push(w);
  });
  async function start(){
    if (proc) return;
    proc = spawn(exe, [], { cwd: bin, windowsHide: true });
    proc.stdout.on('data', d => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); for (const w of [...waiters]) w(l); }
    });
    proc.on('exit', () => { proc = null; opts = {}; buf = ''; for (const w of [...waiters]) w(null); });
    proc.on('error', () => {});
    send('uci'); await until(l => l === 'uciok');
    setopt('Threads', Math.max(1, Math.min(8, Math.floor(os.cpus().length / 2))));
    setopt('Hash', 64);
  }
  function setopt(name, value){ if (opts[name] === value) return; opts[name] = value; send(`setoption name ${name} value ${value}`); }
  const parse = l => {
    const g = k => { const m = l.match(new RegExp(`\\b${k} (-?\\d+)`)); return m ? +m[1] : null; };
    if (/ (upper|lower)bound /.test(l)) return null;
    const pv = l.match(/ pv (.+)$/); if (!pv) return null;
    return { k: g('multipv') || 1, depth: g('depth'), cp: g('score cp'), mate: g('score mate'), pv: pv[1].split(' ') };
  };
  async function search({ fen, depth, movetime, nodes, multipv = 1, elo, skill }){
    await start();
    if (!proc) throw new Error('engine did not start');
    setopt('MultiPV', multipv);
    setopt('UCI_LimitStrength', elo ? 'true' : 'false');
    if (elo) setopt('UCI_Elo', Math.max(1320, Math.min(3190, Math.round(elo))));
    setopt('Skill Level', skill ?? 20);
    send('isready'); await until(l => l === 'readyok');
    send(`position fen ${fen}`);
    const lines = {};
    const t = setTimeout(() => send('stop'), Math.max(30000, (movetime || 0) + 10000));
    send('go' + (depth ? ` depth ${depth}` : '') + (movetime ? ` movetime ${movetime}` : '') + (nodes ? ` nodes ${nodes}` : '') + (!depth && !movetime && !nodes ? ' depth 12' : ''));
    const end = await until(l => l.startsWith('bestmove'), l => { if (l.startsWith('info ')) { const p = parse(l); if (p) lines[p.k] = p; } });
    clearTimeout(t);
    if (!end) throw new Error('engine stopped');
    return { best: end.split(' ')[1], lines: Object.values(lines).sort((a, b) => a.k - b.k) };
  }
  // one job at a time; the process quits after 4 idle minutes
  const job = fn => {
    const p = chain.then(() => { clearTimeout(idle); return fn(); });
    chain = p.catch(() => {}).then(() => { clearTimeout(idle); idle = setTimeout(() => { send('quit'); }, 240000); });
    return p;
  };

  async function install(){
    if (fs.existsSync(exe)) return;
    return getting ||= (async () => {
      fs.mkdirSync(bin, { recursive: true });
      let r = null;
      for (const u of URLS) { try { r = await net.fetch(u); if (r.ok) break; } catch { r = null; } }
      if (!r || !r.ok) throw new Error('download failed' + (r ? ` (${r.status})` : ''));
      const total = +r.headers.get('content-length') || 0, reader = r.body.getReader(), parts = [];
      let got = 0, shown = -1;
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        parts.push(value); got += value.length;
        const pct = total ? Math.floor(got / total * 100) : 0;
        const w = getWin(); if (pct !== shown && w && !w.isDestroyed()) { shown = pct; w.webContents.send('chess:dl', pct); }
      }
      const zip = path.join(bin, 'stockfish.zip'), tmp = path.join(bin, 'stockfish-tmp');
      fs.writeFileSync(zip, Buffer.concat(parts));
      fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp);
      // Windows' own bsdtar reads zip files but mangles non-ASCII paths (the ō in Fukurō), so it runs inside bin with relative names
      await new Promise((res, rej) => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', 'stockfish.zip', '-C', 'stockfish-tmp'], { cwd: bin, windowsHide: true },
        (e, _o, er) => e ? rej(new Error('unzip failed: ' + String(er || e.message).trim().slice(0, 120))) : res()));
      const find = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { const x = find(p); if (x) return x; } else if (/^stockfish.*\.exe$/i.test(f.name)) return p; } };
      const found = find(tmp);
      if (!found) throw new Error('no engine in the download');
      fs.renameSync(found, exe);
      fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(zip, { force: true });
    })().finally(() => { getting = null; });
  }

  ipcMain.handle('chess:state', () => ({ ready: fs.existsSync(exe) }));
  ipcMain.handle('chess:install', async () => { try { await install(); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; } });
  ipcMain.handle('chess:go', async (_, o) => { try { return { ok: true, ...(await job(() => search(o))) }; } catch (e) { return { ok: false, error: e.message }; } });
  ipcMain.handle('chess:new', () => job(async () => { await start(); send('ucinewgame'); send('isready'); await until(l => l === 'readyok'); return true; }).catch(() => false));
  ipcMain.on('chess:stop', () => send('stop'));
  return () => { if (proc) { send('quit'); setTimeout(() => proc?.kill(), 500); } };
};
