// Today: the week, one card per session, and the screen of one session.
// Loaded before the main script in index.html and uses its helpers (S, cur, visibleTasks, taskDone...).

let openSess = null; // id of the session on screen, null = the cards of the day

const ICON = (d, s) => '<svg width="' + (s || 20) + '" height="' + (s || 20) + '" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
const CHEVRON = ICON('M7.5 4.5L13 10l-5.5 5.5', 18), BACK = ICON('M12 4l-6 6 6 6', 22);
const isToday = n => n === todayDay && !cycleOver();

// What a session needs: its exercises (the "Repeat circuit" line is not one), how many are done, if it is a single thing
// to tick, and if it waits for the match choice.
function sessInfo(n, s) {
  const l = visibleTasks(n, s.id), done = l.filter(x => taskDone(n, s.id, x.i)).length, k = l.filter(x => !REPEAT.test(x.t)).length;
  return { l, done, k, all: l.length > 0 && done === l.length, one: l.length === 1 && !metricFields(l[0].t).length, ask: s.tasks.some(x => taskTag(x.t)) && !dayMode(n) };
}
function sessWords(q) {
  return q.ask ? 'Are you playing?' : q.all ? 'Done' : q.done ? q.done + ' of ' + q.l.length + ' done' : q.one ? 'Just tick it when done' : q.k + (q.k === 1 ? ' exercise' : ' exercises');
}
// One day button, used by Today and by the editor.
function dayCell(i, on, attr) {
  const t = S.cycle ? dayDate(i) : null, l = allTasks(i), full = l.length > 0 && l.every(x => taskDone(i, x.s, x.i));
  return '<button type="button" class="dcell' + (on ? ' on' : '') + (isToday(i) ? ' now' : '') + '" ' + attr + ' aria-pressed="' + on + '" aria-label="' + (t ? WEEKDAYS[t.getDay()] + ' ' + t.getDate() : 'Day ' + i) + (full ? ', done' : '') + '"><span>' + (t ? WEEKDAYS[t.getDay()].charAt(0) : '') + '</span><b>' + (t ? t.getDate() : i) + '</b><i class="' + (full ? 'd' : '') + '"></i></button>';
}
const weekOf = n => { const a = n > 7 ? 8 : 1; return [0, 1, 2, 3, 4, 5, 6].map(k => a + k); };

function dayHeadHTML(n) {
  const s = openSess && sessionOf(n, openSess);
  if (s) {
    const q = sessInfo(n, s);
    return '<div class="topline"><button type="button" class="iback" data-go="back" aria-label="Back to the day">' + BACK + '</button><button type="button" class="tlink" data-edit="' + s.id + '">Edit</button></div><h1 class="ttl">' + esc(s.name) + '</h1><p class="tsub">' + s.time + ', ' + sessWords(q).replace(/^Just.*/, '1 exercise').toLowerCase() + '</p>';
  }
  const t = dayDate(n), c = dayCompletion(n), st = dayState(n);
  const info = isToday(n) ? 'Today' : st === 'done' ? 'Done' : st === 'missed' ? 'Missed' : st === 'rest' ? 'Rest day' : c.done ? c.done + ' of ' + c.total + ' done' : n > todayDay ? 'Coming up' : '';
  return '<div class="topline"><h1 class="ttl">' + WEEKDAYS[t.getDay()] + ' ' + t.getDate() + '</h1><span>' + info + (isLight(cid(), n) ? ', light day' : '') + '</span></div><div class="dstrip">' + weekOf(n).map(i => dayCell(i, i === n, 'data-day="' + i + '"')).join('') + '</div>';
}
// The cards of a day. Only the next session of today has the big button.
function dayCardsHTML(n) {
  const s = openSess && sessionOf(n, openSess);
  if (s) return sessionHTML(n, s);
  const list = sessionsOf(n), next = isToday(n) ? list.find(x => { const q = sessInfo(n, x); return !q.all && !q.ask; }) : null;
  let h = list.map(x => {
    const q = sessInfo(n, x);
    return '<div class="scard' + (q.all ? ' done' : '') + '"><button type="button" class="sopen" data-open="' + x.id + '"><span><small>' + x.time + '</small><b>' + esc(x.name) + '</b><small class="' + (q.all ? 'ok' : '') + '">' + sessWords(q) + '</small></span>' + CHEVRON + '</button>'
      + (x === next ? '<button type="button" class="mainbtn" data-' + (q.one ? 'tick' : 'open') + '="' + x.id + '">' + (q.one ? 'Mark as done' : q.done ? 'Continue' : 'Start') + '</button>' : '') + '</div>';
  }).join('');
  if (!list.length) h = '<p class="restmsg">Rest day. Nothing to do.</p>';
  // A day that had passed when its plan was changed: this cycle keeps what it was, the change is listed below.
  const kept = (S.kept || []).some(x => x.day_num === n && JSON.stringify(x.sessions) !== JSON.stringify(S.plan[n].sessions));
  if (kept) h += '<h2 class="sec">From next cycle</h2>' + (S.plan[n].sessions.map(x => '<div class="scard"><button type="button" class="sopen" data-edit="' + x.id + '"><span><small>' + x.time + '</small><b>' + esc(x.name) + '</b></span><em>Edit</em></button></div>').join('') || '<p class="restmsg">Rest day</p>');
  return h + '<button type="button" class="tlink add" data-new="1">Add a session</button>';
}
function sessionHTML(n, s) {
  const l = visibleTasks(n, s.id), done = l.filter(x => taskDone(n, s.id, x.i)).length;
  if (!l.length) return '';
  return renderCard(n, s.id, l) + '<div class="sessacts">' + (done < l.length && setTasks(n, s.id).length ? '<button type="button" class="tlink" data-all="1">Mark all done</button>' : '') + (done ? '<button type="button" class="tlink" data-all="0">Reset session</button>' : '') + '</div>';
}
function goDay(n) { cur = n; openSess = null; renderToday(); window.scrollTo(0, 0); }
function goSession(id) { openSess = id; renderToday(); window.scrollTo(0, 0); }
function markSession(id, on) {
  visibleTasks(cur, id).forEach(x => { if (taskDone(cur, id, x.i) !== on) { upsertTP(cur, id, x.i, on); api('/api/task', { cycle_id: cid(), day_num: cur, session: id, task_index: x.i, done: on }).catch(() => toast('Save failed')); } });
  if (!on) (S.sets || []).filter(r => r.cycle_id === cid() && r.day_num === cur && r.session === id && r.sets.some(x => x.d)).forEach(r => { r.sets.forEach(x => { x.d = false; }); queueSets(r); });
  renderToday();
}
function todayClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.day) { const k = d.day; goDay(+k); const g = document.querySelector('#dayHead [data-day="' + k + '"]'); if (g) g.focus({ preventScroll: true }); }
  else if (d.go) { openSess = null; renderToday(); window.scrollTo(0, 0); }
  else if (d.edit) openEditor(cur, d.edit);
  else if (d.new) openEditor(cur);
  else if (d.open) goSession(d.open);
  else if (d.tick) { markSession(d.tick, true); toast('Done'); }
  else if (d.all) markSession(openSess, d.all === '1');
}

// The button at the bottom: rest countdown, or the next step of the open session.
function renderStart() {
  const el = $('startBar');
  if (!el) return;
  let label = '', go = null, calm = false;
  if (RT && RT.ex && RT.ex.cy === cid()) {
    label = 'Rest ' + fmt(restLeft());
    go = () => { const x = RT && RT.ex; if (!x) return; cur = x.n; openSess = x.s; renderToday(); openSets(x.n, x.s, x.i, x.t); };
  } else if (openSess) {
    const l = visibleTasks(cur, openSess), left = l.filter(x => !taskDone(cur, openSess, x.i)), nx = nextSetTask(cur, null, openSess), c = circuitInfo(l);
    const begun = setTasks(cur, openSess).some(x => { const r = setsRow(x.n, x.s, x.i, metricKey(x.t)); return taskDone(x.n, x.s, x.i) || (r && r.sets.some(q => q.d)); });
    if (nx) { label = (begun ? 'Continue with ' : 'Start with ') + setName(nx.t); go = () => { const q = nextSetTask(cur, null, openSess); if (q) openSets(q.n, q.s, q.i, q.t); }; }
    else if (left.length && !(c && c.stations.some(x => !taskDone(cur, openSess, x.i)))) { label = left.length === l.length ? 'Mark as done' : 'Finish session'; go = () => { markSession(openSess, true); openSess = null; renderToday(); window.scrollTo(0, 0); toast('Session done'); }; }
    else if (l.length && !left.length) { label = 'Back to the day'; calm = true; go = () => { openSess = null; renderToday(); window.scrollTo(0, 0); }; }
  }
  el.hidden = !label;
  el.classList.toggle('calm', calm);
  if (!label) return;
  if (!el.firstChild) el.innerHTML = '<button type="button"></button>';
  if (el.firstChild.textContent !== label) el.firstChild.textContent = label;
  el.firstChild.onclick = go;
}
