// Plan (the 14 days as a calendar) and Summary (progress, cycles, records).
// Loaded before the main script in index.html and uses its helpers (S, cur, dayData, computeProgress...).

const upFirst = s => s.charAt(0).toUpperCase() + s.slice(1);
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function dayDate(n) {
  const d = new Date(String(S.cycle.start_date).slice(0, 10) + 'T00:00:00');
  d.setDate(d.getDate() + n - 1);
  return d;
}

// True once all 14 days have passed and the cycle has not been finished yet.
const cycleOver = () => finishedDays >= 14;
function overHTML() {
  return cycleOver() ? '<div class="overbar"><p><b>Cycle ' + S.cycle.cycle_num + ' is over</b>Finish it to start the next one.</p><button type="button" data-over="1">Start next</button></div>' : '';
}
function renderOver() {
  const el = $('overBar');
  if (!el) return;
  el.innerHTML = S.cycle ? overHTML() : '';
  const b = el.querySelector('button');
  if (b) b.onclick = finishCycle;
}

// ---- Plan
let planDay = null;
// What a day looks like at a glance: done, part, missed, todo, rest or match (match not chosen yet).
function dayState(n) {
  const c = dayCompletion(n), d = dayData(n);
  if (hasModes(n) && !dayMode(n)) return 'match';
  if (c.total && c.done === c.total) return 'done';
  if (c.done) return 'part';
  if (d.is_rest || !c.total) return 'rest';
  return n <= finishedDays ? 'missed' : 'todo';
}
function planRow(n, s, future) {
  const l = future ? [] : visibleTasks(n, s.id), done = l.filter(x => taskDone(n, s.id, x.i)).length, k = future ? s.tasks.length : l.length, ask = !future && s.tasks.some(x => taskTag(x.t)) && !dayMode(n);
  const sub = ask ? 'Choose match or no match' : done && done === l.length ? 'Done' : done ? done + ' of ' + l.length + ' done' : k === 1 ? '1 thing to do' : k + ' things to do';
  return '<button type="button" class="prow" data-sess="' + s.id + '" aria-label="Edit ' + esc(s.time + ' ' + s.name) + '"><b>' + s.time + '</b><span>' + esc(s.name) + '<small>' + sub + '</small></span><i>Edit</i></button>';
}
function renderPlan() {
  const el = $('planView');
  if (!el || !S.cycle) return;
  if (planDay == null) planDay = todayDay;
  const n = planDay, d = dayData(n), c = dayCompletion(n), st = dayState(n), date = dayDate(n), mode = dayMode(n), kept = (S.kept || []).some(x => x.day_num === n && JSON.stringify(x.sessions) !== JSON.stringify(S.plan[n].sessions)), empty = !kept && !d.sessions.length;
  let cells = '';
  for (let i = 1; i <= 7; i++) cells += '<span class="pwd" aria-hidden="true">' + WEEKDAYS[dayDate(i).getDay()].charAt(0) + '</span>';
  for (let i = 1; i <= 14; i++) {
    const k = dayState(i), q = dayCompletion(i), t = dayDate(i), light = isLight(cid(), i);
    const words = { done: 'all done', part: q.done + ' of ' + q.total + ' done', missed: 'missed', todo: 'to do', rest: 'rest', match: 'match not chosen' }[k];
    cells += '<button type="button" class="pcell ' + k + (i === todayDay && !cycleOver() ? ' now' : '') + '" data-day="' + i + '" aria-pressed="' + (i === n) + '" aria-label="' + esc(WEEKDAYS[t.getDay()] + ' ' + t.getDate() + ', ' + (dayData(i).title || '') + ', ' + words + (light ? ', light day' : '')) + '"><span class="pring" style="--p:' + q.pct + '"><b>' + t.getDate() + '</b></span>' + (light ? '<i></i>' : '') + '</button>';
  }
  const state = st === 'match' ? 'Are you playing?' : st === 'done' ? 'All done' : st === 'part' ? c.done + ' of ' + c.total + ' done' : st === 'missed' ? 'Missed' : d.is_rest ? 'Rest day' : c.total ? c.total + (c.total === 1 ? ' thing to do' : ' things to do') : 'Nothing planned';
  el.innerHTML = '<div class="phead"><h2>Cycle ' + S.cycle.cycle_num + '</h2><span>' + (cycleOver() ? '14 days done' : 'Day ' + todayDay + ' of 14') + '</span></div>' + overHTML() + '<div class="pgrid">' + cells + '</div>'
    + '<p class="pdate">' + WEEKDAYS[date.getDay()] + ' ' + date.getDate() + ' ' + MONTHS[date.getMonth()] + (n === todayDay && !cycleOver() ? ', today' : '') + '</p><h3 class="ptitle">' + esc(d.title || WEEKDAYS[date.getDay()]) + '</h3><p class="pstate ' + st + '">' + state + (isLight(cid(), n) ? ', light day' : '') + '</p>'
    + (hasModes(n) ? '<div class="modebtns pmode"><button type="button" data-mode="match" class="' + (mode === 'match' ? 'on' : '') + '" aria-pressed="' + (mode === 'match') + '">Match</button><button type="button" data-mode="nomatch" class="' + (mode === 'nomatch' ? 'on' : '') + '" aria-pressed="' + (mode === 'nomatch') + '">No match</button></div>' : '')
    // A passed day that was edited: what this cycle did, then what it becomes.
    + '<div class="psess' + (kept ? ' was' : '') + '">' + d.sessions.map(s => planRow(n, s)).join('') + '</div>' + (kept ? '<p class="pnext">From next cycle</p><div class="psess">' + (S.plan[n].sessions.map(s => planRow(n, s, true)).join('') || '<p class="snote">No sessions, a rest day</p>') + '</div>' : '')
    + (empty ? '' : '<button type="button" class="padd" data-new="1">+ Add a session</button>')
    + '<div class="startbar' + (empty || (n === todayDay && !cycleOver()) ? '' : ' calm') + '"><button type="button" data-' + (empty ? 'new' : 'open') + '="1">' + (empty ? 'Add a session' : n === todayDay && !cycleOver() ? 'Open today' : n <= finishedDays ? 'See this day' : 'Open this day') + '</button></div>';
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.day) { planDay = +b.dataset.day; renderPlan(); const g = el.querySelector('[data-day="' + planDay + '"]'); if (g) g.focus({ preventScroll: true }); }
    else if (b.dataset.over) finishCycle();
    else if (b.dataset.mode) { setMode(planDay, b.dataset.mode); renderPlan(); }
    else if (b.dataset.new) openEditor(planDay);
    else if (b.dataset.sess) { if (b.closest('.was')) { cur = planDay; showTab('today'); renderToday(); } else openEditor(planDay, b.dataset.sess); }
    else if (b.dataset.open) { cur = planDay; showTab('today'); renderToday(); window.scrollTo(0, 0); }
  };
}

// ---- Records: the best counted result of each exercise and unit
function recordList() {
  const by = {}, units = {};
  (S.records || []).filter(r => !isLight(r.cycle_id, r.day_num)).slice().sort((a, b) => a.cycle_num - b.cycle_num || a.day_num - b.day_num).forEach(r => {
    ['weight_kg', 'reps', 'distance_km', 'time_s'].forEach(f => {
      if (r[f] == null || !(+r[f] > 0)) return;
      const k = r.task_label + '|' + f, v = +r[f], b = by[k];
      (units[r.task_label] = units[r.task_label] || new Set()).add(f);
      if (!b) by[k] = { label: r.task_label, f, v, c: r.cycle_num, d: r.day_num, beaten: false };
      else if (FIELDS[f].better > 0 ? v > b.v : v < b.v) Object.assign(b, { v, c: r.cycle_num, d: r.day_num, beaten: true });
    });
  });
  return Object.values(by).map(r => ({
    ...r,
    // An exercise logged in more than one unit (sled: kg and seconds) gets a row per unit, so name the unit.
    name: upFirst(r.label) + (units[r.label].size > 1 ? ', ' + FIELD_NAMES[r.f].toLowerCase() : ''),
    fresh: r.beaten && r.c === cycleNum(),
    group: isCircuitKey(r.label) ? 'Circuits' : r.f === 'time_s' ? 'Speed' : r.f === 'distance_km' ? 'Running' : 'Strength'
  })).sort((a, b) => b.c - a.c || b.d - a.d || a.name.localeCompare(b.name));
}

// ---- Summary
let sumTab = null, sumPage = 'main', recGroup = 'Strength', recOpen = null, recFind = '';
function renderSummary() {
  const el = $('sumView');
  if (!el || !S.cycle) return;
  const fin = $('finishCycle');
  fin.hidden = sumPage === 'records';
  if (sumPage === 'records') { renderRecordsPage(el); return; }
  const p = computeProgress(), s = computeSummary(), fresh = recordList().filter(r => r.fresh), all = p.up + p.same + p.down;
  const tab = sumTab || (p.down ? 'down' : 'best');
  const head = !all ? 'Nothing to compare yet' : p.up ? 'You went up ' + (p.up === 1 ? 'once' : p.up + '\u00a0times') : p.down ? 'No step up yet' : 'Holding steady';
  const seg = (n, cls, txt) => n ? '<div class="' + cls + '" style="flex:' + n + '"><i></i><span>' + n + ' ' + txt + '</span></div>' : '';
  const row = (name, v, cls, key, f) => '<button type="button" class="srowline" data-key="' + esc(key) + '" data-f="' + f + '" data-name="' + esc(name) + '"><span>' + esc(name) + '</span><b class="' + cls + '">' + esc(v) + '</b></button>';
  const rows = tab === 'down'
    ? p.downs.map(x => row(upFirst(x.label), (x.ch > 0 ? '+' : '\u2212') + fmtVal(x.f, Math.abs(x.ch)), 'bad', x.label, x.f)).join('') || '<p class="snone">Nothing went down this cycle.</p>'
    : fresh.map(r => row(r.name, fmtVal(r.f, r.v), 'good', r.label, r.f)).join('') || '<p class="snone">No new bests yet this cycle.</p>';
  // Completion of the last finished cycles, then this one (finished days only).
  const bars = (S.history || []).map(c => ({ n: c.cycle_num, p: c.summary && c.summary.pct != null ? Math.max(0, Math.min(100, +c.summary.pct)) : null })).filter(c => c.p != null).sort((a, b) => a.n - b.n).slice(-6);
  if (s.pctSoFar != null) bars.push({ n: 'Now', p: s.pctSoFar, now: true });
  const prev = (S.history || []).slice().sort((a, b) => b.cycle_num - a.cycle_num).map(c => c.summary && c.summary.wEnd).find(w => w != null);
  const w = s.wEnd != null ? s.wEnd : prev != null ? +prev : null, from = s.wEnd == null ? null : prev != null ? +prev : s.wStart, dw = from == null ? null : Math.round((w - from) * 10) / 10;
  const wText = s.wEnd == null ? 'Last cycle. Log it on Today' : dw == null ? '' : dw === 0 ? 'Same as ' + (prev != null ? 'last cycle' : 'the start') : Math.abs(dw) + ' kg ' + (dw < 0 ? 'less' : 'more') + ' than ' + (prev != null ? 'last cycle' : 'at the start');
  el.innerHTML = '<p class="pdate">Cycle ' + S.cycle.cycle_num + (cycleOver() ? ', 14 days done' : ', day ' + todayDay + ' of 14') + '</p><h2 class="shead">' + head + '</h2>'
    + (all ? '<div class="sseg">' + seg(p.up, 'up', 'up') + seg(p.same, 'same', 'same') + seg(p.down, 'down', 'down') + '</div><p class="snote">Each result compared with the time before</p>'
      + '<div class="stabsrow"><button type="button" data-tab="down" aria-pressed="' + (tab === 'down') + '">Went down</button><button type="button" data-tab="best" aria-pressed="' + (tab === 'best') + '">New bests</button></div><div class="slist">' + rows + '</div>'
      : '<p class="snote">Log an exercise a second time and you\u2019ll see here if you improved.</p>')
    + (bars.length ? '<h3 class="sh3">How much you completed</h3><div class="sbars">' + bars.map(b => '<div class="' + (b.now ? 'now' : '') + '"><b>' + b.p + '%</b><i style="height:' + Math.max(4, Math.round(b.p * 1.05)) + 'px"></i><span>' + b.n + '</span></div>').join('') + '</div><p class="snote">Per cycle</p>' : '')
    + '<div class="sweight"><div><h3 class="sh3">Body weight</h3><p class="snote">' + (w == null ? 'Log it at the bottom of Today' : wText) + '</p></div><b>' + (w == null ? '\u2014' : Math.round(w * 10) / 10 + ' kg') + '</b></div>' + (S.weights.length > 1 ? '<div id="weightChart"></div>' : '')
    + '<button type="button" class="slink" data-page="records"><span>All my records</span><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 4.5L13 10l-5.5 5.5"/></svg></button>';
  const over = finishedDays >= 13;
  fin.textContent = over ? 'Finish cycle ' + S.cycle.cycle_num + ' and start the next' : 'Finish this cycle early';
  fin.className = over ? 'sfinish ready' : 'sfinish';
  renderWeightChart();
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tab) { sumTab = b.dataset.tab; renderSummary(); const g = el.querySelector('[data-tab="' + sumTab + '"]'); if (g) g.focus({ preventScroll: true }); }
    else if (b.dataset.page) { sumPage = b.dataset.page; recFind = ''; recOpen = null; renderSummary(); window.scrollTo(0, 0); }
    else if (b.dataset.key) openExerciseChart(b.dataset.key, b.dataset.f, b.dataset.name);
  };
}
function renderRecordsPage(el) {
  const list = recordList(), groups = ['Strength', 'Speed', 'Running', 'Circuits'].filter(g => list.some(r => r.group === g));
  if (!groups.includes(recGroup)) recGroup = groups[0];
  el.innerHTML = '<button type="button" class="sback" data-back="1" aria-label="Back to Summary"><svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 6l-7 7 7 7"/></svg></button><h2 class="ptitle">Records</h2>'
    + (list.length ? '<input class="sfind" type="search" aria-label="Find an exercise" placeholder="Find an exercise" value="' + esc(recFind) + '"><div class="stabsrow" id="recTabs"></div><div id="recRows"></div>' : '<p class="snote">Log weights, reps, km or times on your exercises to see your records here.</p>');
  const paint = () => {
    const q = recFind.trim().toLowerCase(), shown = list.filter(r => q ? r.name.toLowerCase().includes(q) : r.group === recGroup);
    $('recTabs').innerHTML = groups.map(g => '<button type="button" data-group="' + g + '" aria-pressed="' + (!q && g === recGroup) + '">' + g + '</button>').join('');
    $('recRows').innerHTML = shown.map(r => { const k = r.label + '|' + r.f, op = recOpen === k; return '<button type="button" class="rrow" data-rec="' + esc(k) + '" aria-expanded="' + op + '"><span>' + esc(r.name) + '<small class="' + (r.fresh ? 'good' : '') + '">' + (r.fresh ? 'New this cycle' : 'Cycle ' + r.c + ', day ' + r.d) + '</small></span><b>' + esc(fmtVal(r.f, r.v)) + '</b></button>' + (op ? exChartHTML(r.label, r.f) : ''); }).join('') || '<p class="snone">No record with that name yet.</p>';
  };
  if (list.length) { paint(); el.querySelector('.sfind').oninput = e => { recFind = e.target.value; paint(); }; }
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.back) { sumPage = 'main'; renderSummary(); window.scrollTo(0, 0); }
    else if (b.dataset.group) { recGroup = b.dataset.group; recFind = ''; recOpen = null; el.querySelector('.sfind').value = ''; paint(); }
    else if (b.dataset.rec) { recOpen = recOpen === b.dataset.rec ? null : b.dataset.rec; paint(); const g = [...el.querySelectorAll('[data-rec]')].find(x => x.dataset.rec === (b.dataset.rec)); if (g) g.focus({ preventScroll: true }); }
  };
}
