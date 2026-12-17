// Money: one balance, spending by category under one monthly cap, the pay you log each month (it changes),
// and savings goals. Stored in jk.money; the older jk.budget is left as it was and only read to move it over.
const BCAT = {
  out: [['food', 'Food'], ['transport', 'Transport'], ['uni', 'Uni'], ['phone', 'Phone & internet'], ['out', 'Going out'],
        ['shop', 'Shopping'], ['health', 'Health & sport'], ['bills', 'Bills'], ['other', 'Other']],
  in:  [['salary', 'Pay'], ['gift', 'Gift'], ['otherin', 'Other']],
};
const bcat = k => [...BCAT.out, ...BCAT.in].find(c => c[0] === k) || ['other', 'Other'];
const GOAL_SLOTS = 8;   // goal colours are the chart slots --mn1..--mn8 in money.css

function mnLoad(){
  const d = store.get('money', null);
  if (d) return d;
  const o = store.get('budget', null);
  if (!o) return {start:0, setup:false, entries:[], goals:[]};
  let start = (o.wallets || []).reduce((a, w) => a + (+w.start || 0), 0);
  const entries = [];
  (o.entries || []).forEach(e => {
    if (e.kind === 'in' || e.kind === 'out') entries.push({id:e.id, date:e.date, amt:e.amt, kind:e.kind, cat:e.cat, note:e.note || ''});
    else if (e.kind === 'save') entries.push({id:e.id, date:e.date, amt:e.amt, kind:'save', goal:e.pot, note:e.note || ''});
    else if (e.kind === 'adj') start += e.amt;
  });
  const goals = (o.pots || []).map((p, i) => ({id:p.id, name:p.name, target:p.target || 0, due:p.due || '', c:i % GOAL_SLOTS}));
  return {start, setup:false, entries, goals};
}
const BG = {data:mnLoad(), month:todayISO().slice(0, 7), kind:'out', cat:null, catSet:false};
BG.data.entries ||= []; BG.data.goals ||= []; BG.data.start ||= 0;
const saveBudget = () => store.set('money', BG.data);

// $, £, ¥ and ₹ go before the amount, codes and € after
const money = n => { const v = Math.round(n).toLocaleString('en-US').replace(/,/g, ' '), c = CFG.currency || ''; return !c ? v : /^[$£¥₹]|\$$/.test(c) ? (v[0] === '-' ? '-' + c + v.slice(1) : c + v) : `${v} ${c}`; };
const short = n => Math.abs(n) >= 1000 ? (Math.round(n / 100) / 10).toString().replace(/\.0$/, '') + 'k' : String(Math.round(n));
const monthLabel = ym => { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const monthsBetween = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + m2 - m1; };
const mnAmt = s => { const m = String(s).trim().match(/^(\d+(?:[.,]\d+)?)\s*(k)?$/i); return m ? parseFloat(m[1].replace(',', '.')) * (m[2] ? 1000 : 1) : 0; };

const CAT_WORDS = {
  food: /lunch|dinner|breakfast|food|coffee|caf[eé]|snack|pizza|restaurant|grocer|bread|sandwich|kebab|tacos|juice|water/i,
  transport: /bus|taxi|metro|train|tram|uber|yassir|heetch|fuel|gas|essence|ticket/i,
  uni: /book|print|photocop|uni\b|course|class|pen|notebook|school|tuition/i,
  phone: /phone|flexy|internet|recharge|data|mobilis|djezzy|ooredoo/i,
  out: /cinema|movie|party|outing|bowling|game|concert|league/i,
  shop: /clothes|shoes|amazon|aliexpress|shirt|jacket|bag/i,
  health: /pharma|doctor|medic|gym|sport|dentist/i,
  bills: /rent|bill|electric|water bill|sonelgaz/i,
  salary: /salary|pay|wage|job|work/i, gift: /gift|present/i,
};
const guessCat = (note, kind) => (kind === 'in' ? ['salary', 'gift'] : ['food', 'transport', 'uni', 'phone', 'out', 'shop', 'health', 'bills']).find(k => CAT_WORDS[k].test(note)) || (kind === 'in' ? 'otherin' : 'other');
// "300 lunch", "lunch 300", "+45k pay", "-1.2k shoes"; kind is null when there is no sign
function mnParse(text){
  const t = text.trim(), num = '(\\d+(?:[.,]\\d+)?\\s*k?)';
  let m = t.match(new RegExp(`^([+-])?\\s*${num}(?:\\s*(?:da|dzd|eur|usd|gbp|[$€£]))?(?:\\s+(.*))?$`, 'i')), sign, amt, note;
  if (m) { sign = m[1]; amt = mnAmt(m[2]); note = m[3] || ''; }
  else if ((m = t.match(new RegExp(`^(.*?)\\s+([+-])?${num}(?:\\s*(?:da|dzd|eur|usd|gbp|[$€£]))?$`, 'i')))) { note = m[1]; sign = m[2]; amt = mnAmt(m[3]); }
  if (!(amt > 0)) return null;
  return {kind:sign === '+' ? 'in' : sign === '-' ? 'out' : null, amt, note:note.trim()};
}
// quick capture: "-300 lunch", "+45k pay", "spent 1200 on books", "save 2000 laptop"
function parseMoney(text){
  let m = text.match(/^save\s+(\d+(?:[.,]\d+)?\s*k?)\s*(?:da|dzd|eur|usd|gbp|[$€£])?\s*(?:for|to|in)?\s*(.*)$/i);
  if (m && mnAmt(m[1])) {
    const q = m[2].trim().toLowerCase(), g = BG.data.goals.find(x => q && x.name.toLowerCase().includes(q)) || BG.data.goals[0];
    return g ? {kind:'save', amt:mnAmt(m[1]), goal:g.id, note:''} : null;
  }
  let kind, amt, note;
  if ((m = text.match(/^(spent|paid|bought|earned|got paid|received|salary)\s+[$€£]?(\d+(?:[.,]\d+)?k?)\s*(?:da|dzd|eur|usd|gbp|[$€£])?\s*(?:on|for)?\s*(.*)$/i))) {
    kind = /earned|got paid|received|salary/i.test(m[1]) ? 'in' : 'out'; amt = mnAmt(m[2]); note = m[3] || (kind === 'in' ? 'Pay' : '');
  } else if (/^[+-]/.test(text.trim())) { const p = mnParse(text); if (p) ({kind, amt, note} = p); }
  if (!amt || !kind) return null;
  return {kind, amt, note, cat:guessCat(note, kind)};
}

/* ---------- money maths ---------- */
const goalSaved = g => BG.data.entries.reduce((a, e) => a + (e.kind === 'save' && e.goal === g.id ? e.amt : 0), 0);
const inGoals = () => BG.data.goals.reduce((a, g) => a + goalSaved(g), 0);
// money set aside in a goal leaves free money; taking it out brings it back
const freeMoney = () => BG.data.start + BG.data.entries.reduce((a, e) => a + (e.kind === 'in' ? e.amt : e.kind === 'out' || e.kind === 'save' ? -e.amt : 0), 0);
const monthEntries = ym => BG.data.entries.filter(e => e.date.startsWith(ym));
function monthSums(ym){
  const list = monthEntries(ym), sum = k => list.filter(e => e.kind === k).reduce((a, e) => a + e.amt, 0);
  return {list, inn:sum('in'), out:sum('out'), saved:sum('save')};
}
const catSpent = (ym, k) => monthEntries(ym).reduce((a, e) => a + (e.kind === 'out' && e.cat === k ? e.amt : 0), 0);
// the average of the 3 months before ym that have something of that kind
function mnUsual(ym, kind, cat){
  const vals = [];
  for (let i = 1; vals.length < 3 && i <= 12; i++) {
    const m = shiftMonth(ym, -i), v = monthEntries(m).reduce((a, e) => a + (e.kind === kind && (!cat || e.cat === cat) ? e.amt : 0), 0);
    if (v) vals.push(v);
  }
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
}
// what you buy again and again (same note and amount at least twice in 90 days) becomes a one-click button
function mnRegulars(){
  const since = iso(addDays(new Date(), -90)), seen = new Map();
  BG.data.entries.forEach(e => {
    if (e.kind !== 'out' || !e.note || e.date < since) return;
    const k = e.note.toLowerCase() + '|' + e.amt, v = seen.get(k) || {n:0, e};
    v.n++; v.e = e; seen.set(k, v);
  });
  return [...seen.values()].filter(v => v.n >= 2).sort((a, b) => b.n - a.n).slice(0, 6).map(v => v.e);
}
function goalPlan(g){
  const saved = goalSaved(g), now = todayISO().slice(0, 7);
  if (!g.target) return 'No target, just put money aside';
  if (saved >= g.target) return 'Reached. Well done.';
  const left = g.target - saved;
  if (g.due) {
    const n = monthsBetween(now, g.due);
    if (n < 0) return `${monthLabel(g.due)} has passed · ${money(left)} to go`;
    return `Put ${money(left / (n + 1))} a month to reach it by ${monthLabel(g.due)}`;
  }
  const ins = BG.data.entries.filter(e => e.kind === 'save' && e.goal === g.id).map(e => e.date).sort();
  if (!ins.length) return `${money(left)} to go`;
  const pace = saved / Math.max(1, monthsBetween(ins[0].slice(0, 7), now) + 1);
  return pace > 0 ? `${money(left)} to go · at your pace, around ${monthLabel(shiftMonth(now, Math.ceil(left / pace)))}` : `${money(left)} to go`;
}

/* ---------- adding ---------- */
function refreshMoney(){ if (window.VIEW === 'budget' || window.VIEW === 'overview') MODS[window.VIEW].render(); }
function mnEntry(m, date){
  return m.kind === 'save' ? {id:uid('m'), date, amt:m.amt, kind:'save', goal:m.goal, note:m.note || ''}
    : {id:uid('m'), date, amt:m.amt, kind:m.kind, cat:m.cat || guessCat(m.note || '', m.kind), note:m.note || ''};
}
// a spending line that crosses 80% or 100% of the monthly cap gets a heads-up
function limitWarning(e){
  const cap = +CFG.budget || 0;
  if (e.kind !== 'out' || CFG.limWarn === false || !cap) return;
  const out = monthSums(e.date.slice(0, 7)).out, before = out - e.amt;
  if (before <= cap && out > cap) setTimeout(() => toast(`Over your monthly cap · ${money(out)} of ${money(cap)}`), 2400);
  else if (before <= cap * 0.8 && out > cap * 0.8) setTimeout(() => toast(`${Math.round(out / cap * 100)}% of your monthly cap used · ${money(cap - out)} left`), 2400);
}
MODS.budget = {
  add(m, date = todayISO()){
    const e = mnEntry(m, date);
    BG.data.entries.push(e); saveBudget(); refreshMoney();
    const what = e.kind === 'save' ? `Put ${money(e.amt)} in ${esc(BG.data.goals.find(g => g.id === e.goal)?.name || 'a goal')}`
      : `${e.kind === 'out' ? 'Spent' : 'Earned'} ${money(e.amt)} · ${esc(bcat(e.cat)[1])}${e.note ? ' · ' + esc(e.note) : ''}`;
    toast(what, [['Undo', () => { BG.data.entries = BG.data.entries.filter(x => x !== e); saveBudget(); refreshMoney(); }]]);
    limitWarning(e);
    return e;
  },
  render(){
    const ym = BG.month, now = todayISO().slice(0, 7), isNow = ym === now;
    $('v-budget').innerHTML = `<div class="pg mnx">
      <header class="pg-h"><div><h1>Money</h1><p>Type <b>300 lunch</b> and press Enter. Start with <b>+</b> for money you earned.</p></div>
        <div class="pg-tools mn-nav"><button class="btn icon" data-mn="prev" aria-label="Previous month">${svg('<path d="m15 18-6-6 6-6"/>', 16)}</button>
          <b>${monthLabel(ym)}</b><button class="btn icon" data-mn="next" aria-label="Next month"${isNow ? ' disabled' : ''}>${svg('<path d="m9 18 6-6-6-6"/>', 16)}</button>
          ${isNow ? '' : '<button class="btn" data-mn="now">This month</button>'}</div></header>
      ${BG.data.setup ? '' : mnSetupHTML()}
      ${mnLogHTML(ym, isNow)}
      <div class="mn-tiles">${mnFreeHTML()}${mnSpentHTML(ym, isNow)}${mnPayHTML(ym)}</div>
      <div class="mn-cols">
        <div class="mn-col">${mnCatsHTML(ym)}${mnListHTML(ym)}</div>
        <div class="mn-col">${mnGoalsHTML()}${mnMonthsHTML(ym)}</div>
      </div>
    </div>`;
    if (CFG.motion !== false) $('v-budget').querySelectorAll('.mn-bar i,.mn-meter i,.mn-mb i').forEach(i => { const w = i.style.width, h = i.style.height; i.style.width = w && '0'; i.style.height = h && '0'; requestAnimationFrame(() => requestAnimationFrame(() => { i.style.width = w; i.style.height = h; })); });
  },
};

/* ---------- page parts ---------- */
const mnIco = {
  wallet:'<path d="M4 7.5a2.5 2.5 0 0 1 2.5-2.5H17v3"/><rect x="4" y="7.5" width="16.5" height="12" rx="2.5"/><path d="M16 13.5h1.5"/>',
  pen:'<path d="M14.5 5.5l4 4L9 19H5v-4z"/>', plus:'<path d="M12 5v14M5 12h14"/>', x:'<path d="M6 6l12 12M18 6 6 18"/>',
  goal:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/>',
};
function mnSetupHTML(){
  return `<form class="mn-setup" id="mnSetup" autocomplete="off">${svg(mnIco.wallet, 20)}
    <span><b>Start here: how much money do you have right now?</b><small>Cash and card together, not counting what's already in your goals${inGoals() ? ` (${money(inGoals())})` : ''}. You can fix it any time.</small></span>
    <input name="amt" inputmode="decimal" placeholder="e.g. 25000" required><button class="btn primary">Save</button><button type="button" class="btn" data-mn="skipsetup">Later</button></form>`;
}
function mnCatOpts(kind, cur){ return BCAT[kind].map(([k, l]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${l}</option>`).join(''); }
function mnLogHTML(ym, isNow){
  const reg = mnRegulars();
  return `<form class="mn-log k-${BG.kind}" id="mnLog" autocomplete="off">
      <div class="vseg">${[['out', 'Spent'], ['in', 'Earned']].map(([k, l]) => `<button type="button" class="${BG.kind === k ? 'on' : ''}" data-mnk="${k}">${l}</button>`).join('')}</div>
      <input name="t" class="mn-t" placeholder="${BG.kind === 'out' ? '300 lunch' : '45000 pay'}" maxlength="90">
      <select name="cat" class="mn-cat" title="Category (guessed from what you type)">${mnCatOpts(BG.kind, BG.kind === 'out' ? 'other' : 'salary')}</select>
      <input type="date" name="date" class="mn-date" value="${isNow ? todayISO() : ym + '-01'}" title="Day">
      <button class="btn primary">Add</button></form>
    ${reg.length ? `<div class="mn-regs"><small>Again</small>${reg.map(e => `<button data-mn="again" data-id="${e.id}" class="mc-${e.cat}"><i></i>${esc(e.note)} <b>${short(e.amt)}</b></button>`).join('')}</div>` : ''}`;
}
function mnFreeHTML(){
  const free = freeMoney(), held = inGoals();
  return `<div class="mn-tile${free < 0 ? ' neg' : ''}"><small>Free money</small><b>${money(free)}</b>
    <em>${held ? `${money(held)} in goals · ${money(free + held)} in total` : 'Everything you have, minus your goals'}</em>
    ${free < 0 ? '<em class="warn">Below zero: tap Fix and type what you really have.</em>' : ''}
    <button class="mn-tl" data-mn="fix">${svg(mnIco.pen, 13)}Fix</button></div>`;
}
function mnSpentHTML(ym, isNow){
  // this month so far is compared with the same days of last month, not the whole of it
  const {out} = monthSums(ym), cap = +CFG.budget || 0, day = pad(new Date().getDate());
  const prev = monthEntries(shiftMonth(ym, -1)).reduce((a, e) => a + (e.kind === 'out' && (!isNow || e.date.slice(8) <= day) ? e.amt : 0), 0);
  const [y, mo] = ym.split('-').map(Number), dim = new Date(y, mo, 0).getDate(), daysLeft = isNow ? dim - new Date().getDate() + 1 : 0;
  const diff = prev ? Math.round((out - prev) / prev * 100) : null;
  return `<div class="mn-tile"><small>Spent in ${MONTHS[mo - 1]}</small><b>${money(out)}</b>
    ${cap ? `<span class="mn-meter${out > cap ? ' over' : out > cap * 0.8 ? ' near' : ''}"><i style="width:${Math.min(100, out / cap * 100)}%"></i></span>
      <em>${out <= cap ? `${money(cap - out)} left of ${money(cap)}${daysLeft ? ` · about ${money((cap - out) / daysLeft)} a day` : ''}` : `${money(out - cap)} over your ${money(cap)} cap`}</em>`
      : '<em>No monthly cap set</em>'}
    ${diff != null ? `<em class="${diff > 0 ? 'up' : 'down'}">${diff > 0 ? '+' : ''}${diff}% vs ${isNow ? 'the same days of ' : ''}${MONTHS_S[mo === 1 ? 11 : mo - 2]}</em>` : ''}
    <button class="mn-tl" data-mn="cap">${svg(mnIco.pen, 13)}${cap ? 'Cap' : 'Set a cap'}</button></div>`;
}
function mnPayHTML(ym){
  const {inn, out} = monthSums(ym), usual = mnUsual(ym, 'in'), mo = MONTHS[+ym.slice(5) - 1];
  if (!inn) return `<form class="mn-tile mn-pay" id="mnPay" autocomplete="off"><small>Earned in ${mo}</small>
      <span class="mn-ask">How much did you earn this month?</span>
      <span class="mn-payin"><input name="amt" inputmode="decimal" placeholder="${usual ? short(usual) + ' usual' : 'Amount'}" required><button class="btn primary">Log</button></span>
      <em>${usual ? `Your usual is about ${money(usual)}` : 'Your pay changes, so you type it each month'}</em></form>`;
  return `<div class="mn-tile"><small>Earned in ${mo}</small><b class="pos">${money(inn)}</b>
    <em>${usual ? `${inn >= usual ? '+' : ''}${money(inn - usual)} vs your usual ${short(usual)}` : 'First month logged'}</em>
    <em>${inn - out >= 0 ? `You kept ${money(inn - out)} of it so far` : `You spent ${money(out - inn)} more than you earned`}</em>
    <button class="mn-tl" data-mn="morepay">${svg(mnIco.plus, 13)}Add</button></div>`;
}
function mnCatsHTML(ym){
  const {out} = monthSums(ym);
  const rows = BCAT.out.map(([k, l]) => ({k, l, v:catSpent(ym, k), n:monthEntries(ym).filter(e => e.kind === 'out' && e.cat === k).length})).filter(x => x.v).sort((a, b) => b.v - a.v);
  const top = rows[0]?.v || 1;
  return `<section class="mn-box"><h3>Where it went${BG.cat ? '<button data-mn="allcats">Show all</button>' : ''}</h3>
    ${rows.length ? `<ul class="mn-cats">${rows.map(x => { const u = mnUsual(ym, 'out', x.k);
      return `<li class="mc-${x.k}${BG.cat && BG.cat !== x.k ? ' dim' : ''}" data-mncat="${x.k}" data-tip="<b>${esc(x.l)}</b> · ${money(x.v)}<br>${x.n} time${x.n > 1 ? 's' : ''}${u ? ` · usually ${money(u)}` : ''}">
        <span class="mn-cl">${esc(x.l)}</span><span class="mn-bar"><i style="width:${Math.max(2, x.v / top * 100)}%"></i></span><b>${money(x.v)}</b><small>${Math.round(x.v / out * 100)}%</small></li>`; }).join('')}</ul>`
      : `<p class="mn-empty">Nothing spent in ${MONTHS[+ym.slice(5) - 1]}.</p>`}
  </section>`;
}
function mnRow(e){
  let label, tag, amt, cls;
  if (e.kind === 'save') {
    const g = BG.data.goals.find(x => x.id === e.goal);
    label = e.note || (e.amt > 0 ? 'Put in a goal' : 'Taken out of a goal'); tag = esc(g?.name || 'Goal'); cls = `mg mg-${g ? g.c : 0}`;
    amt = (e.amt > 0 ? '→ ' : '← ') + money(Math.abs(e.amt));
  } else { label = e.note || bcat(e.cat)[1]; tag = esc(bcat(e.cat)[1]); cls = 'mc-' + e.cat; amt = (e.kind === 'in' ? '+' : '-') + money(e.amt); }
  return `<li class="mn-row ${cls}${e.kind === 'in' ? ' in' : ''}" data-id="${e.id}"><i></i><span class="mn-rt">${esc(label)}</span><span class="td-tag">${tag}</span>
    <b>${amt}</b><button class="td-x" data-mn="del" aria-label="Delete">${tdIcon.x}</button></li>`;
}
function mnListHTML(ym){
  const list = monthEntries(ym).filter(e => !BG.cat || (e.kind === 'out' && e.cat === BG.cat));
  const days = [...new Set(list.map(e => e.date))].sort().reverse();
  return `<section class="mn-box"><h3>${BG.cat ? `${esc(bcat(BG.cat)[1])} in ${MONTHS[+ym.slice(5) - 1]}<button data-mn="allcats">Show all</button>` : `Activity in ${MONTHS[+ym.slice(5) - 1]}`}</h3>
    ${days.map(d => { const p = parseISO(d); return `<h4 class="mn-day">${sameDay(p, new Date()) ? 'Today' : shortDate(p)}</h4><ul class="mn-rows">${list.filter(e => e.date === d).map(mnRow).join('')}</ul>`; }).join('')
      || '<p class="mn-empty">Nothing logged yet. Type it in the bar above.</p>'}</section>`;
}
function mnGoalsHTML(){
  const R = 30, C = 2 * Math.PI * R;
  return `<section class="mn-box"><h3>Goals<button data-mn="newgoal">${svg(mnIco.plus, 13)}New goal</button></h3>
    ${BG.data.goals.length ? `<div class="mn-goals">${BG.data.goals.map(g => { const s = goalSaved(g), pr = g.target ? Math.min(1, s / g.target) : 0;
      return `<div class="mn-goal mg mg-${g.c}" data-goal="${g.id}">
        ${g.target ? `<div class="mn-ring"><svg viewBox="0 0 72 72"><circle class="trk" cx="36" cy="36" r="${R}"/><circle class="val" cx="36" cy="36" r="${R}" style="stroke-dasharray:${C.toFixed(1)};stroke-dashoffset:${(C * (1 - pr)).toFixed(1)}"/></svg><span>${Math.floor(pr * 100)}%</span></div>` : `<div class="mn-ring none">${svg(mnIco.goal, 22)}</div>`}
        <div class="mn-gi"><span class="mn-gn">${esc(g.name)}<button class="td-x" data-mn="editgoal" aria-label="Edit goal">${TI.pen}</button></span>
          <b>${money(s)}</b>${g.target ? `<small> of ${money(g.target)}</small>` : ''}<p>${goalPlan(g)}</p></div>
        <div class="mn-gacts"><button class="btn primary" data-mn="goalin">Put money in</button>${s > 0 ? '<button class="btn" data-mn="goalout">Take out</button>' : ''}</div></div>`; }).join('')}</div>`
      : `<button class="mn-newgoal" data-mn="newgoal">${svg(mnIco.goal, 22)}<b>Save for something</b><small>A laptop, a trip, a safety net. Money you put in a goal stops counting as free money.</small></button>`}
  </section>`;
}
function mnMonthsHTML(ym){
  const end = todayISO().slice(0, 7), months = Array.from({length:6}, (_, i) => shiftMonth(end, i - 5)).map(m => ({m, ...monthSums(m)}));
  const top = Math.max(1, ...months.map(x => Math.max(x.inn, x.out)));
  return `<section class="mn-box"><h3>Last 6 months<span class="mn-legend"><span class="earn"><i></i>Earned</span><span class="spend"><i></i>Spent</span></span></h3>
    <div class="mn-months">${months.map(x => `<button class="mn-mo${x.m === ym ? ' on' : ''}" data-mnm="${x.m}" data-tip="<b>${monthLabel(x.m)}</b><br>Earned ${money(x.inn)}<br>Spent ${money(x.out)}<br>${x.inn - x.out >= 0 ? 'Kept' : 'Short by'} ${money(Math.abs(x.inn - x.out))}">
      <span class="mn-mb"><i class="earn" style="height:${x.inn / top * 100}%"></i><i class="spend" style="height:${x.out / top * 100}%"></i></span>
      <small>${MONTHS_S[+x.m.slice(5) - 1]}</small></button>`).join('')}</div>
  </section>`;
}

/* ---------- sheets ---------- */
function openEntry(x){
  const seg = (name, opts, cur) => `<div class="quick hb-target">${opts.map(([k, l]) => `<label><input type="radio" name="${name}" value="${k}" ${cur === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  const note = `<input type="text" name="note" class="title-in" placeholder="${x.kind === 'save' ? 'Note (optional)' : 'What was it?'}" maxlength="80" value="${esc(x.note || '')}">`;
  const nums = extra => `<div class="nums n2"><label>Amount<input type="number" name="amt" min="0" step="any" value="${Math.abs(x.amt)}" required></label><label>Day<input type="date" name="date" value="${x.date}" required></label>${extra}</div>`;
  const body = x.kind === 'save'
    ? `${seg('dir', [['in', 'Put in'], ['out', 'Taken out']], x.amt < 0 ? 'out' : 'in')}${note}${nums(`<label>Goal<select name="goal" class="sel">${BG.data.goals.map(g => `<option value="${g.id}" ${g.id === x.goal ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>`)}`
    : `${seg('kind', [['out', 'Spent'], ['in', 'Earned']], x.kind)}${note}${nums(`<label>Category<select name="cat" class="sel">${mnCatOpts(x.kind, x.cat)}</select></label>`)}`;
  openSheet(`<h2>Edit</h2>${body}${sheetActions(true)}`, f => {
    const amt = +f.amt.value; if (!(amt > 0)) { toast('Type an amount'); return false; }
    Object.assign(x, {amt, date:f.date.value || x.date, note:f.note.value.trim()});
    if (x.kind === 'save') Object.assign(x, {amt:f.dir.value === 'out' ? -amt : amt, goal:f.goal.value});
    else Object.assign(x, {kind:f.kind.value, cat:f.cat.value});
    saveBudget(); MODS.budget.render(); toast('Saved');
  });
  const form = $('mdForm');
  form.onchange = e => { if (e.target.name === 'kind') { form.elements.cat.innerHTML = mnCatOpts(e.target.value, guessCat(form.elements.note.value, e.target.value)); } };
  form.querySelector('[data-sheet=delete]').addEventListener('click', () => { closeSheet(); mnDel(x.id); });
}
function mnDel(id){
  const i = BG.data.entries.findIndex(x => x.id === id); if (i < 0) return;
  const [gone] = BG.data.entries.splice(i, 1);
  saveBudget(); MODS.budget.render();
  toast('Deleted', [['Undo', () => { BG.data.entries.splice(i, 0, gone); saveBudget(); MODS.budget.render(); }]]);
}
function openGoal(g){
  const v = g || {name:'', target:'', due:'', c:BG.data.goals.length % GOAL_SLOTS};
  openSheet(`<h2>${g ? 'Edit goal' : 'New goal'}</h2>
    <input type="text" name="name" class="title-in" placeholder="What for? (Laptop, Trip, Safety net…)" maxlength="40" required value="${esc(v.name)}">
    <div class="nums n2"><label>Target<input type="text" name="target" inputmode="decimal" value="${v.target || ''}" placeholder="optional, e.g. 120k"></label>
      <label>By (month)<input type="month" name="due" value="${v.due || ''}"></label></div>
    <div class="field-lbl">Colour</div>
    <div class="swatches">${Array.from({length:GOAL_SLOTS}, (_, i) => `<label class="mg mg-${i}" style="--c:var(--g)"><input type="radio" name="c" value="${i}" ${i === v.c ? 'checked' : ''}></label>`).join('')}</div>
    ${g && goalSaved(g) ? `<p class="field-note">Deleting it gives ${money(goalSaved(g))} back to free money.</p>` : ''}
    ${sheetActions(!!g)}`, f => {
      const n = {name:f.name.value.trim(), target:mnAmt(f.target.value) || 0, due:f.due.value, c:+f.c.value};
      if (!n.name) return false;
      if (g) Object.assign(g, n); else BG.data.goals.push({id:uid('goal'), ...n});
      saveBudget(); MODS.budget.render();
    });
  $('mdForm').querySelector('[data-sheet=delete]')?.addEventListener('click', () => {
    const snap = structuredClone(BG.data);
    BG.data.goals = BG.data.goals.filter(x => x !== g); BG.data.entries = BG.data.entries.filter(e => !(e.kind === 'save' && e.goal === g.id));
    saveBudget(); closeSheet(); MODS.budget.render();
    toast(`Goal "${esc(g.name)}" deleted`, [['Undo', () => { BG.data = snap; saveBudget(); MODS.budget.render(); }]]);
  });
}
function openGoalMove(g, out){
  const saved = goalSaved(g), free = freeMoney();
  openSheet(`<h2>${out ? 'Take out of' : 'Put money in'} ${esc(g.name)}</h2>
    <div class="nums n2"><label>Amount<input type="text" name="amt" inputmode="decimal" required placeholder="${out ? short(saved) + ' max' : 'e.g. 5000'}"></label><label>Day<input type="date" name="date" value="${todayISO()}"></label></div>
    <p class="field-note">${out ? `${money(saved)} is in this goal. Taking money out gives it back to free money.` : `You have ${money(free)} of free money. Money you put in stays yours, it just stops counting as free.`}</p>
    ${sheetActions(false)}`, f => {
      let amt = mnAmt(f.amt.value); if (!(amt > 0)) { toast('Type an amount'); return false; }
      if (out) amt = -Math.min(amt, saved);
      MODS.budget.add({kind:'save', amt, goal:g.id}, f.date.value || todayISO());
    });
}
function openFix(){
  const free = freeMoney();
  openSheet(`<h2>Fix free money</h2>
    <div class="nums n2"><label>Fukurō thinks you have<input type="text" value="${money(free)}" disabled></label><label>You really have<input type="text" name="real" inputmode="decimal" placeholder="${Math.round(free)}" required></label></div>
    <p class="field-note">Count cash and card together, without the money in your goals. This only corrects the balance, it doesn't count as spending.</p>
    ${sheetActions(false)}`, f => {
      const real = mnAmt(f.real.value.replace(/\s/g, '')); if (f.real.value.trim() === '' || isNaN(real)) return false;
      BG.data.start += real - free; BG.data.setup = true; saveBudget(); MODS.budget.render(); toast(`Free money set to ${money(real)}`);
    });
}
function openCap(){
  openSheet(`<h2>Monthly cap</h2>
    <div class="nums n2"><label>Most I want to spend a month<input type="text" name="cap" inputmode="decimal" value="${CFG.budget || ''}" placeholder="e.g. 20000 · empty = no cap"></label></div>
    <p class="field-note">${mnUsual(todayISO().slice(0, 7), 'out') ? `You usually spend about ${money(mnUsual(todayISO().slice(0, 7), 'out'))} a month. ` : ''}You get a heads-up at 80% and when you go over (Settings > Money).</p>
    ${sheetActions(false)}`, f => { CFG.budget = mnAmt(f.cap.value.replace(/\s/g, '')) || 0; saveCfg(); MODS.budget.render(); });
}

/* ---------- events ---------- */
const MNV = $('v-budget');
MNV.addEventListener('click', e => {
  const k = e.target.closest('[data-mnk]');
  if (k) { BG.kind = k.dataset.mnk; BG.catSet = false; MODS.budget.render(); return $('mnLog').elements.t.focus(); }
  const mo = e.target.closest('[data-mnm]'); if (mo) { BG.month = mo.dataset.mnm; return MODS.budget.render(); }
  const b = e.target.closest('[data-mn]');
  if (!b) {
    const c = e.target.closest('[data-mncat]'); if (c) { BG.cat = BG.cat === c.dataset.mncat ? null : c.dataset.mncat; return MODS.budget.render(); }
    const row = e.target.closest('.mn-row'); if (row) openEntry(BG.data.entries.find(z => z.id === row.dataset.id));
    return;
  }
  const goal = BG.data.goals.find(g => g.id === b.closest('[data-goal]')?.dataset.goal);
  switch (b.dataset.mn) {
    case 'prev': BG.month = shiftMonth(BG.month, -1); MODS.budget.render(); break;
    case 'next': BG.month = shiftMonth(BG.month, 1); MODS.budget.render(); break;
    case 'now': BG.month = todayISO().slice(0, 7); MODS.budget.render(); break;
    case 'allcats': BG.cat = null; MODS.budget.render(); break;
    case 'skipsetup': BG.data.setup = true; saveBudget(); MODS.budget.render(); break;
    case 'fix': openFix(); break;
    case 'cap': openCap(); break;
    case 'morepay': BG.kind = 'in'; BG.catSet = false; MODS.budget.render(); $('mnLog').elements.t.focus(); break;
    case 'again': { const x = BG.data.entries.find(z => z.id === b.dataset.id); if (x) MODS.budget.add({kind:'out', amt:x.amt, note:x.note, cat:x.cat}); break; }
    case 'del': mnDel(b.closest('[data-id]').dataset.id); break;
    case 'newgoal': openGoal(null); break;
    case 'editgoal': openGoal(goal); break;
    case 'goalin': openGoalMove(goal, false); break;
    case 'goalout': openGoalMove(goal, true); break;
  }
});
MNV.addEventListener('input', e => {
  const f = e.target.closest('#mnLog'); if (!f) return;
  if (e.target.name === 'cat') { BG.catSet = true; return; }
  if (e.target.name !== 't') return;
  const p = mnParse(e.target.value), kind = p?.kind || BG.kind;
  if (p?.kind && p.kind !== BG.kind) { BG.kind = p.kind; f.className = 'mn-log k-' + kind; f.querySelectorAll('[data-mnk]').forEach(x => x.classList.toggle('on', x.dataset.mnk === kind)); f.elements.cat.innerHTML = mnCatOpts(kind, ''); BG.catSet = false; }
  if (!BG.catSet) f.elements.cat.value = guessCat(p ? p.note : e.target.value, kind);
});
MNV.addEventListener('change', e => { if (e.target.name === 'cat' && e.target.closest('#mnLog')) BG.catSet = true; });
MNV.addEventListener('submit', e => {
  const f = e.target.elements;
  if (e.target.id === 'mnLog') {
    e.preventDefault();
    const p = mnParse(f.t.value);
    if (!p) return toast('Start with the amount, like "300 lunch"');
    const kind = p.kind || BG.kind;
    MODS.budget.add({kind, amt:p.amt, note:p.note, cat:BG.catSet ? f.cat.value : guessCat(p.note, kind)}, f.date.value || todayISO());
    BG.catSet = false; $('mnLog').elements.t.focus();
  } else if (e.target.id === 'mnPay') {
    e.preventDefault();
    const amt = mnAmt(f.amt.value.replace(/\s/g, '')); if (!(amt > 0)) return toast('Type an amount');
    const ym = BG.month, date = ym === todayISO().slice(0, 7) ? todayISO() : ym + '-01';
    MODS.budget.add({kind:'in', amt, note:'Pay', cat:'salary'}, date);
  } else if (e.target.id === 'mnSetup') {
    e.preventDefault();
    const real = mnAmt(f.amt.value.replace(/\s/g, '')); if (isNaN(real) || f.amt.value.trim() === '') return toast('Type an amount');
    BG.data.start += real - freeMoney(); BG.data.setup = true; saveBudget(); MODS.budget.render();
    toast(`Free money set to ${money(real)}`);
  }
});
// hover details for the category bars and the months chart
MNV.addEventListener('pointerover', e => {
  const t = e.target.closest('[data-tip]'), tip = $('mnTip') || document.body.appendChild(Object.assign(document.createElement('div'), {id:'mnTip'}));
  if (!t) return tip.classList.remove('show');
  tip.innerHTML = t.dataset.tip; tip.classList.add('show');
  const r = t.getBoundingClientRect(), w = tip.offsetWidth;
  tip.style.left = Math.min(innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2)) + 'px';
  tip.style.top = (r.top - tip.offsetHeight - 8 < 8 ? r.bottom + 8 : r.top - tip.offsetHeight - 8) + 'px';
});
MNV.addEventListener('pointerleave', () => $('mnTip')?.classList.remove('show'));
