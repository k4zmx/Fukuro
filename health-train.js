/* =================== Health › Train: weekly plan, workout logging, rest timer, history =================== */
const hlNorm = s => (s || '').trim().toLowerCase();
const hlRange = r => { const m = String(r || '').match(/(\d+)\s*(?:[-–]\s*(\d+))?/); return m ? {lo:+m[1], hi:+(m[2] || m[1])} : null; };
// last finished session that had this exercise with at least one done set
function hlLast(name){
  for (const w of [...HL.d.workouts].sort((a, b) => b.date.localeCompare(a.date) || b.start - a.start)) {
    const x = w.ex.find(e => hlNorm(e.name) === hlNorm(name) && e.sets.some(s => s.done));
    if (x) return {date:w.date, sets:x.sets.filter(s => s.done), unit:x.unit};
  }
  return null;
}
const hlSetTxt = (s, unit) => unit === 's' ? `${s.reps} s` : `${s.kg ?? '–'}×${s.reps ?? '–'}`;
function hlHint(name, range, unit, planned){
  const last = hlLast(name), r = hlRange(range); if (!last || !r) return '';
  const all = last.sets.length >= (planned || 1) && last.sets.every(s => (s.reps || 0) >= r.hi);
  if (unit === 's') return all ? `Held ${r.hi} s on every set · try ${r.hi + 5} s` : '';
  const kg = Math.max(...last.sets.map(s => s.kg || 0)), step = kg >= 20 ? 2.5 : 1;
  return all ? `Hit ${r.hi} on every set last time · try ${hlR(kg + step)} kg` : `Same weight · aim for more reps`;
}
const hlNames = () => [...new Set([...HL.d.plan.flatMap(p => p.ex.map(e => e.name)), ...HL.d.workouts.flatMap(w => w.ex.map(e => e.name))].filter(Boolean))].sort();

/* ---------- plan ---------- */
function hlPlanHTML(){
  const today = new Date().getDay();
  return `<section class="hl-card"><div class="hl-card-h"><h3>Your week</h3><span class="sp"></span>
      <button class="btn" data-hl="empty">Empty workout</button><button class="btn primary" data-hl="dayadd">Add training day</button></div>
    ${HL.d.plan.length ? '' : '<p class="hl-sub">No training days yet. Add the days you go, what you do on each, your sets and rep ranges. Your weights update as you log.</p>'}
    <ul class="hl-plan">${hlWeekOrder().map(wd => { const p = HL.d.plan.find(x => x.wd === wd);
      if (!p) return `<li class="hl-pd off${wd === today ? ' hl-cur' : ''}"><div class="hl-pd-h"><b>${hlDayName(wd)}</b><span>Rest</span><button class="hl-lnk" data-hl="dayadd" data-wd="${wd}">+ Add</button></div></li>`;
      return `<li class="hl-pd${wd === today ? ' hl-cur' : ''}${p.cardio ? ' cardio' : ''}"><div class="hl-pd-h"><b>${hlDayName(wd)}</b><span class="hl-pd-t">${esc(p.title || (p.cardio ? 'Cardio' : 'Workout'))}</span>
          <span class="hl-time${p.from ? '' : ' none'}">${p.from ? `${esc(p.from)}–${esc(p.to || '')}` : 'No time set'}</span><span class="sp"></span>
          ${p.cardio ? '' : `<button class="btn" data-hl="start" data-id="${p.id}">Start</button>`}<button class="hl-lnk" data-hl="dayedit" data-id="${p.id}">Edit</button></div>
        ${p.ex.length ? `<table class="hl-ex"><tbody>${p.ex.map(e => { const h = hlHint(e.name, e.reps, e.unit, e.sets);
          return `<tr><td>${esc(e.name)}</td><td>${e.sets || '–'} × ${esc(e.reps || '–')}${e.unit === 's' ? ' s' : ''}</td><td>${e.unit === 's' ? '' : hlKg(e.kg)}</td><td class="hl-hint">${esc(h)}</td></tr>`; }).join('')}</tbody></table>` : ''}</li>`; }).join('')}</ul>
    ${HL.d.plan.some(p => !p.cardio && !p.from) ? '<p class="hl-sub">Sessions with a fixed time are much easier to keep. Give every training day a time window.</p>' : ''}
  </section>`;
}
function hlDayRow(e = {}){
  return `<div class="hl-er"><input name="en" list="hlExNames" value="${esc(e.name || '')}" placeholder="Exercise"><input name="es" inputmode="numeric" value="${e.sets ?? 3}" title="Sets">
    <input name="er" value="${esc(e.reps || '8-12')}" title="Reps (range)"><input name="ek" inputmode="decimal" value="${e.kg ?? ''}" placeholder="kg" title="Current weight">
    <select name="eu"><option value="kg"${e.unit !== 's' ? ' selected' : ''}>reps</option><option value="s"${e.unit === 's' ? ' selected' : ''}>seconds</option></select>
    <button type="button" class="sd-ic" data-er="del" aria-label="Remove">×</button><input type="hidden" name="eid" value="${e.id || ''}"></div>`;
}
function hlDaySheet(p, wd){
  const taken = new Set(HL.d.plan.filter(x => x !== p).map(x => x.wd));
  p ||= {wd: wd ?? hlWeekOrder().find(d => !taken.has(d)) ?? 1, title:'', from:'', to:'', cardio:false, ex:[]};
  openSheet(`<h2>${p.id ? 'Edit' : 'Add'} training day</h2>
    <div class="nums n2"><label>Day<select name="wd">${hlWeekOrder().map(d => `<option value="${d}"${d === p.wd ? ' selected' : ''}${taken.has(d) ? ' disabled' : ''}>${hlDayName(d)}${taken.has(d) ? ' (planned)' : ''}</option>`).join('')}</select></label>
      <label>What you train<input name="title" value="${esc(p.title)}" placeholder="e.g. Chest + triceps"></label>
      <label>From<input name="from" type="time" value="${esc(p.from)}"></label><label>To<input name="to" type="time" value="${esc(p.to)}"></label></div>
    <label class="hl-cbx"><input type="checkbox" name="cardio"${p.cardio ? ' checked' : ''}> Cardio day (no exercises to log)</label>
    <div class="hl-ers hl-wide-m"><div class="hl-er head"><span>Exercise</span><span>Sets</span><span>Reps</span><span>Weight</span><span>Count</span><span></span></div>${(p.ex.length ? p.ex : [{}]).map(hlDayRow).join('')}</div>
    <button type="button" class="btn" data-er="add">+ Exercise</button>
    <datalist id="hlExNames">${hlNames().map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    <p class="field-note">Reps can be a range like 8-12. When you hit the top of the range on every set, Fukurō suggests a bit more weight.</p>
    ${sheetActions(!!p.id)}`, f => {
    if (!f.cardio.checked && (!f.from.value || !f.to.value)) { toast('Give this day a time window'); f.from.focus(); return false; }
    const rows = [...$('mdForm').querySelectorAll('.hl-er:not(.head)')].map(r => ({id:r.querySelector('[name=eid]').value || uid('x'), name:r.querySelector('[name=en]').value.trim(),
      sets:hlNum(r.querySelector('[name=es]').value) || 3, reps:r.querySelector('[name=er]').value.trim(), kg:hlNum(r.querySelector('[name=ek]').value), unit:r.querySelector('[name=eu]').value})).filter(x => x.name);
    const d = {id:p.id || uid('pd'), wd:+f.wd.value, title:f.title.value.trim(), from:f.from.value, to:f.to.value, cardio:f.cardio.checked, ex:f.cardio.checked ? [] : rows};
    if (p.id) Object.assign(HL.d.plan.find(x => x.id === p.id), d); else HL.d.plan.push(d);
    saveHealth(); MODS.health.render(); if (typeof render === 'function') render();
  });
  $('mdForm').onclick = e => {
    const b = e.target.closest('[data-er], [data-sheet=delete]'); if (!b) return;
    if (b.dataset.sheet === 'delete') { HL.d.plan = HL.d.plan.filter(x => x.id !== p.id); saveHealth(); closeSheet(); MODS.health.render(); if (typeof render === 'function') render(); return; }
    if (b.dataset.er === 'add') { $('mdForm').querySelector('.hl-ers').insertAdjacentHTML('beforeend', hlDayRow()); $('mdForm').querySelector('.hl-er:last-child [name=en]').focus(); }
    if (b.dataset.er === 'del') b.closest('.hl-er').remove();
  };
}

/* ---------- live workout ---------- */
function hlStart(p){
  if (HL.d.live) { toast('Finish or cancel the workout in progress first'); return hlGo('train'); }
  HL.d.live = {id:uid('w'), dayId:p?.id || null, title:p?.title || 'Workout', date:todayISO(), start:Date.now(),
    ex:(p?.ex || []).map(e => hlLiveEx(e.name, e.unit, e.reps, e.sets, e.kg))};
  HL.focus = {ei:0, si:0}; saveHealth(); hlGo('train');
}
function hlLiveEx(name, unit = 'kg', reps = '8-12', sets = 3, kg = null){
  const last = hlLast(name), n = Math.max(sets || 3, 1), top = last ? Math.max(...last.sets.map(s => s.kg || 0)) : null;
  return {name, unit, range:reps, planned:n, sets:Array.from({length:n}, (_, i) => ({kg:last?.sets[i]?.kg ?? top ?? kg ?? null, reps:last?.sets[i]?.reps ?? null, done:false}))};
}
function hlLiveHTML(){
  const L = HL.d.live, mins = Math.floor((Date.now() - L.start) / 60000);
  return `<section class="hl-card hl-live-h"><div><small>Workout in progress</small><b>${esc(L.title)}</b></div><span class="hl-clock" id="hlClock">${mins} min</span><span class="sp"></span>
      <button class="hl-lnk" data-hl="cancel">Cancel workout</button><button class="btn primary" data-hl="finish" title="Ctrl+Enter">Finish</button></section>
    <div class="hl-exs">${L.ex.map((e, ei) => { const last = hlLast(e.name), hint = hlHint(e.name, e.range, e.unit, e.planned);
      return `<section class="hl-card hl-exc" data-ei="${ei}"><div class="hl-exc-h"><b>${esc(e.name)}</b><span>${e.planned} × ${esc(e.range || '')}${e.unit === 's' ? ' s' : ''}</span><span class="sp"></span><button class="sd-ic" data-hl="exdel" aria-label="Remove exercise">×</button></div>
        ${last ? `<p class="hl-last">Last time (${parseISO(last.date).toLocaleDateString('en-GB', {day:'numeric', month:'short'})}): ${last.sets.map(s => hlSetTxt(s, e.unit)).join(', ')}</p>` : '<p class="hl-last">First time logging this one</p>'}
        ${hint ? `<p class="hl-hint">${esc(hint)}</p>` : ''}
        <div class="hl-sets">${e.sets.map((s, si) => `<div class="hl-set${s.done ? ' done' : ''}" data-si="${si}"><span class="hl-sn">${si + 1}</span>
          ${e.unit === 's' ? '' : `<input class="hl-kg" data-f="kg" inputmode="decimal" value="${s.kg ?? ''}" placeholder="kg"><span class="hl-x">×</span>`}
          <input class="hl-rp" data-f="reps" inputmode="numeric" value="${s.reps ?? ''}" placeholder="${e.unit === 's' ? 'sec' : esc(e.range || 'reps')}">
          <button class="hl-ck${s.done ? ' on' : ''}" data-hl="setdone" aria-label="Set done">${STI.check}</button><button class="hl-lnk dim" data-hl="setdel" aria-label="Remove set">×</button></div>`).join('')}</div>
        <button class="hl-lnk" data-hl="setadd" title="Alt+S">+ Set</button></section>`; }).join('')}
      <form class="hl-card hl-exadd" id="hlExAdd"><input name="name" list="hlExNames2" placeholder="Add an exercise"><datalist id="hlExNames2">${hlNames().map(n => `<option value="${esc(n)}">`).join('')}</datalist><button class="btn">Add</button></form>
    </div>
    <p class="hl-keys">Enter in reps = set done + rest timer · Alt+S = add a set · Ctrl+Enter = finish</p>`;
}
function hlFocusSet(){
  const f = HL.focus; HL.focus = null; if (!f) return;
  const row = HLV.querySelector(`.hl-exc[data-ei="${f.ei}"] .hl-set[data-si="${f.si}"]`);
  (row?.querySelector('.hl-kg') || row?.querySelector('.hl-rp'))?.focus();
}
let hlSaveTm;
HLV.addEventListener('input', e => {
  const inp = e.target.closest('.hl-set input'); if (!inp || !HL.d.live) return;
  const ei = +inp.closest('.hl-exc').dataset.ei, si = +inp.closest('.hl-set').dataset.si;
  HL.d.live.ex[ei].sets[si][inp.dataset.f] = hlNum(inp.value);
  clearTimeout(hlSaveTm); hlSaveTm = setTimeout(saveHealth, 500);
});
HLV.addEventListener('keydown', e => {
  const inp = e.target.closest('.hl-set input'); if (!inp || !HL.d.live) return;
  const ei = +inp.closest('.hl-exc').dataset.ei, si = +inp.closest('.hl-set').dataset.si;
  if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); if (inp.classList.contains('hl-kg')) return inp.parentElement.querySelector('.hl-rp').focus(); hlSetDone(ei, si, true); }
  if (e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); hlAddSet(ei); }
});
function hlSetDone(ei, si, on){
  const L = HL.d.live, s = L.ex[ei].sets[si];
  s.done = on ?? !s.done;
  if (s.done) {
    hlRestStart();
    const nx = si + 1 < L.ex[ei].sets.length ? {ei, si:si + 1} : ei + 1 < L.ex.length ? {ei:ei + 1, si:0} : null;
    HL.focus = nx;
  }
  saveHealth(); MODS.health.render();
}
function hlAddSet(ei){
  const sets = HL.d.live.ex[ei].sets, prev = sets.at(-1) || {};
  sets.push({kg:prev.kg ?? null, reps:prev.reps ?? null, done:false}); HL.focus = {ei, si:sets.length - 1};
  saveHealth(); MODS.health.render();
}
function hlFinish(){
  const L = HL.d.live; if (!L) return;
  const sets = L.ex.reduce((a, e) => a + e.sets.filter(s => s.done).length, 0);
  openSheet(`<h2>Finish workout</h2>
    <p class="field-note">${sets} set${sets === 1 ? '' : 's'} done${sets ? '' : ' · nothing will be saved'}</p>
    <div class="nums n2"><label>Duration (min)<input name="dur" inputmode="numeric" value="${Math.max(1, Math.round((Date.now() - L.start) / 60000))}"></label>
      <label>Energy<select name="energy"><option value="">–</option>${[1, 2, 3, 4, 5].map(n => `<option value="${n}">${n} · ${['very low', 'low', 'okay', 'good', 'great'][n - 1]}</option>`).join('')}</select></label></div>
    <label class="hl-note">Note<textarea name="note" rows="2" placeholder="Optional"></textarea></label>
    ${sheetActions(false)}`, f => {
    HL.d.live = null; hlRestStop();
    if (!sets) { saveHealth(); MODS.health.render(); return; }
    const w = {...L, dur:hlNum(f.dur.value), energy:hlNum(f.energy.value), note:f.note.value.trim(), ex:L.ex.map(e => ({name:e.name, unit:e.unit, sets:e.sets.filter(s => s.done)})).filter(e => e.sets.length)};
    HL.d.workouts.push(w);
    // the plan keeps the weight you actually lifted
    const p = HL.d.plan.find(x => x.id === L.dayId);
    if (p) for (const e of w.ex) { const pe = p.ex.find(x => hlNorm(x.name) === hlNorm(e.name)); const kg = Math.max(...e.sets.map(s => s.kg || 0)); if (pe && e.unit !== 's' && kg) pe.kg = kg; }
    if (CFG.hlHabit !== false && typeof HB !== 'undefined') { const h = HB.list.find(x => x.id === 'hgym') || HB.list.find(x => /gym/i.test(x.name)); if (h && !h.days[w.date]) toggleDay(h, w.date); }
    saveHealth(); MODS.health.render();
    toast(`Workout saved · ${sets} sets in ${w.dur} min`);
  });
}

/* ---------- rest timer (chime + notification from the Timers page) ---------- */
let hlRestTick = null;
function hlRestStart(){ HL.rest = {end:Date.now() + (HL.d.set.rest || 90) * 1000}; clearInterval(hlRestTick); hlRestTick = setInterval(hlRestUpdate, 250); }
function hlRestStop(){ HL.rest = null; clearInterval(hlRestTick); $('hlRest')?.remove(); }
function hlRestHTML(){ return HL.rest ? `<div class="hl-rest" id="hlRest"><small>Rest</small><b id="hlRestT">${fmtSec(Math.max(0, Math.ceil((HL.rest.end - Date.now()) / 1000)))}</b><button class="hl-lnk" data-hl="rest15">+15 s</button><button class="hl-lnk" data-hl="restskip">Skip</button></div>` : ''; }
function hlRestUpdate(){
  const left = HL.rest ? Math.ceil((HL.rest.end - Date.now()) / 1000) : 0;
  if (!HL.rest || left <= 0) { const was = !!HL.rest; hlRestStop(); if (was) document.hasFocus() ? chime() : notify('Rest is over', 'Time for the next set'); return; }
  if (window.VIEW === 'health' && !$('hlRest')) HLV.insertAdjacentHTML('beforeend', hlRestHTML());
  const t = $('hlRestT'); if (t) t.textContent = fmtSec(left);
  const c = $('hlClock'); if (c && HL.d.live) c.textContent = Math.floor((Date.now() - HL.d.live.start) / 60000) + ' min';
}

/* ---------- history + progress ---------- */
function hlHistoryHTML(){
  const ws = [...HL.d.workouts].sort((a, b) => b.date.localeCompare(a.date) || b.start - a.start).slice(0, 12), names = hlNames().filter(n => HL.d.workouts.some(w => w.ex.some(e => hlNorm(e.name) === hlNorm(n))));
  HL.prog ||= names[0] || null;
  return `<div class="hl-cols">
    <section class="hl-card"><h3>History</h3>${ws.length ? `<ul class="hl-hist">${ws.map(w => { const n = w.ex.reduce((a, e) => a + e.sets.length, 0), vol = w.ex.reduce((a, e) => a + e.sets.reduce((b, s) => b + (e.unit === 's' ? 0 : (s.kg || 0) * (s.reps || 0)), 0), 0);
      return `<li><span><b>${esc(w.title || 'Workout')}</b><small>${parseISO(w.date).toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short'})} · ${w.dur || '?'} min · ${n} sets${vol ? ` · ${Math.round(vol).toLocaleString('en-US').replace(/,/g, ' ')} kg moved` : ''}${w.energy ? ` · energy ${w.energy}/5` : ''}</small>
        <small class="hl-hx">${w.ex.map(e => `${esc(e.name)} ${e.sets.map(s => hlSetTxt(s, e.unit)).join(', ')}`).join(' · ')}</small></span><button class="sd-ic" data-hl="wdel" data-id="${w.id}" aria-label="Delete">×</button></li>`; }).join('')}</ul>` : '<p class="hl-sub">Finished workouts show up here.</p>'}
      ${HL.d.cardio.length ? `<h3 class="hl-h3b">Cardio</h3><ul class="hl-hist">${[...HL.d.cardio].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6).map(c => `<li><span><b>${esc(HL_CARDIO.find(x => x[0] === c.type)?.[1] || c.type)} · ${c.min} min</b><small>${parseISO(c.date).toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short'})}${c.note ? ' · ' + esc(c.note) : ''}</small></span><button class="sd-ic" data-hl="cdel" data-id="${c.id}" aria-label="Delete">×</button></li>`).join('')}</ul>` : ''}
    </section>
    <section class="hl-card"><div class="hl-card-h"><h3>Progress</h3><span class="sp"></span>${names.length ? `<select id="hlProg">${names.map(n => `<option${n === HL.prog ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>` : ''}</div>
      ${HL.prog ? hlProgChart(HL.prog) : '<p class="hl-sub">After a few sessions, each exercise gets a chart of your best set.</p>'}
      <form class="hl-cardio wide" id="hlCardio"><h3>Log cardio</h3><input name="date" type="date" value="${todayISO()}"><select name="type">${HL_CARDIO.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><input name="min" inputmode="numeric" placeholder="min"><input name="note" placeholder="Note (optional)"><button class="btn">Log</button></form>
    </section></div>`;
}
function hlProgChart(name){
  const pts = HL.d.workouts.map(w => ({date:w.date, e:w.ex.find(x => hlNorm(x.name) === hlNorm(name))})).filter(p => p.e)
    .map(p => { const best = p.e.sets.reduce((a, s) => (p.e.unit === 's' ? s.reps || 0 : s.kg || 0) > (p.e.unit === 's' ? a.reps || 0 : a.kg || 0) ? s : a, {}); return {date:p.date, v:p.e.unit === 's' ? best.reps || 0 : best.kg || 0, s:best, unit:p.e.unit}; })
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!pts.length) return '';
  if (pts.length === 1) return `<p class="hl-sub">One session so far: ${hlSetTxt(pts[0].s, pts[0].unit)}. The chart starts after the second.</p>`;
  const W = 560, H = 190, L = 40, B = 24, lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v)), pad = (hi - lo) * 0.15 || 2, y0 = lo - pad, y1 = hi + pad;
  const x = i => L + i / (pts.length - 1) * (W - L - 12), y = v => 8 + (1 - (v - y0) / (y1 - y0)) * (H - B - 8), u = pts[0].unit === 's' ? ' s' : ' kg';
  const ticks = [y0 + pad, (y0 + y1) / 2, y1 - pad];
  return `<svg class="hl-chart" viewBox="0 0 ${W} ${H}">${ticks.map(t => `<line x1="${L}" x2="${W - 8}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${hlR(t)}</text>`).join('')}
    <polyline points="${pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' ')}"/>${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="3.5"><title>${p.date} · ${hlSetTxt(p.s, p.unit)}</title></circle>`).join('')}
    <text x="${x(0)}" y="${H - 6}">${parseISO(pts[0].date).toLocaleDateString('en-GB', {day:'numeric', month:'short'})}</text><text x="${x(pts.length - 1)}" y="${H - 6}" text-anchor="end">${parseISO(pts.at(-1).date).toLocaleDateString('en-GB', {day:'numeric', month:'short'})}</text>
    <text class="hl-cv" x="${x(pts.length - 1)}" y="${y(pts.at(-1).v) - 9}" text-anchor="end">${hlR(pts.at(-1).v)}${u}</text></svg>
    <p class="hl-sub">Best set per session. ${pts.at(-1).v > pts[0].v ? `Up ${hlR(pts.at(-1).v - pts[0].v)}${u} since ${parseISO(pts[0].date).toLocaleDateString('en-GB', {day:'numeric', month:'short'})}.` : ''}</p>`;
}
function hlTrainHTML(){ return HL.d.live ? hlLiveHTML() : hlPlanHTML() + hlHistoryHTML(); }

function hlTrainClick(a, b){
  const L = HL.d.live, ei = +b.closest('.hl-exc')?.dataset.ei, si = +b.closest('.hl-set')?.dataset.si;
  switch (a) {
    case 'dayadd': hlDaySheet(null, b.dataset.wd != null ? +b.dataset.wd : undefined); return true;
    case 'dayedit': hlDaySheet(HL.d.plan.find(p => p.id === b.dataset.id)); return true;
    case 'finish': hlFinish(); return true;
    case 'cancel': { const keep = L; HL.d.live = null; hlRestStop(); saveHealth(); MODS.health.render(); toast('Workout cancelled', [['Undo', () => { HL.d.live = keep; saveHealth(); MODS.health.render(); }]]); return true; }
    case 'setdone': hlSetDone(ei, si); return true;
    case 'setadd': hlAddSet(ei); return true;
    case 'setdel': L.ex[ei].sets.splice(si, 1); saveHealth(); MODS.health.render(); return true;
    case 'exdel': L.ex.splice(ei, 1); saveHealth(); MODS.health.render(); return true;
    case 'rest15': if (HL.rest) HL.rest.end += 15000; return true;
    case 'restskip': hlRestStop(); return true;
    case 'wdel': { const w = HL.d.workouts.find(x => x.id === b.dataset.id); HL.d.workouts = HL.d.workouts.filter(x => x !== w); saveHealth(); MODS.health.render(); toast('Workout deleted', [['Undo', () => { HL.d.workouts.push(w); saveHealth(); MODS.health.render(); }]]); return true; }
    case 'cdel': { const c = HL.d.cardio.find(x => x.id === b.dataset.id); HL.d.cardio = HL.d.cardio.filter(x => x !== c); saveHealth(); MODS.health.render(); toast('Cardio deleted', [['Undo', () => { HL.d.cardio.push(c); saveHealth(); MODS.health.render(); }]]); return true; }
  }
  return false;
}
function hlTrainSubmit(f){
  if (f.id !== 'hlExAdd') return false;
  const name = f.name.value.trim(); if (!name || !HL.d.live) return true;
  const pe = HL.d.plan.flatMap(p => p.ex).find(x => hlNorm(x.name) === hlNorm(name));
  HL.d.live.ex.push(hlLiveEx(name, pe?.unit, pe?.reps, pe?.sets, pe?.kg)); HL.focus = {ei:HL.d.live.ex.length - 1, si:0};
  saveHealth(); MODS.health.render(); return true;
}
HLV.addEventListener('change', e => { if (e.target.id === 'hlProg') { HL.prog = e.target.value; MODS.health.render(); } });
