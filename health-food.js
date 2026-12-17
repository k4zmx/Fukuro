/* =================== Health › Food: daily need vs eaten, fixed meals, extras, foods with prices, monthly costs ===================
   mealPlan {b:[{f, g}], l, s, d} = the meals eaten every day. With CFG.hlAutoMeals a day starts with them; anything added on top
   carries x:true. Foods are counted per 100 g or per piece; typing a new one looks it up in HL_DB, then asks Haiku. */
const hlFmt = n => Math.round(n).toLocaleString('en-US').replace(/,/g, ' ');
const hlKey = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
function hlFoodEnsure(date){
  if (HL.d.food[date] || CFG.hlAutoMeals === false || date > todayISO()) return;
  const mp = HL.d.mealPlan; if (!mp || !HL_MEALS.some(([k]) => (mp[k] || []).length)) return;
  HL.d.food[date] = Object.fromEntries(HL_MEALS.map(([k]) => [k, (mp[k] || []).map(it => ({f:it.f, g:it.g}))]));
  saveHealth();
}
function hlPlanTotals(){
  const mp = HL.d.mealPlan || {}, t = {kcal:0, prot:0, cost:0};
  for (const [k] of HL_MEALS) for (const it of mp[k] || []) { const v = hlItem(it); t.kcal += v.kcal; t.prot += v.prot; t.cost += v.cost; }
  return t;
}
function hlLeft(v, need, unit){
  const d = Math.round(need - v);
  return Math.abs(d) <= need * 0.03 ? `<span class="hl-ok">on target</span>` : d > 0 ? `<span class="hl-under">${hlFmt(d)} ${unit} left</span>` : `<span class="hl-over">${hlFmt(-d)} ${unit} over</span>`;
}

/* ---------- finding foods by name ---------- */
const hlFoodByName = name => HL.d.foods.find(f => hlKey(f.name) === hlKey(name));
function hlDBMatch(name){
  const k = hlKey(name); if (!k) return null;
  const words = k.split(' ');
  return HL_DB.find(r => hlKey(r[0]) === k) || HL_DB.find(r => hlKey(r[5]).split(' ').includes(k))
    || HL_DB.find(r => words.every(w => hlKey(r[0] + ' ' + r[5]).includes(w))) || null;
}
// existing food, else the built-in list, else a Haiku estimate, else an empty food to fill in
async function hlResolveFood(name){
  name = name.trim(); if (!name) return null;
  const have = hlFoodByName(name); if (have) return have;
  const db = hlDBMatch(name);
  if (db) { const same = hlFoodByName(db[0]); if (same) return same; const f = hlFromDB(db); HL.d.foods.push(f); return f; }
  if (typeof aiReady === 'function' && aiReady()) {
    toast(`Looking up ${esc(name)}…`);
    const r = await aiAsk('You give standard nutrition values. Reply with JSON only: {"name":"short English name","per":"g" or "pc","kcal":number,"protein":number,"usual":number}. per "g" means the numbers are for 100 g and usual is a usual portion in grams; per "pc" means per one piece (an egg, a fruit, a pot, a sandwich) and usual is a usual number of pieces. Foods may have Algerian or French names.', name, 'haiku', 30000).catch(() => null);
    const j = r?.ok ? aiJSON(r.text) : null;
    if (j && isFinite(j.kcal)) {
      const f = {id:uid('f'), name:name[0].toUpperCase() + name.slice(1), per:j.per === 'pc' ? 'pc' : 'g', kcal:Math.round(+j.kcal), prot:hlProtLow(+j.protein || 0), g:+j.usual || (j.per === 'pc' ? 1 : 100), note:'Estimated by AI · check the label'};
      HL.d.foods.push(f); return f;
    }
  }
  const f = {id:uid('f'), name:name[0].toUpperCase() + name.slice(1), per:'g', kcal:0, prot:0, g:100, note:'Unknown: set its values in Foods'};
  HL.d.foods.push(f); toast(`${esc(f.name)} added with 0 kcal · set its values in Foods`, [['Foods', () => hlFoodsSheet()]]);
  return f;
}
const hlNamesList = () => [...new Set([...HL.d.foods.map(f => f.name), ...HL_DB.map(r => r[0])])].sort((a, b) => a.localeCompare(b));

function hlFoodHTML(){
  const date = HL.day || todayISO(), s = HL.d.set, t = hlDayTotals(date), day = HL.d.food[date] || {};
  const fixed = HL_MEALS.reduce((a, [k]) => a + (day[k] || []).filter(it => !it.x).reduce((b, it) => b + hlItem(it).kcal, 0), 0), added = t.kcal - fixed;
  const pt = hlPlanTotals(), hasPlan = HL_MEALS.some(([k]) => (HL.d.mealPlan?.[k] || []).length);
  const last7 = Array.from({length:7}, (_, i) => iso(addDays(parseISO(todayISO()), i - 6))), logged = last7.filter(d => hlDayTotals(d).n);
  const isToday = date === todayISO();
  return `<div class="hl-food"><datalist id="hlFoodNames">${hlNamesList().map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    <section class="hl-card hl-need">
      <div class="hl-day-nav"><button class="sd-ic" data-hl="fday" data-d="-1" aria-label="Previous day">${STI.prev}</button><b>${isToday ? 'Today' : parseISO(date).toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'short'})}</b><button class="sd-ic" data-hl="fday" data-d="1" ${isToday ? 'disabled' : ''} aria-label="Next day">${STI.next}</button>${isToday ? '' : '<button class="hl-lnk" data-hl="fday" data-d="0">Today</button>'}</div>
      <div class="hl-need-g">
        <div class="hl-need-n"><small>Calories</small><b>${hlFmt(t.kcal)}<span> / ${hlFmt(s.kcal)} kcal</span></b>${hlLeft(t.kcal, s.kcal, 'kcal')}<span class="hl-track kcal"><i style="width:${Math.min(100, t.kcal / s.kcal * 100)}%"></i></span>
          <small class="hl-split">${hlFmt(fixed)} from fixed meals · ${hlFmt(added)} added</small></div>
        <div class="hl-need-n"><small>Protein</small><b>${hlFmt(t.prot)}<span> / ${s.protein} g</span></b>${t.prot >= s.protein * 0.8 && t.prot <= s.protein * 1.15 ? '<span class="hl-ok">good day</span>' : hlLeft(t.prot, s.protein, 'g')}<span class="hl-track prot"><i style="width:${Math.min(100, t.prot / s.protein * 100)}%"></i></span>
          <small class="hl-split">Counted 1 g under the usual protein values · 80% of the target is a good day</small></div>
      </div>
    </section>
    <div class="hl-cols">
      <div class="hl-meals">${HL_MEALS.map(([k, l]) => { const items = day[k] || [], kc = items.reduce((a, it) => a + hlItem(it).kcal, 0), pr = items.reduce((a, it) => a + hlItem(it).prot, 0);
        return `<section class="hl-card hl-meal" data-meal="${k}"><div class="hl-card-h"><h3>${l}</h3><span class="hl-meal-t">${items.length ? `${hlFmt(kc)} kcal · ${hlFmt(pr)} g protein` : ''}</span><span class="sp"></span>
            ${HL.d.meals.length ? `<select class="hl-usemeal" data-meal="${k}"><option value="">Saved meal…</option>${HL.d.meals.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select>` : ''}
            ${items.length ? `<button class="hl-lnk" data-hl="mealsave" data-meal="${k}">Save as meal</button>` : ''}</div>
          ${items.length ? `<ul class="hl-items">${items.map((it, i) => { const f = hlFood(it.f), v = hlItem(it);
            return `<li data-i="${i}"><span class="hl-fn"><input class="hl-fname" list="hlFoodNames" value="${esc(f?.name || '')}" aria-label="Food" autocomplete="off">${it.x ? '<em>added</em>' : ''}</span><input class="hl-g" value="${hlR(it.g)}" inputmode="decimal" aria-label="Amount"><span class="hl-gu">${hlUnit(f)}</span><span class="hl-iv">${hlFmt(v.kcal)} kcal</span><span class="hl-iv">${hlR(v.prot)} g</span><button class="sd-ic" data-hl="idel" aria-label="Remove">×</button></li>`; }).join('')}</ul>` : ''}
          <form class="hl-add" data-meal="${k}"><input name="fn" list="hlFoodNames" placeholder="Type a food: eggs, msemen, chicken…" autocomplete="off"><input name="g" inputmode="decimal" placeholder="amount"><span class="hl-gu" data-unit>g</span><button class="btn">Add</button></form>
          <p class="hl-fnote" hidden></p>
        </section>`; }).join('')}</div>
      <div class="hl-side">
        <section class="hl-card"><div class="hl-card-h"><h3>Fixed meals</h3><span class="sp"></span><button class="btn" data-hl="planedit">Edit</button></div>
          ${hasPlan ? `<p class="hl-sub">Every day starts with these. Change what was different, add what you ate on top.</p>
            <ul class="hl-mini">${HL_MEALS.map(([k, l]) => { const it = HL.d.mealPlan[k] || []; return `<li><span>${l}</span><small>${it.map(x => { const f = hlFood(x.f); return `${esc(f?.name || '?')} ${hlR(x.g)}${f?.per === 'pc' ? '' : ' g'}`; }).join(', ') || '–'}</small><b>${it.length ? hlFmt(it.reduce((a, x) => a + hlItem(x).kcal, 0)) + ' kcal' : ''}</b></li>`; }).join('')}</ul>
            <p class="hl-fixed-t"><b>${hlFmt(pt.kcal)} kcal · ${hlFmt(pt.prot)} g protein</b> a day · ${hlLeft(pt.kcal, s.kcal, 'kcal')} for your need</p>
            ${(HL.d.food[date] && HL_MEALS.some(([k]) => (day[k] || []).length)) ? `<button class="hl-lnk" data-hl="planapply">Reset ${isToday ? 'today' : 'this day'} to the fixed meals</button>` : `<button class="btn" data-hl="planapply">Use the fixed meals for ${isToday ? 'today' : 'this day'}</button>`}`
          : '<p class="hl-sub">Set the meals you eat every day. Each day then starts with them already counted, and you only log what changes.</p>'}
        </section>
        <section class="hl-card"><h3>Last 7 days</h3>
          <div class="hl-7" style="--goal:${1 / 1.3}">${last7.map(d => { const x = hlDayTotals(d), pct = x.n ? Math.min(130, x.kcal / s.kcal * 100) : 0;
            return `<span title="${d} · ${x.n ? hlFmt(x.kcal) + ' kcal · ' + hlFmt(x.prot) + ' g protein' : 'nothing logged'}"><i style="height:${pct / 1.3}%"${x.kcal > s.kcal * 1.03 ? ' class="over"' : ''}></i><small>${DAY_NAMES[parseISO(d).getDay()].slice(0, 2)}</small></span>`; }).join('')}<b class="hl-7t"></b></div>
          <p class="hl-sub">${logged.length ? `Average ${hlFmt(logged.reduce((a, d) => a + hlDayTotals(d).kcal, 0) / logged.length)} kcal and ${hlFmt(logged.reduce((a, d) => a + hlDayTotals(d).prot, 0) / logged.length)} g protein over ${logged.length} logged day${logged.length === 1 ? '' : 's'}. The line is your need.` : 'Nothing logged this week yet.'}</p>
        </section>
        <section class="hl-card"><div class="hl-card-h"><h3>Foods</h3><span class="sp"></span><button class="btn" data-hl="foods">Edit foods and prices</button></div><p class="hl-sub">${HL.d.foods.length} foods. Values are rough standards (protein 1 g lower); correct them from your labels. Give each food its price once; foods without a price count as free from home.</p></section>
        ${hlCostsHTML()}
      </div>
    </div>
  </div>`;
}

/* ---------- monthly costs: food from the fixed meals at your prices + other fixed costs ---------- */
function hlCostRows(){
  const now = new Date(), days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), per = {};
  for (const [k] of HL_MEALS) for (const it of HL.d.mealPlan?.[k] || []) per[it.f] = (per[it.f] || 0) + it.g;
  const rows = Object.entries(per).map(([id, a]) => { const f = hlFood(id); return f && {f, amt:a * days, cost:hlItem({f:id, g:a * days}).cost}; }).filter(Boolean).sort((a, b) => b.cost - a.cost);
  return {days, rows, total:rows.reduce((a, r) => a + r.cost, 0) + HL.d.costs.reduce((a, c) => a + (c.amt || 0), 0)};
}
function hlCostsHTML(){
  const ym = todayISO().slice(0, 7), month = new Date().toLocaleDateString('en-GB', {month:'long'}), {days, rows, total} = hlCostRows();
  const logged = Object.entries(HL.d.food).filter(([d]) => d.startsWith(ym)).reduce((a, [, d]) => a + HL_MEALS.reduce((b, [k]) => b + (d[k] || []).reduce((c, it) => c + hlItem(it).cost, 0), 0), 0);
  const eid = HL.d.costsMoney[ym], entry = typeof BG !== 'undefined' && eid ? BG.data.entries.find(e => e.id === eid) : null;
  const amtTxt = r => r.f.per === 'pc' ? `${hlFmt(r.amt)} pcs` : r.amt >= 1000 ? `${hlR(r.amt / 1000)} kg` : `${hlFmt(r.amt)} g`;
  return `<section class="hl-card"><div class="hl-card-h"><h3>Monthly costs</h3><span class="sp"></span><button class="btn" data-hl="costs">Other costs</button></div>
    ${rows.length || HL.d.costs.length ? `<table class="hl-table hl-costs"><tbody>
      ${rows.map(r => `<tr><td>${esc(r.f.name)}</td><td>${amtTxt(r)}</td><td>${r.f.price ? money(r.cost) : '<span class="hl-free">from home</span>'}</td></tr>`).join('')}
      ${HL.d.costs.map(c => `<tr><td>${esc(c.name)}</td><td></td><td>${money(c.amt || 0)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="2">Total for ${month}</td><td>${money(total)}</td></tr></tfoot></table>
      <p class="hl-sub">Food is your fixed meals × ${days} days at your prices${logged ? ` · what you logged this month so far comes to ${money(logged)}` : ''}.${rows.some(r => !r.f.price) ? ' Set prices in Foods for anything you pay for.' : ''}</p>
      ${pageOff('budget') ? '' : entry ? `<p class="hl-sub">Counted in Money for ${month}: ${money(entry.amt)}${Math.round(entry.amt) !== Math.round(total) ? ` · <button class="hl-lnk" data-hl="costsupd">Update to ${money(total)}</button>` : ''}</p>`
        : total ? `<button class="btn primary" data-hl="costsadd">Add ${money(total)} to ${month}'s spending</button>` : ''}`
      : '<p class="hl-sub">Set your fixed meals and food prices: the month adds itself up. Add the gym subscription under Other costs.</p>'}
  </section>`;
}
function hlCostsSheet(){
  const row = (c = {}) => `<div class="hl-cr"><input type="text" name="cn" value="${esc(c.name || '')}" placeholder="e.g. Gym subscription"><input type="text" name="ca" inputmode="decimal" value="${c.amt ?? ''}" placeholder="0"><span class="hl-gu">${esc(CFG.currency || '')} a month</span><button type="button" class="sd-ic" data-cr="del" aria-label="Remove">×</button><input type="hidden" name="cid" value="${c.id || ''}"></div>`;
  openSheet(`<h2>Other monthly costs</h2><p class="field-note">Things that aren't food: the gym, supplements you buy… Food prices are set per food in Foods.</p>
    <div class="hl-crs hl-wide-m">${(HL.d.costs.length ? HL.d.costs : [{}]).map(row).join('')}</div>
    <button type="button" class="btn" data-cr="add">+ Cost</button>${sheetActions(false)}`, () => {
    HL.d.costs = [...$('mdForm').querySelectorAll('.hl-cr')].map(r => ({id:r.querySelector('[name=cid]').value || uid('k'), name:r.querySelector('[name=cn]').value.trim(), amt:hlNum(r.querySelector('[name=ca]').value) || 0})).filter(c => c.name);
    saveHealth(); MODS.health.render();
  });
  $('mdForm').onclick = e => { const b = e.target.closest('[data-cr]'); if (!b) return; if (b.dataset.cr === 'add') $('mdForm').querySelector('.hl-crs').insertAdjacentHTML('beforeend', row()); else b.closest('.hl-cr').remove(); };
}

/* ---------- foods with prices, fixed meals ---------- */
function hlFoodsSheet(){
  const cur = esc(CFG.currency || '');
  const row = f => { const pc = f.per === 'pc'; return `<div class="hl-fr"><input type="text" name="fn" value="${esc(f.name || '')}" placeholder="Food">
    <select name="fper"><option value="g"${pc ? '' : ' selected'}>per 100 g</option><option value="pc"${pc ? ' selected' : ''}>per piece</option></select>
    <input type="text" name="fk" inputmode="decimal" value="${f.kcal ?? ''}" placeholder="kcal"><input type="text" name="fp" inputmode="decimal" value="${f.prot ?? ''}" placeholder="g">
    <input type="text" name="fg" inputmode="decimal" value="${f.g ?? ''}" placeholder="usual">
    <span class="hl-price"><input type="text" name="fpr" inputmode="decimal" value="${f.price ?? ''}" placeholder="free"><span>${cur} for</span><input type="text" name="fpq" inputmode="decimal" value="${f.pq ? (pc ? f.pq : hlR(f.pq / 1000, 3)) : ''}" placeholder="${pc ? '30' : '1'}"><span data-u>${pc ? 'pcs' : 'kg'}</span></span>
    <button type="button" class="sd-ic" data-fr="del" aria-label="Remove">×</button><input type="hidden" name="fid" value="${f.id || ''}"><input type="hidden" name="fo" value="${esc(f.note || '')}"></div>`; };
  openSheet(`<h2>Foods and prices</h2>
    <div class="hl-frs hl-wide-m"><div class="hl-fr head"><span>Food</span><span>Counted</span><span>kcal</span><span>Protein</span><span>Usual</span><span>Price (empty = from home)</span><span></span></div>${[...HL.d.foods].sort((a, b) => a.name.localeCompare(b.name)).map(row).join('')}</div>
    <button type="button" class="btn" data-fr="add">+ Food</button>
    <p class="field-note">Rough standard values, with protein 1 g under the usual figure. Cooked weight for chicken, rice and pasta, dry weight for oats. Price example: chicken 700 ${cur} for 1 kg, eggs 680 ${cur} for 30 pcs.</p>${sheetActions(false)}`, () => {
    const used = new Set([...Object.values(HL.d.food).flatMap(d => HL_MEALS.flatMap(([k]) => (d[k] || []).map(i => i.f))), ...HL_MEALS.flatMap(([k]) => (HL.d.mealPlan?.[k] || []).map(i => i.f)), ...HL.d.meals.flatMap(m => m.items.map(i => i.f))]);
    const rows = [...$('mdForm').querySelectorAll('.hl-fr:not(.head)')].map(r => { const q = n => r.querySelector(`[name=${n}]`).value, pc = q('fper') === 'pc', pr = hlNum(q('fpr')), pq = hlNum(q('fpq'));
      return {id:q('fid') || uid('f'), name:q('fn').trim(), per:pc ? 'pc' : 'g', kcal:hlNum(q('fk')) || 0, prot:hlNum(q('fp')) || 0, g:hlNum(q('fg')) || (pc ? 1 : 100),
        price:pr, pq:pr ? (pq ? (pc ? pq : pq * 1000) : (pc ? 1 : 1000)) : null, note:q('fo')}; }).filter(f => f.name);
    // foods already logged stay, so old days keep their numbers
    HL.d.foods = [...rows, ...HL.d.foods.filter(f => used.has(f.id) && !rows.some(r => r.id === f.id))];
    saveHealth(); MODS.health.render();
  });
  $('mdForm').onclick = e => { const b = e.target.closest('[data-fr]'); if (!b) return; if (b.dataset.fr === 'add') { $('mdForm').querySelector('.hl-frs').insertAdjacentHTML('beforeend', row({})); $('mdForm').querySelector('.hl-fr:last-child [name=fn]').focus(); } else b.closest('.hl-fr').remove(); };
  $('mdForm').onchange = e => { if (e.target.name === 'fper') { const pc = e.target.value === 'pc', r = e.target.closest('.hl-fr'); r.querySelector('[data-u]').textContent = pc ? 'pcs' : 'kg'; r.querySelector('[name=fpq]').placeholder = pc ? '30' : '1'; } };
}
function hlPlanSheet(){
  const mp = HL.d.mealPlan || {}, row = it => { const f = hlFood(it.f); return `<div class="hl-pr"><input type="text" name="pf" list="hlFoodNames2" value="${esc(f?.name || '')}" placeholder="Food" autocomplete="off"><input type="text" name="pg" inputmode="decimal" value="${it.g ?? ''}" placeholder="amount"><span class="hl-gu">${hlUnit(f)}</span><button type="button" class="sd-ic" data-pr="del" aria-label="Remove">×</button></div>`; };
  openSheet(`<h2>Fixed meals</h2><datalist id="hlFoodNames2">${hlNamesList().map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    <div class="hl-wide-m">${HL_MEALS.map(([k, l]) => `<div class="hl-pm" data-meal="${k}"><div class="hl-pm-h"><b>${l}</b><button type="button" class="hl-lnk" data-pr="add">+ Food</button></div>${(mp[k] || []).map(row).join('')}</div>`).join('')}</div>
    <p class="field-note" id="hlPlanSum"></p>${sheetActions(false)}`, () => {
    const rows = HL_MEALS.map(([k]) => [k, [...$('mdForm').querySelectorAll(`.hl-pm[data-meal="${k}"] .hl-pr`)].map(r => [r.querySelector('[name=pf]').value.trim(), hlNum(r.querySelector('[name=pg]').value)]).filter(([n]) => n)]);
    (async () => {
      const out = {};
      for (const [k, list] of rows) { out[k] = []; for (const [name, g] of list) { const f = await hlResolveFood(name); if (f) out[k].push({f:f.id, g:g || f.g}); } }
      HL.d.mealPlan = out; saveHealth(); MODS.health.render();
    })();
  });
  const sum = () => { const t = {kcal:0, prot:0}; $('mdForm').querySelectorAll('.hl-pr').forEach(r => { const name = r.querySelector('[name=pf]').value, m = hlDBMatch(name), f = hlFoodByName(name) || (m && hlFromDB(m));
      r.querySelector('.hl-gu').textContent = hlUnit(f); if (!f) return; const g = hlNum(r.querySelector('[name=pg]').value) || 0, d = hlPer(f); t.kcal += f.kcal * g / d; t.prot += f.prot * g / d; });
    $('hlPlanSum').textContent = `${hlFmt(t.kcal)} kcal and ${hlFmt(t.prot)} g protein a day · your need is ${hlFmt(HL.d.set.kcal)} kcal and ${HL.d.set.protein} g`; };
  $('mdForm').oninput = $('mdForm').onchange = sum; sum();
  $('mdForm').onclick = e => { const b = e.target.closest('[data-pr]'); if (!b) return; if (b.dataset.pr === 'add') { b.closest('.hl-pm').insertAdjacentHTML('beforeend', row({})); b.closest('.hl-pm').querySelector('.hl-pr:last-child [name=pf]').focus(); } else b.closest('.hl-pr').remove(); sum(); };
}

/* ---------- events ---------- */
function hlFoodClick(a, b){
  const date = HL.day || todayISO(), day = HL.d.food[date], k = b.closest('[data-meal]')?.dataset.meal;
  switch (a) {
    case 'fday': { const d = +b.dataset.d; HL.day = d === 0 ? null : iso(addDays(parseISO(date), d)); if (HL.day && HL.day >= todayISO()) HL.day = null; MODS.health.render(); return true; }
    case 'idel': { const i = +b.closest('[data-i]').dataset.i, it = day[k].splice(i, 1)[0]; saveHealth(); MODS.health.render(); toast(`Removed ${esc(hlFood(it.f)?.name || '')}`, [['Undo', () => { day[k].splice(i, 0, it); saveHealth(); MODS.health.render(); }]]); return true; }
    case 'mealsave': { const name = prompt('Name this meal', HL_MEALS.find(m => m[0] === k)[1]); if (!name?.trim()) return true; HL.d.meals.push({id:uid('ml'), name:name.trim(), items:day[k].map(it => ({f:it.f, g:it.g}))}); saveHealth(); MODS.health.render(); toast('Meal saved'); return true; }
    case 'planedit': hlPlanSheet(); return true;
    case 'planapply': { const prev = HL.d.food[date]; delete HL.d.food[date]; const auto = CFG.hlAutoMeals; CFG.hlAutoMeals = true; hlFoodEnsure(date); CFG.hlAutoMeals = auto; saveHealth(); MODS.health.render();
      if (prev) toast('Day reset to the fixed meals', [['Undo', () => { HL.d.food[date] = prev; saveHealth(); MODS.health.render(); }]]); return true; }
    case 'foods': hlFoodsSheet(); return true;
    case 'costs': hlCostsSheet(); return true;
    case 'costsadd': case 'costsupd': {
      const ym = todayISO().slice(0, 7), total = Math.round(hlCostRows().total), old = BG.data.entries.find(e => e.id === HL.d.costsMoney[ym]);
      if (old) { old.amt = total; saveBudget(); refreshMoney(); toast(`Updated in Money · ${money(total)}`); }
      else { const e = MODS.budget.add({kind:'out', amt:total, note:'Monthly food & gym', cat:'food'}, todayISO()); HL.d.costsMoney[ym] = e.id; }
      saveHealth(); MODS.health.render(); return true;
    }
  }
  return false;
}
function hlFoodSubmit(f){
  if (!f.classList.contains('hl-add')) return false;
  const k = f.dataset.meal, name = f.fn.value.trim(), amt = hlNum(f.g.value); if (!name) { f.fn.focus(); return true; }
  f.querySelector('.btn').disabled = true;
  hlResolveFood(name).then(food => {
    if (!food) return;
    const date = HL.day || todayISO(), day = HL.d.food[date] ||= {};
    (day[k] ||= []).push({f:food.id, g:amt || food.g || (food.per === 'pc' ? 1 : 100), x:true}); saveHealth(); MODS.health.render();
    HLV.querySelector(`.hl-add[data-meal="${k}"] [name=fn]`)?.focus();
  });
  return true;
}
// what you type in "add" shows its usual amount, unit and note before you add it
HLV.addEventListener('input', e => {
  const t = e.target; if (!t.matches('.hl-add [name=fn]')) return;
  const form = t.closest('form'), m = hlKey(t.value).length > 2 ? hlDBMatch(t.value) : null, f = hlFoodByName(t.value) || (m && hlFromDB(m)), note = form.nextElementSibling;
  form.querySelector('[data-unit]').textContent = f ? hlUnit(f) : 'g';
  if (f && !form.g.dataset.typed) form.g.value = f.g || '';
  note.hidden = !f?.note; note.textContent = f?.note || '';
});
HLV.addEventListener('keydown', e => { if (e.target.matches('.hl-add [name=g]')) e.target.dataset.typed = '1'; });
HLV.addEventListener('change', async e => {
  const t = e.target, li = t.closest('.hl-items li');
  if (li && (t.matches('.hl-g') || t.matches('.hl-fname'))) {
    const k = t.closest('[data-meal]').dataset.meal, i = +li.dataset.i, it = HL.d.food[HL.day || todayISO()][k][i];
    if (t.matches('.hl-g')) { const g = hlNum(t.value); if (g) it.g = g; }
    else { const f = await hlResolveFood(t.value); if (f && f.id !== it.f) { const old = hlFood(it.f); it.f = f.id; if (old?.per !== f.per) it.g = f.g || it.g; } }
    saveHealth(); MODS.health.render();
  }
  if (t.matches('.hl-usemeal') && t.value) {
    const m = HL.d.meals.find(x => x.id === t.value), k = t.dataset.meal, day = HL.d.food[HL.day || todayISO()] ||= {};
    (day[k] ||= []).push(...m.items.map(it => ({...it, x:true}))); saveHealth(); MODS.health.render(); toast(`${esc(m.name)} added`);
  }
});
