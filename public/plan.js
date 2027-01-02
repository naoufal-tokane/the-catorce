// The plan as sessions: reading it, and the editor to create, change, move and delete sessions.
// Loaded before the main script in index.html and uses its helpers (S, cur, metricFields, ctName...).
// A session is { id, time: 'HH:MM', name, ck, tasks: [{ i, t }] }. id and i never change, so results stay with their
// exercise. An exercise is still one line of text ("Bench press 4x6-8 @RPE8"), which the rest of the app reads.

// ---- Reading the plan
const sessionsOf = n => dayData(n).sessions || [];
const sessionOf = (n, s) => sessionsOf(n).find(x => x.id === s);
function taskText(n, s, i) { const x = sessionOf(n, s), t = x && x.tasks.find(q => q.i === i); return t ? stripTag(t.t) : ''; }
const allTasks = n => sessionsOf(n).flatMap(s => visibleTasks(n, s.id).map(x => ({ s: s.id, i: x.i, t: x.t })));
const sessNum = s => s === 'am' ? 1 : s === 'pm' ? 2 : +s.slice(1);
// A day is named after its sessions; "Rest" only counts when nothing else is on.
const dayTitle = l => (l.filter(s => !/^rest$/i.test(s.name)).map(s => s.name).join(' + ') || 'Rest').slice(0, 200);
const byTime = (a, b) => a.time.localeCompare(b.time);

// Days that were never edited still hold Morning / Evening lists: read them as one or two sessions.
function oldSessions(d) {
  const am = parseTasks(d.am_tasks), pm = parseTasks(d.pm_tasks), title = d.title || '';
  const cut = title.indexOf(' + '), two = am.length && pm.length && cut > 0;
  const make = (id, list, name, fallback) => {
    const at = list.map(t => String(t).match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/)).find(Boolean);
    return { id, time: at ? at[1].padStart(2, '0') + ':' + at[2] : fallback, name: name || (id === 'am' ? 'Morning' : 'Evening'), ck: title,
      tasks: list.map((t, i) => ({ i, t: metricFields(stripTag(t)).length ? String(t) : String(t).replace(/\s*\b([01]?\d|2[0-3]):[0-5]\d\b/, '').trim() || String(t) })) };
  };
  const out = [];
  if (am.length) out.push(make('am', am, two ? title.slice(0, cut) : title, '09:00'));
  if (pm.length) out.push(make('pm', pm, two ? title.slice(cut + 3) : title, '18:30'));
  return out.sort(byTime);
}
// S.plan is the plan for every cycle from now on. S.days is what this cycle follows: days that had passed when the
// plan was edited keep what they were.
function setupPlan() {
  const raw = S.days || [];
  S.plan = {};
  if (!raw.length) return;
  for (let n = 1; n <= 14; n++) {
    const d = raw.find(x => x.day_num === n);
    S.plan[n] = d ? { title: d.title || '', sessions: Array.isArray(d.sessions) ? d.sessions.slice().sort(byTime) : oldSessions(d) } : { title: 'Rest', sessions: [] };
  }
  applyPlan();
}
function applyPlan() {
  S.days = [];
  for (let n = 1; n <= 14; n++) {
    const p = (S.kept || []).find(x => x.day_num === n) || S.plan[n];
    S.days.push({ day_num: n, week: n > 7 ? 2 : 1, title: p.title, sessions: p.sessions, is_rest: !p.sessions.length || /^rest$/i.test(p.title) });
  }
}

// ---- Loading, no connection, and accounts without a plan. Returns true while the normal screens stay hidden.
function gate() {
  const ready = S.loaded && S.days.length > 0, el = $('welcomeScreen');
  document.querySelector('.nav').style.display = ready ? '' : 'none';
  el.classList.toggle('active', !ready);
  if (ready) return false;
  ['today', 'plan', 'summary'].forEach(x => $(x).classList.remove('active'));
  const box = (h, p, b) => '<div class="gate"><img src="/logo.svg" alt="" width="72" height="72">' + (h ? '<h2>' + h + '</h2>' : '') + '<p>' + p + '</p>' + (b ? '<button type="button" class="mainbtn">' + b + '</button>' : '') + '</div>';
  if (S.failed) {
    el.innerHTML = box('No connection', 'Your plan and results are safe. Check your signal and try again.', 'Try again');
    el.querySelector('button').onclick = () => { S.failed = false; gate(); init(); };
  } else if (!S.loaded) el.innerHTML = box('', 'Loading your plan\u2026');
  else {
    const who = S.user && S.user.first_name ? ', ' + esc(S.user.first_name) : '';
    el.innerHTML = box('Welcome' + who, 'Your plan is 14 days that repeat. Put your first session on a day, and add the rest whenever you like.', 'Build my plan');
    el.querySelector('button').onclick = () => { for (let n = 1; n <= 14; n++) S.plan[n] = { title: 'Rest', sessions: [] }; applyPlan(); goDay(todayDay); showTab('today'); openEditor(todayDay); };
    el.querySelector('.gate').insertAdjacentHTML('beforeend', '<button type="button" class="tlink">Log out</button>');
    el.querySelector('.tlink').onclick = logout;
  }
  return true;
}

// ---- An exercise as fields, and back to its line of text
const KINDS = { kg: ['Weight and reps', ['weight_kg'], '(log weight)'], reps: ['Only reps', ['reps'], '(log reps)'], time: ['Time', ['time_s'], '(log time)'], km: ['Distance', ['distance_km'], '(log distance)'], tick: ['Nothing, just tick', [], '(no log)'],
  // Only offered when an exercise already uses them.
  both: ['Weight and best reps', ['weight_kg', 'reps'], '(log weight and reps)'], wt: ['Only weight', ['weight_kg'], '(log weight)'], mix: ['Weight and time', ['weight_kg', 'time_s'], '(log weight and time)'] };
const hasSets = k => k === 'kg' || k === 'reps' || k === 'both';
function readEx(t) {
  const when = taskTag(t), s = stripTag(t), p = setPlan(s), fs = metricFields(s), has = f => fs.includes(f);
  if (p) {
    const side = s.match(/\/(leg|arm|side)\b/i), rpe = s.match(/@\s*rpe\s*(\d+)/i);
    return { when, name: setName(s), kind: p.kg ? (has('reps') ? 'both' : 'kg') : 'reps', n: p.n, a: p.lo || 0, b: p.hi || p.lo || 0, side: side ? side[1].toLowerCase() : '', rpe: rpe ? +rpe[1] : 0 };
  }
  return { when, name: ctName(s), kind: has('weight_kg') ? (has('time_s') ? 'mix' : 'wt') : has('time_s') ? 'time' : has('distance_km') ? 'km' : 'tick', n: 3, a: 8, b: 10, side: '', rpe: 0 };
}
function writeEx(x) {
  let t = x.name.trim();
  if (hasSets(x.kind)) t += x.a ? ' ' + x.n + 'x' + x.a + (x.b > x.a ? '-' + x.b : '') : ' ' + x.n + ' sets';
  if (hasSets(x.kind) && x.side) t += '/' + x.side;
  if (hasSets(x.kind) && x.rpe) t += ' @RPE' + x.rpe;
  const k = KINDS[x.kind], same = l => l.length === k[1].length && l.every(f => k[1].includes(f));
  if (!same(metricFields(t)) || (hasSets(x.kind) && !setPlan(t))) t += ' ' + k[2];
  return (x.when === 'match' ? 'Match: ' : x.when === 'nomatch' ? 'No match: ' : '') + t;
}
function exSub(t) {
  const x = readEx(t);
  return (x.when ? (x.when === 'match' ? 'If you play. ' : 'If you don\u2019t play. ') : '') + (hasSets(x.kind) ? setTarget(stripTag(t), setPlan(stripTag(t))) + (x.kind === 'reps' ? ', only reps' : '') : x.kind === 'tick' ? 'Just tick it' : 'Write down: ' + KINDS[x.kind][0].toLowerCase());
}
// Names to choose from: the plan first (with its sets), then anything ever logged.
function knownExercises() {
  const seen = {}, out = [];
  const add = (name, x) => { const k = metricKey(name); if (k && !seen[k]) { seen[k] = 1; out.push({ name, x }); } };
  Object.values(S.plan).forEach(d => d.sessions.forEach(s => s.tasks.forEach(q => { if (!REPEAT.test(stripTag(q.t))) { const x = readEx(q.t); add(x.name, x); } })));
  (S.records || []).forEach(r => { if (!isCircuitKey(r.task_label)) add(upFirst(r.task_label), null); });
  return out;
}

// ---- Editor
const REPEAT = /^\s*repeat\s+circuit/i;
let ED = null; // { n: day it is on (null = new), id, to, name, time, tasks, circuit, match, page, x, xi, ... }
const passed = n => n <= finishedDays;
const dayWords = n => (S.cycle ? WEEKDAYS[dayDate(n).getDay()] : 'Day ' + n) + ', week ' + (n > 7 ? 2 : 1);
function openEditor(n, id) {
  const s = id ? S.plan[n].sessions.find(x => x.id === id) : null;
  if (id && !s) { toast('Already changed for the next cycles'); return; }
  const tasks = s ? s.tasks.map(x => ({ ...x })) : [], r = tasks.findIndex(x => REPEAT.test(stripTag(x.t))), info = r >= 0 ? circuitInfo(tasks.map(x => ({ i: x.i, t: stripTag(x.t) }))) : null;
  // The "Repeat circuit" line becomes the circuit switch; "after" remembers how many exercises follow it.
  const circuit = { on: r >= 0, n: info ? info.rounds : 3, rest: info ? info.rest : 60, i: r >= 0 ? tasks[r].i : null, t: r >= 0 ? tasks[r].t : '', after: r >= 0 ? tasks.length - 1 - r : 0 };
  if (r >= 0) tasks.splice(r, 1);
  ED = { n: s ? n : null, id: s ? s.id : null, to: n, name: s ? s.name : '', time: s ? s.time : '18:30', ck: s ? s.ck : undefined, tasks, circuit, match: tasks.some(x => taskTag(x.t)), page: s ? 'session' : 'what', days: false, more: false, ask: false, dirty: false, err: '' };
  const el = document.createElement('div');
  el.id = 'editor'; el.className = 'sscreen ed'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', s ? 'Edit session' : 'New session');
  el.onclick = edClick; el.oninput = edInput; el.onkeydown = edKey; el.onpointerdown = edDrag;
  document.body.appendChild(el);
  document.body.style.overflow = 'hidden';
  edDraw(true);
}
function closeEditor() {
  const el = $('editor');
  if (el) el.remove();
  ED = null; document.body.style.overflow = '';
}
const edBtn = (a, cls, txt, k, attrs) => '<button type="button" data-e="' + a + '"' + (k != null ? ' data-k="' + k + '"' : '') + ' class="' + cls + '"' + (attrs || '') + '>' + txt + '</button>';
const edStep = (txt, v, a, what) => '<div class="sline2"><span>' + txt + '</span>' + edBtn(a + '-', 'sround', '\u2212', null, ' aria-label="Less, ' + what + '"') + '<b>' + v + '</b>' + edBtn(a + '+', 'sround', '+', null, ' aria-label="More, ' + what + '"') + '</div>';
const edSwitch = (txt, sub, on, a) => edBtn(a, 'eswitch' + (on ? ' on' : ''), '<span>' + txt + (sub ? '<small>' + sub + '</small>' : '') + '</span><i></i>', null, ' role="switch" aria-checked="' + on + '"');
function edDraw(top) {
  const el = $('editor'), old = el.querySelector('.escroll'), y = old && !top ? old.scrollTop : 0;
  el.innerHTML = '<div class="sin">' + ({ session: edSession, what: edWhat, copy: edCopy, when: edWhen, pick: edPick, ex: edExercise })[ED.page]() + '</div>';
  el.querySelector('.escroll').scrollTop = y;
  if (top) { const f = el.querySelector('[data-focus]'); if (f) f.focus({ preventScroll: true }); }
}
function edSession() {
  const c = ED.circuit, isNew = ED.n == null;
  const more = ED.more || c.on || ED.match, note = passed(ED.to) || (!isNew && passed(ED.n)) ? 'That day has passed in this cycle, so this starts next cycle' : isNew ? 'Repeats on this day in every cycle' : 'Changes this day in every cycle from now on';
  return (isNew ? edTop(esc(ED.name)) + '<div class="escroll">' : '<div class="topline">' + edBtn('cancel', 'tlink', 'Cancel') + edBtn('ask', 'tlink bad', 'Delete') + '</div><div class="escroll">'
    + '<input class="ename" data-f="name" aria-label="Session name" placeholder="Session name" maxlength="60" autocomplete="off" enterkeyhint="done" value="' + esc(ED.name) + '"' + '>' + (ED.err ? '<p class="eerr" role="alert">' + ED.err + '</p>' : '')
    + '<label class="erow"><span>Starts at</span><input type="time" data-f="time" value="' + ED.time + '" required></label>'
    + edBtn('days', 'erow', '<span>Day</span><b>' + dayWords(ED.to) + '</b>', null, ' aria-expanded="' + ED.days + '"') + (ED.days ? edDays() : ''))
    + '<h3 class="sh3">' + (ED.tasks.length ? ED.tasks.length + (ED.tasks.length === 1 ? ' exercise' : ' exercises') : 'Exercises') + '</h3><div class="elist">'
    + ED.tasks.map((x, k) => '<div class="eitem" data-k="' + k + '">' + edBtn('edit', 'emain', '<span>' + esc(readEx(x.t).name) + '<small>' + esc(exSub(x.t)) + '</small></span>', k) + (ED.tasks.length > 1 ? '<button type="button" class="ehandle" data-k="' + k + '" aria-label="Move ' + esc(readEx(x.t).name) + '. Use the up and down arrow keys"><svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M4 8h14M4 14h14"/></svg></button>' : '') + '</div>').join('')
    + '</div>' + edBtn('add', 'eadd', '+ Add exercise') + (ED.tasks.length ? '' : '<p class="snote">Leave it empty for a session you only tick, like team training.</p>')
    + (more ? '<div class="eextra">' + (ED.tasks.length > 1 || c.on ? edSwitch('Do it as a circuit', 'All exercises in a row, then rest and repeat', c.on, 'circuit') + (c.on ? edStep('Rounds', c.n, 'cn', 'rounds') + edStep('Rest between rounds', fmt(c.rest), 'cr', 'rest') : '') : '')
    + edSwitch('Match day', 'Ask if you\u2019re playing, with exercises for each answer', ED.match, 'match') + '</div>' : edBtn('more', 'tlink quiet', 'More options')) + '</div>'
    + (ED.ask ? '<div class="eask"><b>Delete ' + esc(ED.name || 'this session') + ' from every cycle from now on?</b><p>Your past results and records stay.</p><div>' + edBtn('ask', 'mainbtn calm', 'Keep it') + edBtn('delete', 'mainbtn red', 'Delete') + '</div></div>'
      : '<p class="enote">' + note + '</p>' + edBtn('save', 'mainbtn', ED.busy ? 'Saving\u2026' : 'Save session', null, ED.busy ? ' disabled' : ''));
}
// A new session in short steps: what it is, when it is, and its exercises if it has any.
// [key, title, text, name, exercises, ask for exercises after "when"]
const WHAT = [['gym', 'Gym', 'Sets, reps and weights', 'Gym', [], true], ['run', 'Run', 'Write down the distance', 'Run', ['Run (log distance)'], false], ['team', 'Team training', 'Just tick it when done', 'Team training', [], false], ['match', 'Match', 'Asks on the day if you\u2019re playing', 'Match', ['Match: Match', 'No match: Training instead'], false], ['other', 'Something else', 'Choose the name and exercises', '', [], true], ['copy', 'Copy one of my sessions', 'With all its exercises']];
const edChoice = (a, k, name, sub) => edBtn(a, 'echoice', '<span><b>' + esc(name) + '</b><small>' + esc(sub) + '</small></span>' + CHEVRON, esc(k));
const edTop = t => '<div class="topline">' + edBtn('back', 'iback', BACK, null, ' aria-label="Back"') + '</div><h1 class="ttl">' + t + '</h1>';
const copyable = () => { const o = {}; Object.values(S.plan).forEach(d => d.sessions.forEach(s => { if (s.tasks.length && !/^rest$/i.test(s.name)) o[s.name] = o[s.name] || s; })); return Object.values(o); };
function edWhat() {
  return edTop('What do you want to add?') + '<div class="escroll echoices">' + WHAT.filter(z => z[0] !== 'copy' || copyable().length).map(z => edChoice('what', z[0], z[1], z[2])).join('') + '</div>';
}
function edCopy() {
  return edTop('Which one?') + '<div class="escroll echoices">' + copyable().map(s => { const k = s.tasks.filter(x => !REPEAT.test(stripTag(x.t))).length; return edChoice('copy', s.name, s.name, k + (k === 1 ? ' exercise' : ' exercises')); }).join('') + '</div>';
}
const edDays = () => '<div class="dstrip two">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(i => dayCell(i, i === ED.to, 'data-e="day" data-k="' + i + '"')).join('') + '</div>';
function edWhen() {
  return edTop('When is it?') + '<div class="escroll"><label class="efield"><span>Name</span><input data-f="name" maxlength="60" autocomplete="off" enterkeyhint="done" value="' + esc(ED.name) + '"></label>' + (ED.err ? '<p class="eerr" role="alert">' + ED.err + '</p>' : '')
    + '<p class="elabel">Day</p>' + edDays() + '<label class="erow"><span>Starts at</span><input type="time" data-f="time" value="' + ED.time + '" required></label></div><p class="enote">' + (passed(ED.to) ? 'That day has passed in this cycle, so this starts next cycle' : 'It repeats on this day every two weeks') + '</p>'
    + (ED.fill ? edBtn('next', 'mainbtn', 'Next: exercises') : edBtn('save', 'mainbtn', ED.busy ? 'Saving\u2026' : 'Save session', null, ED.busy ? ' disabled' : ''));
}
// Step 1 of a new exercise: its name, from the ones you know or a new one.
function edPickRows() {
  const q = ED.find.trim(), k = q.toLowerCase(), used = ED.tasks.map(x => metricKey(readEx(x.t).name));
  const all = ED.known.filter(x => !k || x.name.toLowerCase().includes(k)).sort((a, b) => k ? (b.name.toLowerCase().startsWith(k) ? 1 : 0) - (a.name.toLowerCase().startsWith(k) ? 1 : 0) : 0).filter(x => !used.includes(metricKey(x.name)));
  const exact = all.some(x => x.name.toLowerCase() === k);
  return (q && !exact ? edBtn('newname', 'emain eadd', '<span>Add \u201c' + esc(q) + '\u201d</span>') : '') + all.slice(0, 30).map(x => edBtn('known', 'emain', '<span>' + esc(x.name) + (x.x ? '<small>' + esc(exSub(writeEx({ ...x.x, when: null }))) + '</small>' : '') + '</span>', esc(x.name))).join('');
}
function edPick() {
  return '<div class="topline">' + edBtn('back', 'tlink', 'Cancel') + '</div><input class="sfind" type="search" data-f="find" data-focus="1" aria-label="Exercise name" placeholder="Exercise name" maxlength="80" autocomplete="off" enterkeyhint="done" value="' + esc(ED.find) + '"><div class="escroll" id="edRows">' + edPickRows() + '</div>';
}
function edExercise() {
  const x = ED.x, kinds = ['kg', 'reps', 'time', 'km', 'tick'];
  if (!kinds.includes(x.kind)) kinds.push(x.kind);
  const when = [['', 'Always'], ['match', 'If I play'], ['nomatch', 'If not']];
  return '<div class="topline">' + edBtn('back', 'tlink', 'Cancel') + (ED.xi >= 0 ? edBtn('remove', 'tlink bad', 'Remove') : '') + '</div><div class="escroll"><input class="ename" data-f="exname" aria-label="Exercise name" placeholder="Exercise name" maxlength="80" autocomplete="off" enterkeyhint="done" value="' + esc(x.name) + '">' + (ED.err ? '<p class="eerr" role="alert">' + ED.err + '</p>' : '')
    + '<p class="elabel">What do you write down?</p><div class="ekinds">' + kinds.map(k => edBtn('kind', k === x.kind ? 'on' : '', KINDS[k][0], k, ' aria-pressed="' + (k === x.kind) + '"')).join('') + '</div>'
    + (hasSets(x.kind) ? '<div class="esteps">' + edStep('Sets', x.n, 'xn', 'sets') + edStep(x.a ? 'Reps, from' : 'Reps', x.a || 'Max', 'xa', 'lowest reps') + (x.a ? edStep('Reps, up to', x.b, 'xb', 'highest reps') : '') + '</div>' + edSwitch('Each side', 'One leg or one arm at a time', !!x.side, 'side') + edStep('Effort, RPE', x.rpe || 'Off', 'xr', 'effort') : '')
    + (ED.match ? '<p class="elabel">When do you do it?</p><div class="ekinds three">' + when.map(w => edBtn('when', w[0] === (x.when || '') ? 'on' : '', w[1], w[0], ' aria-pressed="' + (w[0] === (x.when || '')) + '"')).join('') + '</div>' : '')
    + '</div>' + edBtn('exdone', 'mainbtn', ED.xi < 0 ? 'Add to session' : 'Done');
}
function edInput(e) {
  const f = e.target.dataset.f, v = e.target.value;
  if (f === 'name') { ED.name = v; ED.dirty = true; }
  else if (f === 'time') { if (v) { ED.time = v.slice(0, 5); ED.dirty = true; } }
  else if (f === 'exname') ED.x.name = v;
  else if (f === 'find') { ED.find = v; $('edRows').innerHTML = edPickRows(); $('edRows').scrollTop = 0; }
}
function edKey(e) {
  if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); if (e.target.dataset.f === 'find') { const b = $('edRows').querySelector('button'); if (b && ED.find.trim()) b.click(); } else e.target.blur(); }
  const k = e.target.classList.contains('ehandle') ? +e.target.dataset.k : -1, d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
  if (k >= 0 && d && ED.tasks[k + d]) { e.preventDefault(); edMove(k, k + d); edDraw(); $('editor').querySelector('.ehandle[data-k="' + (k + d) + '"]').focus(); }
  if (e.key === 'Escape') edAct(ED.page === 'session' && ED.n != null ? 'cancel' : 'back');
}
function edMove(a, b) { ED.tasks.splice(b, 0, ED.tasks.splice(a, 1)[0]); ED.dirty = true; }
// Drag an exercise by its handle; the others make room while it moves.
function edDrag(e) {
  const h = e.target.closest('.ehandle');
  if (!h) return;
  e.preventDefault();
  const item = h.closest('.eitem'), list = item.parentNode, from = +h.dataset.k, items = [...list.children], size = item.offsetHeight, y0 = e.clientY, box = list.closest('.escroll'), s0 = box.scrollTop;
  let to = from, y = y0;
  h.setPointerCapture(e.pointerId); item.classList.add('drag');
  const paint = () => {
    const dy = y - y0 + box.scrollTop - s0;
    item.style.transform = 'translateY(' + dy + 'px)';
    to = Math.max(0, Math.min(items.length - 1, from + Math.round(dy / size)));
    items.forEach((x, k) => { if (x !== item) x.style.transform = k > from && k <= to ? 'translateY(-' + size + 'px)' : k < from && k >= to ? 'translateY(' + size + 'px)' : ''; });
  };
  const tick = setInterval(() => { const r = box.getBoundingClientRect(); if (y > r.bottom - 50) box.scrollTop += 8; else if (y < r.top + 50) box.scrollTop -= 8; else return; paint(); }, 16);
  h.onpointermove = m => { y = m.clientY; paint(); };
  h.onpointerup = h.onpointercancel = () => { clearInterval(tick); h.onpointermove = h.onpointerup = h.onpointercancel = null; if (to !== from) edMove(from, to); edDraw(); };
}
function edClick(e) { const b = e.target.closest('[data-e]'); if (b) edAct(b.dataset.e, b.dataset.k); }
function edAct(a, k) {
  const c = ED.circuit, x = ED.x, lim = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let top = false;
  if (a !== 'save' && a !== 'exdone') ED.err = '';
  if (a === 'back' && ED.page === 'what') a = 'cancel';
  if (a === 'cancel') { if (ED.busy || (ED.dirty && !confirm('Leave without saving your changes?'))) return; closeEditor(); return; }
  if (a === 'save') return edSave(false);
  if (a === 'delete') return edSave(true);
  if (a === 'ask') ED.ask = !ED.ask;
  else if (a === 'days') ED.days = !ED.days;
  else if (a === 'day') { ED.to = +k; ED.days = false; ED.dirty = true; }
  else if (a === 'more') ED.more = true;
  else if (a === 'what') {
    const z = WHAT.find(q => q[0] === k);
    if (k === 'copy') ED.page = 'copy';
    else { const c0 = { on: false, n: 3, rest: 60, i: null, t: '', after: 0 }; Object.assign(ED, { page: 'when', name: z[3], tasks: z[4].map(t => ({ i: null, t })), match: k === 'match', circuit: c0, ck: undefined, fill: z[5], dirty: true }); }
    top = true;
  }
  else if (a === 'next') { if (!ED.name.trim()) { ED.err = 'Give the session a name.'; edDraw(); return; } ED.page = 'session'; top = true; }
  else if (a === 'copy') {
    const s = Object.values(S.plan).flatMap(d => d.sessions).find(q => q.name === k && q.tasks.length), to = ED.to;
    const list = s.tasks.map((q, i) => ({ i, t: q.t })), at = list.findIndex(q => REPEAT.test(stripTag(q.t)));
    if (at >= 0) { const info = circuitInfo(list.map(q => ({ i: q.i, t: stripTag(q.t) }))) || { rounds: 3, rest: 60 }; ED.circuit = { on: true, n: info.rounds, rest: info.rest, i: at, t: list[at].t, after: list.length - 1 - at }; list.splice(at, 1); }
    Object.assign(ED, { to, page: 'when', fill: false, name: s.name, time: s.time, ck: s.ck, tasks: list, match: list.some(q => taskTag(q.t)), dirty: true });
    top = true;
  }
  else if (a === 'circuit') { c.on = !c.on; ED.dirty = true; }
  else if (a === 'cn-' || a === 'cn+') { c.n = lim(c.n + (a === 'cn+' ? 1 : -1), 1, 20); c.edited = ED.dirty = true; }
  else if (a === 'cr-' || a === 'cr+') { c.rest = lim(c.rest + (a === 'cr+' ? 15 : -15), 15, 600); c.edited = ED.dirty = true; }
  else if (a === 'match') { ED.match = !ED.match; ED.dirty = true; if (!ED.match) ED.tasks.forEach(q => { q.t = stripTag(q.t); }); }
  else if (a === 'add') { ED.page = 'pick'; ED.find = ''; ED.known = knownExercises(); ED.y = $('editor').querySelector('.escroll').scrollTop; top = true; }
  else if (a === 'edit') { ED.page = 'ex'; ED.xi = +k; ED.x = readEx(ED.tasks[+k].t); ED.x0 = JSON.stringify(ED.x); ED.y = $('editor').querySelector('.escroll').scrollTop; top = true; }
  else if (a === 'known' || a === 'newname') {
    const q = a === 'known' ? ED.known.find(z => z.name === k) : null;
    ED.x = q && q.x ? { ...q.x, when: null } : { when: null, name: q ? q.name : upFirst(ED.find.trim()), kind: 'kg', n: 3, a: 8, b: 10, side: '', rpe: 0 };
    ED.xi = -1; ED.page = 'ex'; top = true;
  }
  else if (a === 'back') { if (ED.page === 'when' || ED.page === 'copy') { ED.page = 'what'; top = true; } else if (ED.page === 'session') { ED.page = 'when'; top = true; } else { ED.page = 'session'; return edReturn(); } }
  else if (a === 'remove') { ED.tasks.splice(ED.xi, 1); ED.dirty = true; ED.page = 'session'; return edReturn(); }
  else if (a === 'kind') x.kind = k;
  else if (a === 'when') x.when = k || null;
  else if (a === 'side') x.side = x.side ? '' : 'side';
  else if (a === 'xn-' || a === 'xn+') x.n = lim(x.n + (a === 'xn+' ? 1 : -1), 1, 10);
  else if (a === 'xa-' || a === 'xa+') { x.a = lim(x.a + (a === 'xa+' ? 1 : -1), 0, 100); x.b = Math.max(x.b, x.a); }
  else if (a === 'xb-' || a === 'xb+') { x.b = lim(x.b + (a === 'xb+' ? 1 : -1), 1, 100); x.a = Math.min(x.a, x.b); }
  else if (a === 'xr-' || a === 'xr+') x.rpe = a === 'xr+' ? (x.rpe ? Math.min(10, x.rpe + 1) : 6) : x.rpe > 6 ? x.rpe - 1 : 0;
  else if (a === 'exdone') {
    if (!metricKey(x.name)) { ED.err = 'Give the exercise a name.'; edDraw(); return; }
    if (ED.xi < 0) { ED.tasks.push({ i: null, t: writeEx(x) }); ED.dirty = true; ED.y = 1e6; }
    else if (JSON.stringify(x) !== ED.x0) { ED.tasks[ED.xi].t = writeEx(x); ED.dirty = true; }
    ED.page = 'session'; return edReturn();
  }
  else return;
  const key = a + '|' + (k || '');
  edDraw(top);
  if (!top) { const b = [...$('editor').querySelectorAll('[data-e]')].find(q => q.dataset.e + '|' + (q.dataset.k || '') === key); if (b) b.focus({ preventScroll: true }); }
}
function edReturn() { ED.err = ''; edDraw(); $('editor').querySelector('.escroll').scrollTop = ED.y || 0; }

// Numbers already used on a day, this cycle's results included, are never given to something new.
function freeId(n) {
  const used = new Set([...S.plan[n].sessions, ...sessionsOf(n)].map(s => s.id));
  (S.task_progress || []).forEach(r => { if (r.day_num === n) used.add(r.session); });
  for (let i = 3; i < 20; i++) if (!used.has('s' + i)) return 's' + i;
  return null;
}
async function edSave(del) {
  if (ED.busy) return;
  const name = ED.name.trim(), from = ED.n, to = del ? from : ED.to;
  if (!del && !name) { ED.err = 'Give the session a name.'; edDraw(); $('editor').querySelector('[data-f=name]').focus(); return; }
  const next = {};
  if (from != null) next[from] = S.plan[from].sessions.filter(s => s.id !== ED.id);
  if (!del) {
    const id = from === to ? ED.id : freeId(to), rest = next[to] || S.plan[to].sessions.slice();
    if (!id || rest.length >= 8) { toast('That day is full'); return; }
    // Numbers only have to be new within this session; on another day it is a new session anyway.
    let top = Math.max(-1, ...ED.tasks.map(x => x.i == null ? -1 : x.i), ED.circuit.i == null ? -1 : ED.circuit.i);
    if (from === to) [S.plan[to].sessions, sessionsOf(to)].forEach(l => l.filter(s => s.id === id).forEach(s => s.tasks.forEach(x => { top = Math.max(top, x.i); })));
    if (from === to) (S.task_progress || []).forEach(r => { if (r.day_num === to && r.session === id) top = Math.max(top, r.task_index); });
    const tasks = ED.tasks.map(x => ({ i: x.i == null ? ++top : x.i, t: x.t })), c = ED.circuit;
    if (!tasks.length) tasks.push({ i: ++top, t: name });
    if (c.on) { const at = Math.max(1, tasks.length - c.after); tasks.splice(at, 0, { i: c.i == null ? ++top : c.i, t: c.t && !c.edited ? c.t : 'Repeat circuit x' + c.n + ', rest ' + c.rest + ' s' }); }
    next[to] = [...rest, { id, time: ED.time, name, ...(ED.ck ? { ck: ED.ck } : {}), tasks }].sort(byTime);
  }
  // Days that have passed keep, for this cycle, the plan they had.
  const keep = Object.keys(next).map(Number).filter(n => passed(n) && !(S.kept || []).some(d => d.day_num === n)).map(n => ({ day_num: n, title: S.plan[n].title || 'Rest', sessions: S.plan[n].sessions }));
  ED.busy = true; edDraw();
  let ok = false;
  try { const r = await fetch('/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ days: Object.keys(next).map(n => ({ day_num: +n, sessions: next[n] })), keep }) }); ok = r.ok; } catch (e) {}
  if (!ok) { ED.busy = false; edDraw(); toast('Not saved. Check your connection and try again'); return; }
  S.kept = (S.kept || []).concat(keep);
  Object.keys(next).forEach(n => { S.plan[n] = { title: dayTitle(next[n]), sessions: next[n] }; });
  applyPlan(); closeEditor();
  if (from !== to) { cur = to; openSess = null; }
  renderToday(); if ($('plan').classList.contains('active')) renderPlan();
  toast(del ? 'Session deleted' : 'Session saved');
}
