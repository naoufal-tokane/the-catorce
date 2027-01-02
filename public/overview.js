// Plan (the two weeks as a list) and Progress (changes, cycles, records).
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
// What a day looks like at a glance: done, part, missed, todo, rest or match (match not chosen yet).
function dayState(n) {
  const c = dayCompletion(n), d = dayData(n);
  if (hasModes(n) && !dayMode(n)) return 'match';
  if (c.total && c.done === c.total) return 'done';
  if (c.done) return 'part';
  if (d.is_rest || !c.total) return 'rest';
  return n <= finishedDays ? 'missed' : 'todo';
}
// One week as a list: the day, its sessions with their times, and how it went. A tap opens the day.
let planWeek = null;
function renderPlan() {
  const el = $('planView');
  if (!el || !S.cycle) return;
  const w = planWeek || (todayDay > 7 ? 2 : 1);
  const rows = weekOf(w === 2 ? 8 : 1).map(n => {
    const st = dayState(n), c = dayCompletion(n), t = dayDate(n), l = sessionsOf(n), light = isLight(cid(), n);
    const word = light ? 'Light day' : st === 'done' ? 'Done' : st === 'part' ? c.done + ' of ' + c.total : st === 'missed' ? 'Missed' : isToday(n) ? 'Today' : '';
    return '<button type="button" class="wrow' + (isToday(n) ? ' now' : '') + '" data-day="' + n + '"><span class="wday">' + WEEKDAYS[t.getDay()].slice(0, 3) + '<b>' + t.getDate() + '</b></span><span class="wsess">' + (l.map(s => '<span>' + esc(s.name) + ' <small>' + s.time + '</small></span>').join('') || '<span>Rest</span>') + '</span><em class="' + (light ? 'light' : st) + '">' + word + '</em></button>';
  }).join('');
  el.innerHTML = '<div class="topline"><h1 class="ttl">Plan</h1><div class="wtabs">' + [1, 2].map(x => '<button type="button" data-week="' + x + '" aria-pressed="' + (x === w) + '">Week ' + x + '</button>').join('') + '</div></div><p class="tsub">Cycle ' + S.cycle.cycle_num + (cycleOver() ? ', 14 days done' : ', day ' + todayDay + ' of 14') + '</p>' + overHTML() + '<div class="wlist">' + rows + '</div>';
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.week) { planWeek = +b.dataset.week; renderPlan(); const g = el.querySelector('[data-week="' + planWeek + '"]'); if (g) g.focus({ preventScroll: true }); }
    else if (b.dataset.over) finishCycle();
    else if (b.dataset.day) { showTab('today'); goDay(+b.dataset.day); }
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
  el.innerHTML = '<h1 class="ttl">' + head + '</h1><p class="tsub">Cycle ' + S.cycle.cycle_num + ', compared with the time before</p>'
    + (all ? '<div class="sseg">' + seg(p.up, 'up', 'up') + seg(p.same, 'same', 'same') + seg(p.down, 'down', 'down') + '</div>'
      + '<div class="stabsrow"><button type="button" data-tab="down" aria-pressed="' + (tab === 'down') + '">Went down</button><button type="button" data-tab="best" aria-pressed="' + (tab === 'best') + '">New bests</button></div><div class="slist">' + rows + '</div>'
      : '<p class="snote">Log an exercise a second time and you\u2019ll see here if you improved.</p>')
    + (bars.length ? '<h3 class="sh3">How much you completed</h3><div class="sbars">' + bars.map(b => '<div class="' + (b.now ? 'now' : '') + '"><b>' + b.p + '%</b><i style="height:' + Math.max(4, Math.round(b.p * .7)) + 'px"></i><span>' + b.n + '</span></div>').join('') + '</div><p class="snote">Per cycle</p>' : '')
    + '<div class="sweight"><div><h3 class="sh3">Body weight</h3><p class="snote">' + (w == null ? 'Log it at the bottom of Today' : wText) + '</p></div><b>' + (w == null ? '\u2014' : Math.round(w * 10) / 10 + ' kg') + '</b></div>' + (S.weights.length > 1 ? '<div id="weightChart"></div>' : '')
    + '<button type="button" class="slink" data-page="records"><span>All my records</span>' + CHEVRON + '</button>';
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
  el.innerHTML = '<div class="topline"><button type="button" class="iback" data-back="1" aria-label="Back to Progress">' + BACK + '</button></div><h1 class="ttl">Records</h1>'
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
