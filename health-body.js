/* =================== Health › Body: weigh-ins, trend, measurements, supplements =================== */
const HL_MEAS = [['waist', 'Waist'], ['chest', 'Chest'], ['arm', 'Arm'], ['hip', 'Hips'], ['thigh', 'Thigh']];
function hlAddWeight(w){
  const old = hlWeightOn(w.date);   // one entry per day; measurements share it
  if (old) Object.assign(old, Object.fromEntries(Object.entries(w).filter(([, v]) => v != null && v !== '')));
  else HL.d.weights.push(w);
  if (!HL.d.set.startKg && !HL.d.set.startDate) { HL.d.set.startKg = w.kg; HL.d.set.startDate = w.date; }
  saveHealth(); MODS.health.render(); toast(`Weight logged · ${hlKg(w.kg)}`);
}
function hlWeightChart(){
  const ws = hlWeightsSorted().slice(-90); if (ws.length < 2) return '<p class="hl-sub">Weigh yourself in the morning, after the toilet, before eating. The chart starts after two weigh-ins.</p>';
  const W = 760, H = 230, L = 44, B = 26, t0 = parseISO(ws[0].date).getTime(), t1 = Math.max(parseISO(ws.at(-1).date).getTime(), t0 + 864e5);
  const lo = Math.min(...ws.map(w => w.kg)), hi = Math.max(...ws.map(w => w.kg)), pad = Math.max(0.5, (hi - lo) * 0.15), y0 = lo - pad, y1 = hi + pad;
  const x = d => L + (parseISO(d).getTime() - t0) / (t1 - t0) * (W - L - 16), y = v => 10 + (1 - (v - y0) / (y1 - y0)) * (H - B - 10);
  const ticks = [lo, (lo + hi) / 2, hi].filter((v, i, a) => a.indexOf(v) === i), avg = ws.map(w => [w.date, hlAvg7(w.date)]), last = avg.at(-1);
  return `<svg class="hl-chart hl-wchart" viewBox="0 0 ${W} ${H}">${ticks.map(t => `<line x1="${L}" x2="${W - 8}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${hlR(t)}</text>`).join('')}
    ${ws.map(w => `<circle class="hl-dot" cx="${x(w.date)}" cy="${y(w.kg)}" r="3"><title>${w.date} · ${hlKg(w.kg)}</title></circle>`).join('')}
    <polyline points="${avg.map(([d, v]) => `${x(d)},${y(v)}`).join(' ')}"/>
    <text x="${L}" y="${H - 6}">${parseISO(ws[0].date).toLocaleDateString('en-GB', {day:'numeric', month:'short'})}</text><text x="${W - 8}" y="${H - 6}" text-anchor="end">${parseISO(ws.at(-1).date).toLocaleDateString('en-GB', {day:'numeric', month:'short'})}</text>
    <text class="hl-cv" x="${x(last[0]) - 6}" y="${Math.max(14, Math.min(y(last[1]), ...ws.slice(-5).map(w => y(w.kg))) - 10)}" text-anchor="end">${hlKg(last[1])} average</text></svg>
    <p class="hl-legend"><span class="hl-lg-dot"></span>daily weigh-in <span class="hl-lg-line"></span>7-day average (the number to watch: daily weight jumps with water and food)</p>`;
}
function hlBodyHTML(){
  const ws = hlWeightsSorted(), s = HL.d.set, lastW = ws.at(-1), avg = lastW ? hlAvg7(lastW.date) : null, start = s.startKg ?? ws[0]?.kg, rate = hlRate();
  const bmi = s.heightCm && avg ? avg / (s.heightCm / 100) ** 2 : null, today = todayISO(), tw = hlWeightOn(today);
  const meas = [...HL.d.weights].sort((a, b) => a.date.localeCompare(b.date)).filter(w => HL_MEAS.some(([k]) => w[k])).slice(-6).reverse();
  return `<div class="hl-cols hl-body">
    <div>
      <section class="hl-card"><div class="hl-card-h"><h3>Weight</h3><span class="sp"></span>
          <form class="hl-wt-in" id="hlWt"><input name="kg" inputmode="decimal" placeholder="${tw?.kg != null ? 'Today ' + hlKg(tw.kg) : 'Morning weight (kg)'}" title="W"><input name="date" type="date" value="${today}"><button class="btn primary">Log</button></form></div>
        <div class="hl-tiles small">
          <div class="hl-tile"><small>7-day average</small><b>${avg != null ? hlKg(avg) : '–'}</b></div>
          <div class="hl-tile"><small>Since start</small><b>${avg != null && start != null ? `${avg - start > 0 ? '+' : ''}${hlR(avg - start)} kg` : '–'}</b>${s.startDate ? `<span>from ${hlKg(start)} on ${parseISO(s.startDate).toLocaleDateString('en-GB', {day:'numeric', month:'short'})}</span>` : ''}</div>
          <div class="hl-tile"><small>Per week</small><b>${rate != null ? `${rate > 0 ? '+' : ''}${hlR(rate)} kg` : '–'}</b><span>${rate == null ? 'needs 2 weeks of weigh-ins' : 'over the last 2 weeks'}</span></div>
          ${bmi ? `<div class="hl-tile"><small>BMI</small><b>${hlR(bmi)}</b><span>a rough guide only</span></div>` : ''}</div>
        ${rate != null && rate < -1 ? '<p class="hl-soft">You\u2019re losing more than 1 kg a week. A little more food helps keep your strength and muscle while you lose fat.</p>' : ''}
        ${hlWeightChart()}
      </section>
      <section class="hl-card"><div class="hl-card-h"><h3>Measurements</h3><span class="sp"></span><button class="btn" data-hl="meas">Add</button></div>
        ${meas.length ? `<table class="hl-table"><thead><tr><th>Date</th>${HL_MEAS.map(([, l]) => `<th>${l}</th>`).join('')}<th>Photo</th></tr></thead><tbody>${meas.map(w => `<tr><td>${parseISO(w.date).toLocaleDateString('en-GB', {day:'numeric', month:'short'})}</td>${HL_MEAS.map(([k]) => `<td>${w[k] ? w[k] + ' cm' : '–'}</td>`).join('')}<td>${w.photo ? `<button class="hl-lnk" data-hl="photo" data-date="${w.date}">Open</button>` : '–'}</td></tr>`).join('')}</tbody></table>`
          : '<p class="hl-sub">Waist once every week or two shows fat loss even when the scale is slow. A photo stays on this PC: only its file path is saved.</p>'}
      </section>
    </div>
    <div>
      <section class="hl-card"><div class="hl-card-h"><h3>Supplements</h3><span class="sp"></span><button class="btn" data-hl="supadd">Add</button></div>
        ${HL.d.sups.length ? `<ul class="hl-sups">${HL.d.sups.map(x => { const days = Object.entries(HL.d.supDone).filter(([d, l]) => l.includes(x.id) && d >= iso(addDays(new Date(), -6))).length;
          return `<li class="${x.active ? '' : 'off'}"><span><b>${esc(x.name)}</b><small>${[x.dose, x.start ? (x.start > today ? 'starts ' : 'since ') + parseISO(x.start).toLocaleDateString('en-GB', {day:'numeric', month:'short'}) : '', x.active ? `${days}/7 days this week` : 'paused'].filter(Boolean).map(esc).join(' · ')}</small></span><button class="hl-lnk" data-hl="supedit" data-id="${x.id}">Edit</button></li>`; }).join('')}</ul>`
          : '<p class="hl-sub">Add what you take every day. They show up as checkboxes on Today.</p>'}
      </section>
      <section class="hl-card"><h3>Recent weigh-ins</h3>${ws.length ? `<ul class="hl-hist">${ws.slice(-8).reverse().map(w => `<li><span><b>${hlKg(w.kg)}</b><small>${parseISO(w.date).toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short'})}</small></span><button class="sd-ic" data-hl="wtdel" data-date="${w.date}" aria-label="Delete">×</button></li>`).join('')}</ul>` : '<p class="hl-sub">No weigh-ins yet.</p>'}</section>
    </div>
  </div>`;
}
function hlMeasSheet(){
  const today = todayISO(), w = hlWeightOn(today) || {};
  openSheet(`<h2>Measurements</h2><div class="nums n3"><label>Date<input name="date" type="date" value="${today}"></label>${HL_MEAS.map(([k, l]) => `<label>${l} (cm)<input name="${k}" inputmode="decimal" value="${w[k] ?? ''}"></label>`).join('')}</div>
    <label class="hl-note">Photo (optional, stays on this PC)<input name="photo" value="${esc(w.photo || '')}" placeholder="Path of a photo on this PC"></label>
    <p class="field-note">Measure in the morning, same spot each time (waist at the belly button).</p>${sheetActions(false)}`, f => {
    const date = f.date.value || today, x = hlWeightOn(date) || (HL.d.weights.push({date, kg:null}), hlWeightOn(date));
    HL_MEAS.forEach(([k]) => { const v = hlNum(f[k].value); if (v) x[k] = v; }); if (f.photo.value.trim()) x.photo = f.photo.value.trim();
    saveHealth(); MODS.health.render();
  });
}
function hlSupSheet(x){
  x ||= {name:'', dose:'', start:'', active:true};
  openSheet(`<h2>${x.id ? 'Edit' : 'Add'} supplement</h2><div class="nums n2"><label>Name<input name="name" value="${esc(x.name)}" placeholder="e.g. Creatine"></label><label>Dose<input name="dose" value="${esc(x.dose)}" placeholder="e.g. 5 g a day"></label>
    <label>Start date (optional)<input name="start" type="date" value="${x.start || ''}"></label></div><label class="hl-cbx"><input type="checkbox" name="active"${x.active ? ' checked' : ''}> Taking it now</label>${sheetActions(!!x.id)}`, f => {
    if (!f.name.value.trim()) { f.name.focus(); return false; }
    const d = {name:f.name.value.trim(), dose:f.dose.value.trim(), start:f.start.value || (x.id ? '' : todayISO()), active:f.active.checked};
    if (x.id) Object.assign(x, d); else HL.d.sups.push({id:uid('sp'), ...d});
    saveHealth(); MODS.health.render();
  });
  $('mdForm').onclick = e => { if (e.target.closest('[data-sheet=delete]')) { HL.d.sups = HL.d.sups.filter(s => s !== x); saveHealth(); closeSheet(); MODS.health.render(); } };
}
function hlBodyClick(a, b){
  switch (a) {
    case 'meas': hlMeasSheet(); return true;
    case 'supadd': hlSupSheet(); return true;
    case 'supedit': hlSupSheet(HL.d.sups.find(s => s.id === b.dataset.id)); return true;
    case 'photo': { const w = hlWeightOn(b.dataset.date); if (w?.photo && DESK) desk.openPath?.(w.photo); return true; }
    case 'wtdel': { const w = hlWeightOn(b.dataset.date); HL.d.weights = HL.d.weights.filter(x => x !== w); saveHealth(); MODS.health.render(); toast('Weigh-in deleted', [['Undo', () => { HL.d.weights.push(w); saveHealth(); MODS.health.render(); }]]); return true; }
  }
  return false;
}
function hlBodySubmit(f){
  if (f.id !== 'hlWt') return false;
  const kg = hlNum(f.kg.value); if (!kg) { f.kg.focus(); return true; }
  hlAddWeight({date:f.date.value || todayISO(), kg}); return true;
}
