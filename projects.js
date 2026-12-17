// Projects: your local git repos at a glance — branch, unsaved changes, last commit, push status.
// Open one to plan it: ideas stay on the project, tasks are to-dos tagged with it (so they show in To-dos,
// the calendar and the Overview), one note in Notebook, and a ready prompt for Claude Code.
const PJ = {list: store.get('projects', []), info: {}, skills: {}, loading: false, open: null, showDone: false};
const saveProjects = () => store.set('projects', PJ.list);
const baseName = p => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop();
const PI = {
  code:svg('<path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16"/>', 15), folder:svg('<path d="M3.5 6.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>', 15),
  gh:svg('<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>', 15),
  refresh:svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4.5V11h-6.5"/>', 15), branch:svg('<circle cx="6" cy="5.5" r="2"/><circle cx="6" cy="18.5" r="2"/><circle cx="18" cy="7" r="2"/><path d="M6 7.5v9M18 9c0 4-5 3.5-10.5 7.5"/>', 13),
  scan:svg('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>', 15),
  plan:svg('<rect x="3.5" y="4" width="5" height="16" rx="1.5"/><rect x="10.5" y="4" width="5" height="10" rx="1.5"/><rect x="17.5" y="4" width="3" height="6" rx="1"/>', 15),
  back:svg('<path d="m14.5 6-6 6 6 6"/>', 16), note:svg('<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8h5M9 12.5h6M9 16h4"/>', 15),
  claude:svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>', 14),
  right:svg('<path d="m9.5 6 6 6-6 6"/>', 14), left:svg('<path d="m14.5 6-6 6 6 6"/>', 14), up:svg('<path d="M12 19V5M6 11l6-6 6 6"/>', 14),
};
const PJ_STAGE = [['todo', 'To do'], ['doing', 'Doing']];
const pjName = id => PJ.list.find(p => p.id === id)?.name;
const pjTasks = id => TD.list.filter(t => t.proj === id);
const stageOf = t => t.stage === 'doing' ? 'doing' : 'todo';

async function loadInfo(ids){
  if (!DESK) return;
  PJ.loading = true;
  await Promise.all((ids || PJ.list.map(p => p.id)).map(async id => {
    const p = PJ.list.find(x => x.id === id); if (!p) return;
    [PJ.info[id], PJ.skills[id]] = await Promise.all([desk.gitInfo(p.path), desk.skillsFor ? desk.skillsFor(p.path) : []]);
  }));
  PJ.loading = false;
  if (window.VIEW === 'projects') MODS.projects.render(true);
}

const skillChips = p => (PJ.skills[p.id] || []).map(s => `<span class="pj-chip sk" title="Claude Code skill for this project">/${esc(s)}</span>`).join('');
function gitChips(i){
  const sync = i.ahead == null ? '<span class="pj-chip">No upstream</span>'
    : i.ahead || i.behind ? `<span class="pj-chip warn">${i.ahead ? `${i.ahead} to push` : ''}${i.ahead && i.behind ? ' · ' : ''}${i.behind ? `${i.behind} to pull` : ''}</span>` : '<span class="pj-chip ok">In sync</span>';
  return `<span class="pj-chip br">${PI.branch}${esc(i.branch)}</span>
    ${i.changes ? `<span class="pj-chip warn">${i.changes} uncommitted</span>` : '<span class="pj-chip ok">Clean</span>'}${sync}`;
}
function planLine(p){
  const open = pjTasks(p.id).filter(t => !t.done), doing = open.filter(t => stageOf(t) === 'doing').length;
  const next = open.filter(t => t.due).sort((a, b) => a.due.localeCompare(b.due))[0], ideas = (p.ideas || []).length;
  if (!open.length && !ideas) return '<div class="pj-plan muted">No plan yet</div>';
  return `<div class="pj-plan">${open.length} task${open.length === 1 ? '' : 's'}${doing ? ` · ${doing} doing` : ''}${ideas ? ` · ${ideas} idea${ideas === 1 ? '' : 's'}` : ''}
    ${next ? `<span class="td-tag due ${bucket(next)}">${dueLabel(next.due)}</span>` : ''}</div>`;
}

function projectCard(p){
  const i = PJ.info[p.id];
  let body;
  if (!i) body = '<p class="pj-muted">Reading git…</p>';
  else if (!i.ok) body = `<p class="pj-muted">${esc(i.error)}</p>`;
  else {
    body = `<div class="pj-chips">${gitChips(i)}${skillChips(p)}</div>
      ${i.last ? `<div class="pj-last"><span class="pj-msg">${esc(i.last.msg)}</span><small><code>${i.last.hash}</code> · ${ago(Date.parse(i.last.date))} · ${esc(i.last.author)}</small></div>` : '<p class="pj-muted">No commits yet</p>'}
      <div class="pj-week">${i.week} commit${i.week === 1 ? '' : 's'} in the last 7 days</div>`;
  }
  return `<div class="pj-card" data-id="${p.id}">
    <div class="pj-top"><b>${esc(p.name)}</b><span class="tm-tools"><button data-pj="del" aria-label="Remove">${TI.x}</button></span></div>
    <div class="pj-path" title="${esc(p.path)}">${esc(p.path)}</div>
    ${body}
    ${planLine(p)}
    <div class="pj-acts"><button class="btn primary" data-pj="plan">${PI.plan}Plan</button><button class="btn" data-pj="code">${PI.code}VS Code</button><button class="btn" data-pj="folder">${PI.folder}Folder</button>
      ${i && i.remote ? `<button class="btn" data-pj="gh">${PI.gh}GitHub</button>` : ''}</div>
  </div>`;
}

const taskRow = t => `<li class="pj-task${t.done ? ' done' : ''}" data-tid="${t.id}">
    <button class="td-check" data-pt="toggle" aria-label="Done">${tdIcon.check}</button>
    <span class="pj-tx">${esc(t.text)}${t.due && !t.done ? `<span class="td-tag due ${bucket(t)}">${dueLabel(t.due)}</span>` : ''}</span>
    <span class="pj-tools">${t.done ? '' : `<button data-pt="claude" title="Copy for Claude Code">${PI.claude}</button>
      ${stageOf(t) === 'doing' ? `<button data-pt="back" title="Back to To do">${PI.left}</button>` : `<button data-pt="start" title="Start · move to Doing">${PI.right}</button>`}`}
      <button data-pt="del" title="Delete">${tdIcon.x}</button></span></li>`;

function planHTML(p){
  const i = PJ.info[p.id], tasks = pjTasks(p.id), open = tasks.filter(t => !t.done);
  const done = tasks.filter(t => t.done).sort((a, b) => b.doneAt - a.doneAt);
  const col = (k, label) => { const l = open.filter(t => stageOf(t) === k).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || a.created - b.created);
    return `<section class="pj-col" data-col="${k}"><h3>${label}<small>${l.length}</small></h3><ul>${l.map(taskRow).join('')}</ul>
      ${k === 'todo' ? '' : l.length ? '' : '<p class="pj-hint">Move a task here when you start it</p>'}</section>`; };
  return `<div class="pg pj-pg" data-id="${p.id}">
    <header class="pg-h"><div><button class="pj-back" data-pj="back">${PI.back}Projects</button><h1>${esc(p.name)}</h1>
      <div class="pj-chips">${i && i.ok ? gitChips(i) : ''}${skillChips(p)}</div></div>
      <div class="pg-tools"><button class="btn" data-pj="note">${PI.note}Note</button><button class="btn" data-pj="code">${PI.code}VS Code</button>
        ${open.length ? `<button class="btn" data-pj="claudeall" title="All open tasks as one prompt">${PI.claude}Copy plan for Claude</button>` : ''}</div></header>
    <form class="td-add" id="pjAdd"><input name="text" placeholder="Add a task and press Enter" maxlength="200" autocomplete="off">
      <label class="td-date" title="Deadline (optional)">${tdIcon.cal}<input type="date" name="due"></label><button class="btn primary">Add</button></form>
    <div class="pj-board">
      <section class="pj-col ideas"><h3>Ideas<small>${(p.ideas || []).length}</small></h3>
        <ul>${(p.ideas || []).map(x => `<li class="pj-task idea" data-iid="${x.id}"><span class="pj-tx">${esc(x.text)}</span>
          <span class="pj-tools"><button data-pi="task" title="Make it a task">${PI.up}</button><button data-pi="del" title="Delete">${tdIcon.x}</button></span></li>`).join('')}</ul>
        <form id="pjIdea"><input name="text" placeholder="+ Idea" maxlength="200" autocomplete="off"></form></section>
      ${PJ_STAGE.map(([k, l]) => col(k, l)).join('')}
    </div>
    ${done.length ? `<div class="td-done-h"><button data-pj="showdone">${PJ.showDone ? 'Hide' : 'Show'} done (${done.length})</button></div>
      ${PJ.showDone ? `<ul class="pj-donelist">${done.map(taskRow).join('')}</ul>` : ''}` : ''}
  </div>`;
}

MODS.projects = {
  render(fromLoad){
    if (!DESK) {
      $('v-projects').innerHTML = `<div class="pg"><header class="pg-h"><div><h1>Projects</h1><p>Reads your local git repos</p></div></header>
        <p class="empty-state">Projects needs the desktop app (it reads git on your PC).</p></div>`;
      return;
    }
    const cur = PJ.list.find(p => p.id === PJ.open);
    if (cur) { $('v-projects').innerHTML = planHTML(cur); if (!fromLoad && !PJ.info[cur.id]) loadInfo([cur.id]); return; }
    PJ.open = null;
    const sorted = PJ.list.slice().sort((a, b) => (Date.parse(PJ.info[b.id]?.last?.date || 0)) - (Date.parse(PJ.info[a.id]?.last?.date || 0)));
    $('v-projects').innerHTML = `<div class="pg">
      <header class="pg-h"><div><h1>Projects</h1><p>Sorted by latest commit · read from git on this PC</p></div>
        <div class="pg-tools"><button class="btn" data-pj="refresh">${PI.refresh}Refresh</button><button class="btn" data-pj="scan">${PI.scan}Add all from a folder</button>
        <button class="btn primary" data-pj="add">${TI.plus}Add project</button></div></header>
      ${PJ.list.length ? `<div class="pj-grid">${sorted.map(projectCard).join('')}</div>`
        : '<p class="empty-state">No projects yet. "Add all from a folder" picks up every git repo inside a folder like C:\\RealProjects.</p>'}
    </div>`;
    if (!fromLoad) loadInfo();
  },
  openPlan(id){ PJ.open = id; window.VIEW === 'projects' ? MODS.projects.render() : go('projects'); },
};

function addPaths(paths){
  const fresh = paths.filter(pth => !PJ.list.some(p => p.path.toLowerCase() === pth.toLowerCase()));
  fresh.forEach(pth => PJ.list.push({id:uid('pj'), name:baseName(pth), path:pth}));
  saveProjects(); MODS.projects.render();
  toast(fresh.length ? `${fresh.length} project${fresh.length > 1 ? 's' : ''} added` : 'Already in your list');
}

// the prompt points Claude at the project's skill (or its folder) and at the plan note, instead of pasting it all
function claudePrompt(p, tasks){
  const sk = (PJ.skills[p.id] || [])[0], note = noteRel(p), root = NT.data?.root;
  const lead = sk ? `/${sk} ` : `In my project at ${p.path}: `;
  const line = t => `${t.text}${stageOf(t) === 'doing' && tasks.length > 1 ? ' (in progress)' : ''}${t.due ? ` (deadline ${dueLabel(t.due).toLowerCase() === 'overdue' ? 'passed, ' + t.due : t.due})` : ''}`;
  const body = tasks.length === 1 ? line(tasks[0]) : `Let's work on these tasks:\n${tasks.map(t => '- ' + line(t)).join('\n')}`;
  return lead + body + (note && root ? `\n\nMy notes for this project: ${root}\\${note.replace(/\//g, '\\')}` : '');
}
function noteRel(p){
  const notes = NT.data?.notes || [];
  if (p.note && notes.some(n => n.rel === p.note)) return p.note;
  const found = notes.find(n => n.folder === 'Projects' && n.title === p.name);
  return found ? found.rel : null;
}
async function openProjectNote(p){
  await loadNotes();
  let rel = noteRel(p);
  if (!rel) rel = await NFS.create('Projects', p.name, `# ${p.name}\n\n## Ideas\n\n## Decisions\n\n## Links\n`);
  if (rel !== p.note) { p.note = rel; saveProjects(); }
  await loadNotes(); MODS.notes.open(rel);
}

$('v-projects').addEventListener('submit', e => {
  e.preventDefault();
  const p = PJ.list.find(x => x.id === PJ.open); if (!p) return;
  const f = e.target.elements, text = f.text.value.trim(); if (!text) return;
  if (e.target.id === 'pjAdd') { TD.list.push({id:uid('td'), text, due:f.due.value || null, done:false, created:Date.now(), proj:p.id, stage:'todo'}); saveTodos(); }
  if (e.target.id === 'pjIdea') { (p.ideas = p.ideas || []).push({id:uid('id'), text, created:Date.now()}); saveProjects(); }
  const keep = e.target.id;
  MODS.projects.render(); $(keep)?.elements.text.focus();
});

$('v-projects').addEventListener('click', async e => {
  const pt = e.target.closest('[data-pt]'), pi = e.target.closest('[data-pi]');
  if (pt || pi) {
    const p = PJ.list.find(x => x.id === PJ.open); if (!p) return;
    if (pi) {
      const x = p.ideas.find(y => y.id === pi.closest('[data-iid]').dataset.iid), at = p.ideas.indexOf(x);
      p.ideas.splice(at, 1);
      if (pi.dataset.pi === 'task') TD.list.push({id:uid('td'), text:x.text, due:null, done:false, created:Date.now(), proj:p.id, stage:'todo'});
      saveProjects(); saveTodos(); MODS.projects.render();
      if (pi.dataset.pi === 'del') toast('Idea deleted', [['Undo', () => { p.ideas.splice(at, 0, x); saveProjects(); MODS.projects.render(); }]]);
      return;
    }
    const t = TD.list.find(x => x.id === pt.closest('[data-tid]').dataset.tid); if (!t) return;
    switch (pt.dataset.pt) {
      case 'toggle': t.done = !t.done; t.doneAt = t.done ? Date.now() : null; break;
      case 'start': t.stage = 'doing'; break;
      case 'back': t.stage = 'todo'; break;
      case 'claude': return copyText(claudePrompt(p, [t]), 'Prompt copied · paste it in T3 Code');
      case 'del': {
        const i = TD.list.indexOf(t); TD.list.splice(i, 1);
        toast('Task deleted', [['Undo', () => { TD.list.splice(i, 0, t); saveTodos(); MODS.projects.render(); }]]);
      }
    }
    saveTodos(); MODS.projects.render(); return;
  }
  const b = e.target.closest('[data-pj]'); if (!b) return;
  const p = PJ.list.find(x => x.id === b.closest('[data-id]')?.dataset.id);
  switch (b.dataset.pj) {
    case 'add': { const dir = await desk.pickFolder(); if (dir) addPaths([dir]); break; }
    case 'scan': { const dirs = await desk.scanRepos(); if (dirs.length) addPaths(dirs); else toast('No git repos found there'); break; }
    case 'refresh': PJ.info = {}; MODS.projects.render(); break;
    case 'plan': MODS.projects.openPlan(p.id); break;
    case 'back': PJ.open = null; PJ.showDone = false; MODS.projects.render(true); break;
    case 'showdone': PJ.showDone = !PJ.showDone; MODS.projects.render(true); break;
    case 'note': openProjectNote(p); break;
    case 'claudeall': copyText(claudePrompt(p, pjTasks(p.id).filter(t => !t.done).sort((a, b) => (stageOf(a) === 'doing' ? 0 : 1) - (stageOf(b) === 'doing' ? 0 : 1))), 'Plan copied · paste it in T3 Code'); break;
    case 'code': desk.openCode(p.path).then(ok => ok || toast('VS Code command not found')); break;
    case 'folder': desk.openPath(p.path); break;
    case 'gh': desk.openUrl(PJ.info[p.id].remote); break;
    case 'del': {
      const i = PJ.list.indexOf(p); PJ.list.splice(i, 1); saveProjects(); MODS.projects.render(true);
      toast(`${esc(p.name)} removed`, [['Undo', () => { PJ.list.splice(i, 0, p); saveProjects(); MODS.projects.render(); }]]);
    }
  }
});
