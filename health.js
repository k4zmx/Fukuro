/* =================== Health: gym, food, body (view `health`) ===================
   Data shapes (all dates are local 'YYYY-MM-DD'):
   set      {kcal, protein, heightCm, startKg, startDate, bed, wake, rest}
   plan     [{id, wd (0 = Sunday), title, from, to, cardio, ex:[{id, name, sets, reps:'8-12', kg, unit:'kg'|'s'}]}]
   workouts [{id, date, dayId, title, start, dur, ex:[{name, unit, sets:[{kg, reps, done}]}], energy, note}]
   live     the workout in progress (same shape, survives a restart) or null
   cardio   [{id, date, type, min, note}]
   foods    [{id, name, per:'g'|'pc', kcal, prot (per 100 g or per piece), g (usual amount), price, pq (price is for pq grams or pieces), note}]
   meals    [{id, name, items:[{f, g}]}]          saved meals
   food     {date: {b:[{f, g (grams or pieces), x (added on top of the fixed meals)}], l:[], s:[], d:[]}}
   weights  [{date, kg, waist, chest, arm, hip, thigh, photo}]
   sups     [{id, name, dose, start, active}]   supDone {date: [ids]}
   costs    [{id, name, amt}] other monthly costs (gym…)   costsMoney {YYYY-MM: money entry id} */

// everything goes through this so a synced store can replace it later
const HealthRepo = {
  load(){ return store.get('health', null); },
  save(d){ store.set('health', d); },
};

// Built-in lookup for foods you type: [name, per ('g' = per 100 g, 'pc' = per piece), kcal, usual protein, usual amount, other names, note].
// Rough standard values; protein is stored 1 g under the usual value (the user's rule: count protein on the low side).
const HL_DB = [
  ['Egg', 'pc', 78, 6.3, 3, 'oeuf oeufs eggs bayd boiled egg'], ['Chicken breast (cooked)', 'g', 165, 31, 175, 'poulet djaj blanc de poulet chicken'],
  ['Chicken thigh (cooked)', 'g', 209, 26, 150, 'cuisse de poulet'], ['Turkey breast (cooked)', 'g', 135, 30, 150, 'dinde turkey'],
  ['Beef (cooked, lean)', 'g', 250, 26, 150, 'viande boeuf lham steak'], ['Minced beef (cooked)', 'g', 254, 26, 120, 'viande hachee kefta kafta'],
  ['Liver (cooked)', 'g', 175, 27, 120, 'foie kebda'], ['Tuna (canned)', 'g', 116, 26, 80, 'thon'], ['Sardines (canned)', 'g', 208, 25, 90, 'sardine sardines'],
  ['Fish (white, cooked)', 'g', 105, 23, 150, 'poisson merlan hout'], ['Rice (cooked)', 'g', 130, 2.7, 250, 'riz rouz'],
  ['Pasta (cooked)', 'g', 158, 5.8, 250, 'pates spaghetti macaroni penne noodles'], ['Couscous (cooked)', 'g', 112, 3.8, 250, 'kousksi seksou'],
  ['Bread', 'g', 270, 9, 60, 'pain khobz'], ['Baguette', 'pc', 680, 27, 1, 'baguette'], ['Kesra (galette)', 'g', 280, 8, 100, 'kesra galette matlou3'],
  ['Msemen', 'pc', 320, 7, 1, 'msemen m\'semen'], ['Lentils (cooked)', 'g', 116, 9, 200, 'lentilles adess'], ['Chickpeas (cooked)', 'g', 164, 8.9, 150, 'pois chiches homs'],
  ['White beans (cooked)', 'g', 140, 9.7, 200, 'haricots loubia'], ['Chorba', 'g', 60, 3.5, 300, 'chorba soupe soup'],
  ['Potato (boiled)', 'g', 87, 1.9, 200, 'pomme de terre batata potatoes'], ['Fries', 'g', 312, 3.4, 150, 'frites french fries'],
  ['Oats', 'g', 389, 16.9, 60, 'avoine flocons oatmeal'], ['Cornflakes', 'g', 357, 7.5, 40, 'cereales'],
  ['Peanuts', 'g', 567, 25.8, 30, 'cacahuetes kawkaw arachides', 'Calorie-dense: 30 g is one portion'],
  ['Peanut butter', 'g', 588, 25, 16, 'beurre de cacahuete', 'Calorie-dense: one tablespoon is about 16 g'],
  ['Almonds', 'g', 579, 21, 25, 'amandes louz'], ['Walnuts', 'g', 654, 15, 25, 'noix djouz'], ['Dates', 'pc', 20, 0.2, 5, 'dattes tmar date'],
  ['Banana', 'pc', 105, 1.3, 1, 'banane mouz'], ['Apple', 'pc', 95, 0.5, 1, 'pomme toffah'], ['Orange', 'pc', 62, 1.2, 1, 'orange tchina'],
  ['Mandarin', 'pc', 47, 0.7, 2, 'mandarine clementine'], ['Pear', 'pc', 100, 0.6, 1, 'poire'],
  ['Vegetables (mixed)', 'g', 45, 2, 150, 'legumes khodra'], ['Salad', 'g', 20, 1.2, 150, 'salade'], ['Tomato', 'g', 18, 0.9, 120, 'tomate tomatich'],
  ['Carrot', 'g', 41, 0.9, 100, 'carotte zroudiya'], ['Olive oil', 'g', 884, 0, 14, 'huile d\'olive zit zitoun', 'One tablespoon is about 14 g'],
  ['Vegetable oil', 'g', 884, 0, 14, 'huile'], ['Butter', 'g', 717, 0.9, 10, 'beurre zebda'], ['Milk', 'g', 64, 3.3, 250, 'lait halib'],
  ['Lben', 'g', 40, 3, 250, 'leben raib'], ['Yogurt (pot)', 'pc', 60, 3.5, 1, 'yaourt yoghurt danone soummam'], ['Greek yogurt', 'g', 97, 9, 150, 'yaourt grec'],
  ['Cheese', 'g', 380, 25, 30, 'fromage gouda edam'], ['Cheese triangle', 'pc', 45, 2.3, 1, 'vache qui rit portion'],
  ['Whey protein', 'g', 400, 80, 30, 'whey proteine'], ['Honey', 'g', 304, 0.3, 20, 'miel 3sel'], ['Sugar', 'g', 387, 0, 10, 'sucre'],
  ['Jam', 'g', 250, 0.4, 20, 'confiture'], ['Chocolate', 'g', 546, 4.9, 20, 'chocolat'], ['Pizza', 'g', 266, 11, 150, 'pizza'],
  ['Coffee with sugar', 'pc', 40, 0.3, 1, 'cafe coffee kahwa'], ['Tea with sugar', 'pc', 40, 0, 1, 'the atay tea'],
  ['Soda (can)', 'pc', 140, 0, 1, 'coca soda boisson gazeuse', 'Liquid calories: water is free'], ['Juice (glass)', 'pc', 110, 0.5, 1, 'jus juice', 'Liquid calories: water is free'],
  ['Mayonnaise', 'g', 680, 1, 10, 'mayo'], ['Ketchup', 'g', 112, 1.2, 10, 'ketchup'],
];
const hlProtLow = p => CFG.hlProtLow ? Math.max(0, Math.round((p - 1) * 10) / 10) : p;
const hlFromDB = r => ({id:uid('f'), name:r[0], per:r[1], kcal:r[2], prot:hlProtLow(r[3]), g:r[4], note:r[6] || ''});
const HL_STARTER = ['Egg', 'Chicken breast (cooked)', 'Rice (cooked)', 'Pasta (cooked)', 'Oats', 'Peanuts', 'Banana', 'Apple', 'Vegetables (mixed)', 'Salad', 'Olive oil', 'Milk', 'Bread', 'Tuna (canned)', 'Lentils (cooked)', 'Potato (boiled)'];
const HL_MEALS = [['b', 'Breakfast'], ['l', 'Lunch'], ['s', 'Snack'], ['d', 'Dinner']];
const HL_CARDIO = [['walk', 'Incline walk'], ['bike', 'Bike'], ['elliptical', 'Elliptical'], ['run', 'Run / jog'], ['other', 'Other']];
const HL_TABS = [['today', 'Today'], ['train', 'Train'], ['food', 'Food'], ['body', 'Body'], ['week', 'Week']];

function hlFresh(){
  return {v:1, set:{kcal:2000, protein:120, heightCm:null, startKg:null, startDate:null, bed:'00:00', wake:'08:00', rest:90},
    plan:[], workouts:[], live:null, cardio:[], foods:HL_DB.filter(r => HL_STARTER.includes(r[0])).map(hlFromDB),
    meals:[], mealPlan:{}, food:{}, weights:[], sups:[], supDone:{}, costs:[], costsMoney:{}};
}
function hlMigrate(d){
  const f = hlFresh(); for (const k in f) if (d[k] == null) d[k] = f[k];
  for (const x of d.foods) x.per ||= 'g';
  // other costs used to be qty × price; foods carry their own price now
  for (const c of d.costs) if (c.amt == null) c.amt = (c.qty || 0) * (c.price || 0);
  return d;
}
const HL = {d: hlMigrate(HealthRepo.load() || hlFresh()),
  tab: store.get('hlTab', 'today'), day: null, rest: null, prog: null, weekOff: 0};
const saveHealth = () => HealthRepo.save(HL.d);
const HLV = $('v-health');

/* ---------- small helpers ---------- */
const hlNum = v => { const n = parseFloat(String(v ?? '').replace(',', '.').replace(/\s/g, '')); return isFinite(n) ? n : null; };
const hlR = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const hlKg = n => n == null ? '–' : `${hlR(n)} kg`;
const hlDayName = wd => DAY_NAMES[wd];
const hlWeekOrder = () => DAYS.map((_, i) => (CFG.weekStart + i) % 7);
const hlMin = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const hlPlanFor = date => HL.d.plan.find(p => p.wd === parseISO(date).getDay());
const hlFood = id => HL.d.foods.find(f => f.id === id);
const hlPer = f => f?.per === 'pc' ? 1 : 100;
const hlItem = it => { const f = hlFood(it.f); return f ? {kcal:f.kcal * it.g / hlPer(f), prot:f.prot * it.g / hlPer(f), cost:f.price && f.pq ? f.price * it.g / f.pq : 0} : {kcal:0, prot:0, cost:0}; };
const hlUnit = f => f?.per === 'pc' ? 'pcs' : 'g';
function hlDayTotals(date){
  const day = HL.d.food[date] || {}, t = {kcal:0, prot:0, n:0};
  for (const [k] of HL_MEALS) for (const it of day[k] || []) { const v = hlItem(it); t.kcal += v.kcal; t.prot += v.prot; t.n++; }
  return t;
}
const hlWorkoutsOn = date => HL.d.workouts.filter(w => w.date === date);
const hlCardioOn = date => HL.d.cardio.filter(c => c.date === date);
const hlWeightOn = date => HL.d.weights.find(w => w.date === date);
const hlWeightsSorted = () => HL.d.weights.filter(w => w.kg != null).sort((a, b) => a.date.localeCompare(b.date));
// mean of the weigh-ins in the 7 days ending on `date`
function hlAvg7(date){
  const end = parseISO(date), from = iso(addDays(end, -6)), xs = HL.d.weights.filter(w => w.kg != null && w.date >= from && w.date <= date).map(w => w.kg);
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}
function hlRate(){
  const ws = hlWeightsSorted(); if (ws.length < 3) return null;
  const last = ws.at(-1).date, now = hlAvg7(last), before = hlAvg7(iso(addDays(parseISO(last), -14)));
  return now != null && before != null ? (now - before) / 2 : null;
}
const hlSupsOn = date => HL.d.sups.filter(s => s.active && (!s.start || s.start <= date));
const hlHabits = () => (typeof HB !== 'undefined' ? HB.list : []).filter(h => h.hl);
function hlWeekDates(off = 0){ const ws = addDays(weekStart(new Date()), off * 7); return Array.from({length:7}, (_, i) => iso(addDays(ws, i))); }
function hlBar(v, max, cls, label){
  const pct = max ? Math.min(100, v / max * 100) : 0;
  return `<div class="hl-bar ${cls}"><div class="hl-bar-h"><b>${label}</b><span><b>${Math.round(v)}</b> / ${Math.round(max)}</span></div><span class="hl-track"><i style="width:${pct}%"></i></span></div>`;
}

/* ---------- Today ---------- */
function hlTodayHTML(){
  const date = todayISO(), p = hlPlanFor(date), done = hlWorkoutsOn(date), live = HL.d.live, t = hlDayTotals(date), s = HL.d.set;
  const wk = hlWeekDates(0), planned = wk.filter(d => { const x = hlPlanFor(d); return x && !x.cardio; }).length, did = wk.filter(d => hlWorkoutsOn(d).length).length;
  const w = hlWeightOn(date)?.kg != null ? hlWeightOn(date) : null, avg = hlAvg7(date), sups = hlSupsOn(date), sdone = HL.d.supDone[date] || [], habits = hlHabits();
  const workout = live ? `<div class="hl-now"><small>In progress · started ${new Date(live.start).toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'})}</small><b>${esc(live.title || 'Workout')}</b><button class="btn primary" data-hl="tab" data-to="train">Continue</button></div>`
    : done.length ? `<div class="hl-now done"><small>Done today</small><b>${esc(done.map(x => x.title || 'Workout').join(', '))}</b><span>${done.reduce((a, x) => a + (x.dur || 0), 0)} min · ${done.reduce((a, x) => a + x.ex.reduce((b, e) => b + e.sets.filter(z => z.done).length, 0), 0)} sets</span></div>`
    : p && !p.cardio ? `<div class="hl-now"><small>${p.from ? `Today ${esc(p.from)}–${esc(p.to || '')}` : 'Today'}</small><b>${esc(p.title)}</b><span>${p.ex.map(e => esc(e.name)).join(' · ') || 'No exercises yet'}</span><button class="btn primary" data-hl="start" data-id="${p.id}">Start workout</button></div>`
    : `<div class="hl-now rest"><small>${p?.cardio ? 'Cardio day' : HL.d.plan.length ? 'Rest day' : 'No plan yet'}</small><b>${p?.cardio ? esc(p.title) : HL.d.plan.length ? 'Recover, or do some cardio' : 'Set up your training days'}</b>
        ${HL.d.plan.length ? `<button class="btn" data-hl="empty">Start an empty workout</button>` : `<button class="btn primary" data-hl="tab" data-to="train">Plan my week</button>`}</div>`;
  const cardio = hlCardioOn(date);
  return `<div class="hl-today">
    <section class="hl-card hl-c-train"><h3>Workout</h3>${workout}
      <form class="hl-cardio" id="hlCardioT"><select name="type">${HL_CARDIO.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><input name="min" inputmode="numeric" placeholder="min"><button class="btn">Log cardio</button></form>
      ${cardio.length ? `<p class="hl-sub">${cardio.map(c => `${esc(HL_CARDIO.find(x => x[0] === c.type)?.[1] || c.type)} ${c.min} min`).join(' · ')}</p>` : ''}
      <div class="hl-week"><div class="hl-week-h"><b>This week</b><span>${did} of ${planned || '?'} sessions</span></div>
        <div class="hl-dots">${wk.map(d => { const x = hlPlanFor(d), wd = hlWorkoutsOn(d).length, cd = hlCardioOn(d).length, past = d < date;
          return `<span class="${wd ? 'did' : cd ? 'cardio' : x && !x.cardio ? (past ? 'miss' : 'plan') : 'off'}${d === date ? ' hl-cur' : ''}" title="${hlDayName(parseISO(d).getDay())}${x ? ' · ' + esc(x.title) : ''}"><i></i><small>${DAY_NAMES[parseISO(d).getDay()].slice(0, 2)}</small></span>`; }).join('')}</div></div>
    </section>
    <section class="hl-card hl-c-food"><div class="hl-card-h"><h3>Food today</h3><button class="btn" data-hl="tab" data-to="food">Log food</button></div>
      ${hlBar(t.kcal, s.kcal, 'kcal', 'Calories')}${hlBar(t.prot, s.protein, 'prot', 'Protein (g)')}
      <p class="hl-sub">${t.n ? (t.prot >= s.protein * 0.8 ? 'Protein is on track.' : `${Math.round(s.protein - t.prot)} g of protein to go.`) : 'Nothing logged yet today.'}</p>
      <ul class="hl-mini">${HL_MEALS.map(([k, l]) => { const items = (HL.d.food[date] || {})[k] || [], kc = items.reduce((a, it) => a + hlItem(it).kcal, 0);
        return `<li><span>${l}</span><small>${items.length ? items.map(it => esc(hlFood(it.f)?.name || '?')).join(', ') : '–'}</small><b>${items.length ? Math.round(kc) + ' kcal' : ''}</b></li>`; }).join('')}</ul>
    </section>
    <section class="hl-card hl-c-checks"><h3>Daily</h3>
      ${sups.length || habits.length ? `<ul class="hl-checks">${sups.map(x => `<li><button class="hl-ck${sdone.includes(x.id) ? ' on' : ''}" data-hl="sup" data-id="${x.id}">${STI.check}</button><span><b>${esc(x.name)}</b>${x.dose ? `<small>${esc(x.dose)}</small>` : ''}</span></li>`).join('')}
        ${habits.map(h => `<li><button class="hl-ck${h.days[date] ? ' on' : ''}" data-hl="habit" data-id="${h.id}">${STI.check}</button><span><b>${esc(h.name)}</b>${h.hlSleep ? `<small>${esc(s.bed)} – ${esc(s.wake)}</small>` : ''}</span></li>`).join('')}</ul>`
        : '<p class="hl-sub">Add supplements in Body, and daily habits (sleep, walk) in Habits with “Show in Health” on.</p>'}
      <div class="hl-wt"><h3>Weight</h3>
        ${w ? `<p class="hl-wt-v"><b>${hlKg(w.kg)}</b><small>today${avg != null ? ` · 7-day average ${hlKg(avg)}` : ''}</small></p>`
          : `<form class="hl-wt-in" id="hlWtT"><input name="kg" inputmode="decimal" placeholder="Morning weight (kg)"><button class="btn">Log</button></form>${avg != null ? `<p class="hl-sub">7-day average ${hlKg(avg)}</p>` : ''}`}
        ${hlSpark()}
      </div>
    </section>
  </div>`;
}
function hlSpark(){
  const ws = hlWeightsSorted().slice(-30); if (ws.length < 2) return '';
  const W = 300, H = 56, lo = Math.min(...ws.map(w => w.kg)) - 0.5, hi = Math.max(...ws.map(w => w.kg)) + 0.5;
  const x = i => i / (ws.length - 1) * (W - 8) + 4, y = v => H - 4 - (v - lo) / (hi - lo) * (H - 8);
  return `<svg class="hl-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${ws.map((w, i) => `${x(i)},${y(hlAvg7(w.date))}`).join(' ')}"/>${ws.map((w, i) => `<circle cx="${x(i)}" cy="${y(w.kg)}" r="2"><title>${w.date} · ${hlKg(w.kg)}</title></circle>`).join('')}</svg>`;
}

/* ---------- Week review ---------- */
function hlWeekHTML(){
  const wk = hlWeekDates(HL.weekOff), prev = hlWeekDates(HL.weekOff - 1), s = HL.d.set, today = todayISO();
  const planned = wk.filter(d => { const x = hlPlanFor(d); return x && !x.cardio; }).length, did = wk.filter(d => hlWorkoutsOn(d).length).length;
  const logged = wk.filter(d => hlDayTotals(d).n), kc = logged.length ? logged.reduce((a, d) => a + hlDayTotals(d).kcal, 0) / logged.length : null, pr = logged.length ? logged.reduce((a, d) => a + hlDayTotals(d).prot, 0) / logged.length : null;
  const mean = ds => { const xs = HL.d.weights.filter(w => w.kg != null && ds.includes(w.date)).map(w => w.kg); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
  const wNow = mean(wk), wPrev = mean(prev), wPrev2 = mean(hlWeekDates(HL.weekOff - 2));
  const supDays = wk.filter(d => d <= today), supNeed = supDays.reduce((a, d) => a + hlSupsOn(d).length, 0), supGot = supDays.reduce((a, d) => a + (HL.d.supDone[d] || []).filter(id => hlSupsOn(d).some(x => x.id === id)).length, 0);
  const tips = [];
  if (wNow != null && wPrev2 != null && Math.abs(wNow - wPrev2) < 0.3) tips.push('Your weight has been about flat for 2 weeks. If you want to keep losing, try about 150 kcal less a day.');
  if (wNow != null && wPrev != null && wPrev - wNow > 1) tips.push('You lost more than 1 kg this week. Adding a little food back helps you keep your muscle.');
  if (pr != null && pr < s.protein * 0.8) tips.push(`Protein averaged ${Math.round(pr)} g, under 80% of your ${s.protein} g target. An extra protein portion a day would cover it.`);
  if (planned && did < planned && HL.weekOff < 0) tips.push(`${did} of ${planned} sessions. Sessions with a fixed time get skipped less: check the times in Train.`);
  if (!tips.length) tips.push(logged.length || did ? 'Nothing to change. Keep the same plan next week.' : 'Log food, weight and workouts this week and the review fills in.');
  const tile = (l, v, sub) => `<div class="hl-tile"><small>${l}</small><b>${v}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
  return `<div class="hl-wk">
    <div class="hl-wk-nav"><button class="sd-ic" data-hl="wk" data-d="-1" aria-label="Previous week">${STI.prev}</button><b>${HL.weekOff === 0 ? 'This week' : HL.weekOff === -1 ? 'Last week' : parseISO(wk[0]).toLocaleDateString('en-GB', {day:'numeric', month:'short'}) + ' – ' + parseISO(wk[6]).toLocaleDateString('en-GB', {day:'numeric', month:'short'})}</b><button class="sd-ic" data-hl="wk" data-d="1" ${HL.weekOff >= 0 ? 'disabled' : ''} aria-label="Next week">${STI.next}</button></div>
    <div class="hl-tiles">${tile('Sessions', `${did} / ${planned || '–'}`, wk.reduce((a, d) => a + hlCardioOn(d).length, 0) + ' cardio')}
      ${tile('Calories a day', kc != null ? Math.round(kc) : '–', `target ${s.kcal} · ${logged.length} day${logged.length === 1 ? '' : 's'} logged`)}
      ${tile('Protein a day', pr != null ? Math.round(pr) + ' g' : '–', `target ${s.protein} g`)}
      ${tile('Weight (average)', wNow != null ? hlKg(wNow) : '–', wNow != null && wPrev != null ? `${wNow - wPrev > 0 ? '+' : ''}${hlR(wNow - wPrev)} kg vs the week before` : '')}
      ${tile('Supplements', supNeed ? Math.round(supGot / supNeed * 100) + '%' : '–', supNeed ? `${supGot} of ${supNeed} taken` : '')}</div>
    <section class="hl-card"><h3>Suggestions</h3><ul class="hl-tips">${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>
    <section class="hl-card"><h3>Day by day</h3><table class="hl-table"><thead><tr><th>Day</th><th>Training</th><th>Calories</th><th>Protein</th><th>Weight</th></tr></thead><tbody>
      ${wk.map(d => { const t = hlDayTotals(d), w = hlWeightOn(d)?.kg != null ? hlWeightOn(d) : null, wo = hlWorkoutsOn(d), cd = hlCardioOn(d);
        return `<tr${d === today ? ' class="hl-cur"' : ''}><td>${DAY_NAMES[parseISO(d).getDay()]} ${parseISO(d).getDate()}</td><td>${[...wo.map(x => esc(x.title || 'Workout')), ...cd.map(c => `${esc(HL_CARDIO.find(x => x[0] === c.type)?.[1] || '')} ${c.min} min`)].join(', ') || '–'}</td><td>${t.n ? Math.round(t.kcal) : '–'}</td><td>${t.n ? Math.round(t.prot) + ' g' : '–'}</td><td>${w ? hlKg(w.kg) : '–'}</td></tr>`; }).join('')}
    </tbody></table></section>
  </div>`;
}

/* ---------- page ---------- */
function hlTargetsSheet(){
  const s = HL.d.set;
  openSheet(`<h2>Targets</h2>
    <div class="nums n2"><label>Calories a day<input name="kcal" inputmode="numeric" value="${s.kcal || ''}"></label><label>Protein a day (g)<input name="protein" inputmode="numeric" value="${s.protein || ''}"></label>
      <label>Height (cm)<input name="h" inputmode="numeric" value="${s.heightCm || ''}"></label><label>Rest between sets (s)<input name="rest" inputmode="numeric" value="${s.rest || 90}"></label>
      <label>Start weight (kg)<input name="sk" inputmode="decimal" value="${s.startKg || ''}" placeholder="empty = your first weigh-in"></label><label>Start date<input name="sd" type="date" value="${s.startDate || ''}"></label>
      <label>Bedtime<input name="bed" type="time" value="${s.bed || ''}"></label><label>Wake up<input name="wake" type="time" value="${s.wake || ''}"></label></div>
    <p class="field-note">These are estimates to steer by, not exact numbers. Change them whenever the weekly review suggests it.</p>
    ${sheetActions(false)}`, f => {
    Object.assign(s, {kcal:hlNum(f.kcal.value) || s.kcal, protein:hlNum(f.protein.value) || s.protein, heightCm:hlNum(f.h.value), rest:hlNum(f.rest.value) || 90,
      startKg:hlNum(f.sk.value), startDate:f.sd.value || null, bed:f.bed.value, wake:f.wake.value});
    saveHealth(); MODS.health.render();
  });
}
MODS.health = {
  render(){
    if (!HL_TABS.some(t => t[0] === HL.tab)) HL.tab = 'today';
    hlFoodEnsure(todayISO());
    const body = {today:hlTodayHTML, train:hlTrainHTML, food:hlFoodHTML, body:hlBodyHTML, week:hlWeekHTML}[HL.tab]();
    HLV.innerHTML = `<div class="hl-scroll"><div class="pg hlx">
      <header class="pg-h"><div><h1>Health</h1><p>${parseISO(todayISO()).toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long'})}</p></div>
        <div class="pg-tools"><div class="vseg hl-tabs">${HL_TABS.map(([k, l]) => `<button class="${k === HL.tab ? 'on' : ''}" data-hl="tab" data-to="${k}">${l}${k === 'train' && HL.d.live ? ' <i class="hl-live"></i>' : ''}</button>`).join('')}</div>
          <button class="btn" data-hl="targets">Targets</button></div></header>
      ${body}</div></div>${hlRestHTML()}`;
    if (HL.tab === 'train' && HL.d.live) hlFocusSet();
  },
};
function hlGo(tab){ HL.tab = tab; store.set('hlTab', tab); window.VIEW === 'health' ? MODS.health.render() : go('health'); }

HLV.addEventListener('click', e => {
  const b = e.target.closest('[data-hl]'); if (!b) return;
  const a = b.dataset.hl, date = todayISO();
  if (a === 'tab') return hlGo(b.dataset.to);
  if (a === 'targets') return hlTargetsSheet();
  if (a === 'wk') { HL.weekOff = Math.min(0, HL.weekOff + +b.dataset.d); return MODS.health.render(); }
  if (a === 'sup') { const l = HL.d.supDone[date] ||= [], i = l.indexOf(b.dataset.id); i < 0 ? l.push(b.dataset.id) : l.splice(i, 1); saveHealth(); return MODS.health.render(); }
  if (a === 'habit') { const h = HB.list.find(x => x.id === b.dataset.id); if (h) { toggleDay(h, date); MODS.health.render(); } return; }
  if (a === 'start') return hlStart(HL.d.plan.find(p => p.id === b.dataset.id));
  if (a === 'empty') return hlStart(null);
  hlTrainClick(a, b, e) || hlFoodClick(a, b, e) || hlBodyClick(a, b, e);
});
HLV.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, date = todayISO();
  if (f.id === 'hlWtT') { const kg = hlNum(f.kg.value); if (kg) hlAddWeight({date, kg}); return; }
  if (f.id === 'hlCardioT' || f.id === 'hlCardio') {
    const min = hlNum(f.min.value); if (!min) return f.min.focus();
    HL.d.cardio.push({id:uid('c'), date:f.date?.value || date, type:f.type.value, min, note:f.note?.value.trim() || ''}); saveHealth();
    toast(`Cardio logged · ${min} min`); return MODS.health.render();
  }
  hlTrainSubmit(f) || hlFoodSubmit(f) || hlBodySubmit(f);
});

/* ---------- shortcuts ---------- */
addEventListener('keydown', e => {
  if (window.VIEW !== 'health' || $('mdModal').classList.contains('show')) return;
  if (e.ctrlKey && e.key === 'Enter' && HL.d.live) { e.preventDefault(); return hlFinish(); }
  if (e.target.closest('input, textarea, select')) return;
  if (e.altKey && /^[1-5]$/.test(e.key)) { e.preventDefault(); return hlGo(HL_TABS[+e.key - 1][0]); }
  if (e.key.toLowerCase() === 'w' && !e.ctrlKey && !e.altKey) { e.preventDefault(); if (HL.tab !== 'body' && HL.tab !== 'today') hlGo('body'); setTimeout(() => HLV.querySelector('#hlWt input[name=kg], #hlWtT input[name=kg]')?.focus(), 30); }
});

/* ---------- reminders, calendar, export ---------- */
function hlRemindCheck(){
  if (CFG.hlRemind === false || pageOff('health')) return;
  const now = new Date(), date = iso(now), p = hlPlanFor(date), start = hlMin(p?.from); if (!p || start == null || hlWorkoutsOn(date).length || HL.d.live) return;
  const lead = CFG.hlLead ?? 30, mins = now.getHours() * 60 + now.getMinutes(), key = 'gym:' + date;
  if (mins < start - lead || mins > start || REM.sent[key]) return;
  markSent(key);
  chime(); desk.flash();
  toast(`${esc(p.title)} at ${esc(p.from)}`, [["I'm going", () => { DESK && desk.show(); hlStart(p); }]]);
  try { if (Notification.permission === 'granted') { const n = new Notification(`Gym at ${p.from}`, {body:p.title, icon:'build/icon.png', silent:true}); n.onclick = () => { DESK ? desk.show() : focus(); hlStart(p); }; } } catch {}
}
setInterval(hlRemindCheck, 30000);
// read by weekEvents() in cal-core.js
function healthSlots(ws){
  if (CFG.hlCal === false || pageOff('health')) return [];
  return HL.d.plan.filter(p => hlMin(p.from) != null && hlMin(p.to) > hlMin(p.from)).map(p => ({id:'gym-' + p.id, kind:'perso', gym:true, title:p.title || 'Gym',
    c:'#b5546b', d:(p.wd - CFG.weekStart + 7) % 7, s:hlMin(p.from), e:hlMin(p.to), note:p.ex.map(x => x.name).join(', ')}));
}
function hlExport(){
  download(`fukuro-health-${todayISO()}.json`, JSON.stringify({app:'fukuro', part:'health', exported:new Date().toISOString(), data:HL.d}, null, 1), 'application/json');
  toast('Health data exported');
}
function hlSettingsHTML(){
  return `<section class="st-card"${pageOff('health') ? ' hidden' : ''}><h3>Health</h3>
    ${toggle('hlRemind', CFG.hlRemind !== false, 'Gym reminder', 'A notification before your training time, with “I’m going”')}
    ${row('Remind me', 'Before the start of the time window', `<select class="st-sel" data-cfg="hlLead">${[[15, '15 min before'], [30, '30 min before'], [60, '1 hour before']].map(([v, l]) => `<option value="${v}" ${v === (CFG.hlLead ?? 30) ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
    ${toggle('hlCal', CFG.hlCal !== false, 'Show training in the calendar', 'Your training days and times appear in the week view')}
    ${toggle('hlHabit', CFG.hlHabit !== false, 'Tick the Gym habit', 'Finishing a workout ticks your Gym habit for the day')}
    ${toggle('hlProtLow', !!CFG.hlProtLow, 'Count protein a bit low', 'New foods get 1 g less protein than the label, to stay on the safe side')}
    ${row('Targets', 'Calories, protein and the rest are estimates you can change any time in Health › Targets', '<button class="btn" data-hlset="targets">Targets</button>')}
    ${row('Export', 'All your health data as one JSON file', '<button class="btn" data-hlset="export">Export</button>')}
  </section>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-hlset]'); if (!b) return;
  if (b.dataset.hlset === 'export') hlExport();
  if (b.dataset.hlset === 'targets') hlTargetsSheet();
});
