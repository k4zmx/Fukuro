// PC stats for the Overview card, main process side. Runs only while the renderer asks (the card is on screen):
// one PowerShell loop for CPU load, clock and the ACPI thermal zone (no admin needed), nvidia-smi in its own loop
// mode for the GPU, and Node for RAM and drives. Sends one snapshot every 2 s.
const os = require('os'), fs = require('fs'), http = require('http'), { spawn } = require('child_process');

module.exports = function setupPcStats({ ipcMain, getWin }){
  let ps = null, nv = null, tick = null, last = {cpu: null, gpu: null}, drives = [], drivesAt = 0;
  const PS = `$ErrorActionPreference='SilentlyContinue'; while ($true) {
    $p = Get-CimInstance Win32_PerfFormattedData_Counters_ProcessorInformation -Filter "Name='_Total'";
    $t = (Get-CimInstance Win32_PerfFormattedData_Counters_ThermalZoneInformation | Measure-Object -Property HighPrecisionTemperature -Maximum).Maximum;
    [Console]::Out.WriteLine((@{ load = $p.PercentProcessorUtility; mhz = $p.ProcessorFrequency * $p.PercentProcessorPerformance / 100; t = $t } | ConvertTo-Json -Compress));
    Start-Sleep -Seconds 2 }`;
  const lines = (proc, fn) => { let buf = ''; proc.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l) fn(l); } }); };

  function readDrives(){
    if (Date.now() - drivesAt < 30000) return drives;
    drivesAt = Date.now();
    drives = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l => l + ':\\').filter(p => { try { return fs.existsSync(p); } catch { return false; } }).map(p => {
      try { const s = fs.statfsSync(p), total = s.blocks * s.bsize, free = s.bavail * s.bsize; return total > 0 ? {name: p.slice(0, 2), total, used: total - free} : null; } catch { return null; }
    }).filter(Boolean);
    return drives;
  }
  // LibreHardwareMonitor's local web server (http://localhost:8085/data.json): a tree of hardware > type > sensor
  const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
  function readLHM(){
    return new Promise(res => {
      const req = http.get({host: '127.0.0.1', port: 8085, path: '/data.json', timeout: 900}, r => {
        let b = ''; r.on('data', d => b += d); r.on('end', () => { try { res(lhmPick(JSON.parse(b))); } catch { res(null); } });
      });
      req.on('timeout', () => req.destroy()); req.on('error', () => res(null));
    });
  }
  function lhmPick(root){
    const s = [];
    const walk = (n, hw, type) => {
      if (n.SensorId) s.push({id: n.SensorId, hw, type, name: n.Text, v: num(n.Value)});
      for (const c of n.Children || []) walk(c, n.ImageURL?.includes('hardware') || /cpu|gpu|nvme|ssd|hdd|ram|mainboard/i.test(n.ImageURL || '') ? n.Text : hw, n.SensorId ? type : n.Text);
    };
    walk(root, '', '');
    const cpuS = s.filter(x => /^\/(intel|amd)cpu\//.test(x.id)), gpuS = s.filter(x => /^\/gpu-/.test(x.id)), nvme = s.filter(x => /^\/(nvme|hdd|ssd)\//.test(x.id));
    const find = (arr, type, re) => arr.find(x => x.type === type && re.test(x.name))?.v ?? null;
    const clocks = cpuS.filter(x => x.type === 'Clocks' && /Core #\d+$/.test(x.name)).map(x => x.v).filter(Boolean);
    if (!cpuS.length && !gpuS.length) return null;
    return {
      cpuTemp: find(cpuS, 'Temperatures', /^(CPU Package|Core \(Tctl\/Tdie\)|Tctl)/) ?? find(cpuS, 'Temperatures', /Core Max/),
      cpuLoad: find(cpuS, 'Load', /^CPU Total$/), cpuW: find(cpuS, 'Powers', /^(CPU )?Package$/),
      cpuMhz: clocks.length ? Math.round(clocks.reduce((a, b) => a + b, 0) / clocks.length) : null,
      gpuW: find(gpuS, 'Powers', /^GPU (Package|Power)$/), gpuHot: find(gpuS, 'Temperatures', /Hot Spot/),
      diskTemp: find(nvme, 'Temperatures', /^(Composite Temperature|Temperature)$/),
    };
  }
  function start(){
    if (tick) return;
    ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS], { windowsHide: true });
    lines(ps, l => { try { const j = JSON.parse(l); last.cpu = {load: Math.min(100, Math.round(j.load)), mhz: Math.round(j.mhz), temp: j.t ? Math.round(j.t / 10 - 273.15) : null}; } catch {} });
    ps.on('error', () => { ps = null; });
    nv = spawn('nvidia-smi', ['--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total', '--format=csv,noheader,nounits', '-l', '2'], { windowsHide: true });
    lines(nv, l => { const [name, load, temp, mu, mt] = l.split(',').map(s => s.trim()); if (+mt) last.gpu = {name: name.replace(/^NVIDIA (GeForce )?/, ''), load: +load, temp: +temp, vramUsed: +mu * 1048576, vramTotal: +mt * 1048576}; });
    nv.on('error', () => { nv = null; last.gpu = false; });   // no NVIDIA card: the card hides the GPU row
    const send = async () => {
      const w = getWin(); if (!w || w.isDestroyed()) return;
      const cpu = {...last.cpu, name: os.cpus()[0]?.model.replace(/\(R\)|\(TM\)|CPU|@.*$/g, '').replace(/\s+/g, ' ').trim()};
      const gpu = last.gpu && {...last.gpu}, drv = readDrives().map(d => ({...d}));
      // LibreHardwareMonitor, when it runs, has the real sensors: package temp, core clocks, power, SSD temp
      const l = await readLHM();
      if (l) {
        if (l.cpuTemp != null) cpu.temp = l.cpuTemp;
        if (l.cpuLoad != null) cpu.load = l.cpuLoad;
        if (l.cpuMhz) cpu.mhz = l.cpuMhz;
        cpu.watts = l.cpuW;
        if (gpu) { gpu.watts = l.gpuW; gpu.hot = l.gpuHot; }
        if (l.diskTemp != null && drv.length === 1) drv[0].temp = l.diskTemp;
      }
      w.webContents.send('pc:stats', {cpu, gpu, ram: {total: os.totalmem(), used: os.totalmem() - os.freemem()}, drives: drv, src: l ? 'lhm' : 'windows'});
    };
    tick = setInterval(send, 2000); setTimeout(send, 400);
  }
  function stop(){
    clearInterval(tick); tick = null;
    for (const p of [ps, nv]) try { p?.kill(); } catch {}
    ps = nv = null;
  }
  ipcMain.on('pc:watch', (_, on) => on ? start() : stop());
  return stop;
};
