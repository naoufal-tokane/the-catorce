// Gym session: log one set at a time, rest in between, then on to the next exercise.
// Loaded before the main script in index.html and uses its helpers (S, cur, metricFields, history, setMetric...).
// A set is { w: kg, r: reps, d: done }, saved by /api/sets. The best done set is also written to the exercise's own
// result, so Last, Best, flags, records and charts work as before.

// Exercises written in sets (4x6-8, 3 sets of 5) that log kg or reps. Anything else returns null.
function setPlan(t) {
  const fs = metricFields(t);
  if (!fs.length || fs.includes('time_s') || fs.includes('distance_km')) return null;
  const s = String(t).replace(/\([^)]*\)/g, ' ');
  const m = s.match(/\b(\d+)\s*x\s*(\d+)(?:\s*-\s*(\d+))?/i) || s.match(/\b(\d+)\s*sets?\b(?:\s*of\s*(\d+)(?:\s*-\s*(\d+))?)?/i);
  if (!m) return null;
  return { n: Math.max(1, Math.min(10, +m[1])), lo: m[2] ? +m[2] : null, hi: m[3] ? +m[3] : null, kg: fs.includes('weight_kg'), fs };
}
function setName(t) {
  return ctName(t).replace(/\s*@\s*rpe\s*\d+/i, '').replace(/\s*\b\d+\s*x\s*\d+(-\d+)?/i, '').replace(/\s*\b\d+\s*sets?\b(\s*of\s*\d+(-\d+)?(\s*reps?)?)?/i, '').replace(/\/(leg|arm|side)\b/i, '').trim();
}
function setTarget(t, p) {
  const rpe = t.match(/@\s*rpe\s*(\d+)/i), side = t.match(/\/(leg|arm|side)\b/i);
  return (p.lo ? p.n + ' \u00d7 ' + p.lo + (p.hi ? '-' + p.hi : '') : p.n + ' sets') + (side ? ' each ' + side[1].toLowerCase() : '') + (rpe ? ', RPE ' + rpe[1] : '');
}
const fmtKg = v => String(Math.round((v || 0) * 100) / 100);
function setsRow(n, s, i, key) {
  return (S.sets || []).find(r => r.cycle_id === cid() && r.day_num === n && r.session === s && r.task_index === i && r.task_label === key);
}
// Done sets of the same exercise the last time, light days left out.
function lastSets(key, n) {
  const c = cycleNum();
  const l = (S.sets || []).filter(r => r.task_label === key && (r.cycle_num < c || (r.cycle_num === c && r.day_num < n)) && !isLight(r.cycle_id, r.day_num) && r.sets.some(x => x.d))
    .sort((a, b) => a.cycle_num - b.cycle_num || a.day_num - b.day_num);
  return l.length ? l[l.length - 1].sets.filter(x => x.d) : null;
}
function setsText(list, kg) {
  if (!kg) return list.map(x => x.r).join(', ') + ' reps';
  return list.every(x => x.w === list[0].w) ? fmtKg(list[0].w) + ' kg: ' + list.map(x => x.r).join(', ') : list.map(x => fmtKg(x.w) + '\u00d7' + x.r).join(', ');
}
function bestOfSets(list, p) {
  const done = list.filter(x => x.d);
  if (!done.length) return {};
  if (!p.kg) return { reps: Math.max(...done.map(x => x.r)) || null };
  const top = done.reduce((a, b) => (b.w || 0) > (a.w || 0) || ((b.w || 0) === (a.w || 0) && b.r > a.r) ? b : a);
  const o = { weight_kg: top.w || null };
  if (p.fs.includes('reps')) o.reps = top.r || null;
  return o;
}
const mainField = p => p.kg ? 'weight_kg' : 'reps';

// ---- Today list: one row per exercise, the ring shows the sets
function setRow(n, sess, x) {
  const p = setPlan(x.t);
  if (!p) return '';
  const key = metricKey(x.t), row = setsRow(n, sess, x.i, key), f = mainField(p), v = metricVal(n, sess, x.i, f);
  const tot = row ? row.sets.length : p.n, d = row ? row.sets.filter(q => q.d).length : 0, all = taskDone(n, sess, x.i);
  const h = history(key, n, f);
  const ch = v !== '' && h && h.last != null ? Math.round((v - h.last) * 100) / 100 : 0;
  const sub = v !== '' ? '<span class="rec">' + (isLight(cid(), n) ? 'Light day, not counted' : !h ? 'First result' : (v > h.best ? '<b class="pr">New best</b>, ' : '') + (ch ? '<b class="' + (ch > 0 ? 'pr' : 'sdown') + '">' + (ch > 0 ? '+' : '\u2212') + esc(fmtVal(f, Math.abs(ch))) + '</b>' : h.last != null ? 'same as last time' : 'best ' + esc(fmtVal(f, h.best)))) + '</span>' : '<span class="rec">' + esc(setTarget(x.t, p)) + (h && h.last != null ? ', last time ' + esc(fmtVal(f, h.last)) : '') + '</span>';
  return '<button type="button" class="task srow' + (all ? ' done' : '') + '" data-sess="' + sess + '" data-i="' + x.i + '"><span class="sring" style="--p:' + (all ? 100 : Math.round(d / tot * 100)) + '"><b>' + (all ? '\u2713' : d ? d + '/' + tot : tot) + '</b></span><span class="label">' + esc(setName(x.t)) + sub + '</span>' + (v !== '' ? '<span class="sres">' + esc(fmtVal(f, v)) + '</span>' : '') + '</button>';
}
// Set exercises of a day in order, without circuit stations (those have their own timer).
function setTasks(n) {
  return sessionsOf(n).flatMap(({ id: s }) => {
    const l = visibleTasks(n, s), c = circuitInfo(l), st = c ? c.stations.map(x => x.i) : [];
    return l.filter(x => !st.includes(x.i) && setPlan(x.t)).map(x => ({ n, s, i: x.i, t: x.t }));
  });
}
function nextSetTask(n, after) {
  const l = setTasks(n), k = after ? l.findIndex(x => x.s === after.s && x.i === after.i) + 1 : 0;
  return l.slice(k).concat(l.slice(0, k)).find(x => !taskDone(n, x.s, x.i)) || null;
}
function renderStart() {
  const el = $('startBar');
  if (!el) return;
  const nx = nextSetTask(cur);
  const begun = setTasks(cur).some(x => { const r = setsRow(x.n, x.s, x.i, metricKey(x.t)); return taskDone(x.n, x.s, x.i) || (r && r.sets.some(q => q.d)); });
  const label = RT ? 'Rest ' + fmt(restLeft()) : nx ? (begun ? 'Continue' : 'Start session') : '';
  el.hidden = !label;
  if (!label) return;
  if (!el.firstChild) { el.innerHTML = '<button type="button"></button>'; }
  el.firstChild.textContent = label;
  el.firstChild.onclick = () => {
    if (RT && RT.ex && RT.ex.cy === cid()) { cur = RT.ex.n; renderToday(); openSets(RT.ex.n, RT.ex.s, RT.ex.i, RT.ex.t, 'rest'); }
    else { const q = nextSetTask(cur); if (q) openSets(q.n, q.s, q.i, q.t); }
  };
}

// ---- Session screen
let SL = null; // { cy, n, s, i, t, key, p, list, k: current set, view: 'set' | 'rest', menu }
function openSets(n, s, i, t, view) {
  closeChartSheet(); closeSets();
  const p = setPlan(t);
  if (!p) return;
  const key = metricKey(t), row = setsRow(n, s, i, key);
  let list;
  if (row) list = row.sets.map(x => ({ ...x }));
  else {
    const last = lastSets(key, n), hw = history(key, n, 'weight_kg'), hr = history(key, n, 'reps');
    const box = p.kg ? metricVal(n, s, i, 'weight_kg') : '';
    const w0 = hw ? (hw.last != null ? hw.last : hw.best) : 0, r0 = p.lo || (hr ? (hr.last != null ? hr.last : hr.best) : 5);
    list = Array.from({ length: p.n }, (_, k) => {
      const q = last ? last[Math.min(k, last.length - 1)] : null;
      return { w: p.kg ? (box !== '' ? box : q ? (q.w || 0) : w0) : null, r: q ? q.r : r0, d: false };
    });
  }
  SL = { cy: cid(), n, s, i, t, key, p, list, k: Math.max(0, list.findIndex(x => !x.d)), view: view === 'rest' && RT ? 'rest' : 'set', menu: false };
  const el = document.createElement('div');
  el.id = 'setScreen'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', setName(t));
  el.onclick = e => { const b = e.target.closest('[data-a]'); if (b && b.tagName === 'BUTTON') setsAct(b.dataset.a, +b.dataset.k); };
  document.body.appendChild(el);
  document.body.style.overflow = 'hidden';
  drawSets();
  const go = el.querySelector('.sgo'); if (go) go.focus({ preventScroll: true });
}
function closeSets() {
  const el = $('setScreen');
  if (!el) return;
  flushSets(); el.remove(); SL = null; document.body.style.overflow = ''; renderToday();
}
function drawSets() {
  const el = $('setScreen');
  if (!el || !SL) return;
  const { p, list, n, key, k, t } = SL, q = list[k];
  const a = document.activeElement, foc = a && el.contains(a) && a.tagName === 'BUTTON' ? a.dataset.a + '|' + (a.dataset.k || '') : null;
  const btn = (act, cls, txt, lbl, kk) => '<button type="button" data-a="' + act + '"' + (kk != null ? ' data-k="' + kk + '"' : '') + ' class="' + cls + '"' + (lbl ? ' aria-label="' + lbl + '"' : '') + '>' + txt + '</button>';
  el.className = 'sscreen' + (SL.view === 'rest' ? ' resting' : '');
  if (SL.view === 'rest') {
    el.innerHTML = '<div class="sin"><div class="srbar"><i></i></div><div class="srmid"><span>Rest</span><div class="srtime" role="timer"></div><div class="sradj">' + btn('less', '', '\u221215 s', '15 seconds less') + btn('more', '', '+15 s', '15 seconds more') + '</div></div>'
      + '<div class="srnext"><span>Next: ' + esc(setName(t)) + ', set ' + (k + 1) + ' of ' + list.length + '</span><b>' + (p.kg ? fmtKg(q.w) + ' kg \u00d7 ' : '') + q.r + (p.kg ? '' : ' reps') + '</b></div>'
      + '<div class="srfoot">' + btn('home', 'squiet', 'Today') + btn('skip', 'sgo', 'I\u2019m ready') + '</div></div>';
  } else {
    const last = lastSets(key, n), f = mainField(p), h = history(key, n, f);
    const info = last ? 'Last time ' + setsText(last, p.kg) : h && h.last != null ? 'Last time ' + fmtVal(f, h.last) : h ? 'Best ' + fmtVal(f, h.best) : 'First time: set your benchmark';
    const big = (fld, v, unit, less, more) => '<div class="sbig">' + btn(fld + '-', 'sround', '\u2212', less) + '<label><input type="text" inputmode="' + (fld === 'w' ? 'decimal' : 'numeric') + '" autocomplete="off" data-f="' + fld + '" value="' + v + '" class="' + (String(v).length > 4 ? 'long' : '') + '"><span>' + unit + '</span></label>' + btn(fld + '+', 'sround', '+', more) + '</div>';
    const line = (txt, v, act, l1, l2) => '<div class="sline2"><span>' + txt + '</span>' + btn(act + '-', 'sround sm', '\u2212', l1) + '<b>' + v + '</b>' + btn(act + '+', 'sround sm', '+', l2) + '</div>';
    el.innerHTML = '<div class="sin"><div class="stop">' + btn('home', 'sback', '<svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 6l-7 7 7 7"/></svg>', 'Back to Today') + btn('rest', 'srmini', '') + btn('menu', 'squiet', SL.menu ? 'Close' : 'Options') + '</div>'
      + '<h2>' + esc(setName(t)) + '</h2><p class="sinfo">' + esc(setTarget(t, p)) + '<br><span>' + esc(info) + (isLight(cid(), n) ? '. Light day, not counted' : '') + '</span></p>'
      + (SL.menu
        ? '<div class="smenu">' + line('Sets', list.length, 'n', 'One set less', 'One set more') + line('Rest', fmt(restLen()), 'len', 'Shorter rest', 'Longer rest')
          + (chartFieldFor(t) ? btn('chart', 'sitem', 'See progress chart') : '') + (q.d ? btn('undo', 'sitem', 'Undo set ' + (k + 1)) : '') + btn('tick', 'sitem', taskDone(n, SL.s, SL.i) ? 'Mark as not done' : 'Mark done without logging') + '</div>'
        : '<div class="sbody">' + (p.kg ? big('w', fmtKg(q.w), 'kg', '2.5 kg less', '2.5 kg more') : '') + big('r', q.r, 'reps', 'One rep less', 'One rep more') + '</div>')
      + '<div class="stabs">' + list.map((x, j) => btn('pick', (x.d ? 'd' : '') + (j === k ? ' on' : ''), '<span>Set ' + (j + 1) + '</span><b>' + (x.d ? (p.kg ? fmtKg(x.w) + '\u00d7' : '') + x.r : j === k ? 'Now' : '') + '</b>', 'Go to set ' + (j + 1) + (x.d ? ', done' : ''), j)).join('') + '</div>'
      + btn('done', 'sgo', q.d ? 'Keep and continue' : 'Set ' + (k + 1) + ' done') + '</div>';
    el.querySelectorAll('input').forEach(inp => {
      inp.onfocus = () => inp.select();
      inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
      // No redraw while typing or on blur: it would swallow a tap on the button below.
      const f = inp.dataset.f, cur = () => f === 'w' ? fmtKg(SL.list[SL.k].w) : String(SL.list[SL.k].r);
      inp.oninput = () => {
        const v = Number(inp.value.trim().replace(',', '.'));
        if (inp.value.trim() === '' || !isFinite(v) || v < 0 || v > 1000) return;
        putVal(f, f === 'r' ? Math.round(v) : Math.round(v * 100) / 100);
        inp.classList.toggle('long', inp.value.length > 4);
        const x = SL.list[SL.k];
        if (x.d) el.querySelectorAll('.stabs b')[SL.k].textContent = (p.kg ? fmtKg(x.w) + '\u00d7' : '') + x.r;
      };
      inp.onblur = () => { if (SL) inp.value = cur(); };
    });
  }
  if (foc) { const b = [...el.querySelectorAll('button[data-a]')].find(x => x.dataset.a + '|' + (x.dataset.k || '') === foc); if (b) b.focus({ preventScroll: true }); }
  paintRest();
}
// Changes the current set; a new weight also goes to the later sets that are not done.
function putVal(f, v) {
  const l = SL.list, k = SL.k;
  l[k][f] = v;
  if (f === 'w' && !l[k].d) l.forEach((x, j) => { if (j > k && !x.d) x.w = v; });
  setsChanged();
}
function setsAct(a, k) {
  if (!SL) return;
  const l = SL.list, q = l[SL.k];
  const clamp = v => Math.max(0, Math.min(1000, Math.round(v * 100) / 100));
  if (a === 'home') return closeSets();
  if (a === 'menu') SL.menu = !SL.menu;
  else if (a === 'rest') { if (RT) SL.view = 'rest'; }
  else if (a === 'pick') { SL.k = k; SL.menu = false; }
  else if (a === 'w-' || a === 'w+') putVal('w', clamp((q.w || 0) + (a === 'w+' ? 2.5 : -2.5)));
  else if (a === 'r-' || a === 'r+') putVal('r', clamp(q.r + (a === 'r+' ? 1 : -1)));
  else if (a === 'n+') { if (l.length < 10) { l.push({ ...l[l.length - 1], d: false }); setsChanged(); } }
  else if (a === 'n-') { if (l.length > 1) { l.pop(); SL.k = Math.min(SL.k, l.length - 1); setsChanged(); } }
  else if (a === 'len-' || a === 'len+') { _restLen = Math.max(30, Math.min(300, restLen() + (a === 'len+' ? 15 : -15))); try { localStorage.setItem('catorce-rest', _restLen); } catch (e) {} }
  else if (a === 'less' || a === 'more') { if (RT) { RT.endAt = Math.max(Date.now() + 1000, RT.endAt + (a === 'less' ? -15000 : 15000)); RT.total = Math.max(RT.total, restLeft()); RT.beep = null; paintRest(); } return; }
  else if (a === 'skip') { stopRest(); return; }
  else if (a === 'chart') { const c = chartFieldFor(SL.t); if (c) openExerciseChart(c.key, c.f, setName(SL.t)); return; }
  else if (a === 'undo') { q.d = false; SL.menu = false; stopRest(); setsChanged(); }
  else if (a === 'tick') { const { n, s, i } = SL; setTask(n, s, i, !taskDone(n, s, i)); closeSets(); return; }
  else if (a === 'done') return setDone();
  else return;
  drawSets();
}
function setDone() {
  const l = SL.list, was = l[SL.k].d, here = { s: SL.s, i: SL.i }, n = SL.n;
  if (!was) { l[SL.k].d = true; setsChanged(); }
  const k = l.findIndex(x => !x.d);
  if (k >= 0) { SL.k = k; if (!was) { startRest(); SL.view = 'rest'; } drawSets(); return; }
  const nx = nextSetTask(n, here);
  if (!nx) { stopRest(); beep(1047, .5); closeSets(); toast('All exercises done'); return; }
  openSets(nx.n, nx.s, nx.i, nx.t);
  if (!was) { startRest(); SL.view = 'rest'; drawSets(); }
}
// Keeps memory, the exercise's result and its tick in step with the sets, then saves.
function setsChanged() {
  const { n, s, i, key, p, list, t } = SL;
  S.sets = S.sets || [];
  let row = setsRow(n, s, i, key);
  const before = row ? bestOfSets(row.sets, p) : {}, wasAll = !!row && row.sets.every(x => x.d);
  if (!row) {
    S.sets = S.sets.filter(r => !(r.cycle_id === cid() && r.day_num === n && r.session === s && r.task_index === i));
    row = { cycle_id: cid(), cycle_num: cycleNum(), day_num: n, session: s, task_index: i, task_label: key };
    S.sets.push(row);
  }
  row.sets = list.map(x => ({ ...x }));
  const best = bestOfSets(list, p);
  ['weight_kg', 'reps'].forEach(f => {
    if (!p.fs.includes(f)) return;
    const v = metricVal(n, s, i, f);
    if (best[f] != null) { if (v !== best[f]) setMetric(n, s, i, f, String(best[f]), t); }
    else if (before[f] != null && v === before[f]) setMetric(n, s, i, f, '', t);
  });
  const all = list.every(x => x.d);
  if (all && !taskDone(n, s, i)) setTask(n, s, i, true);
  else if (!all && wasAll && taskDone(n, s, i)) setTask(n, s, i, false);
  queueSets(row);
}
// Saves are grouped and sent in order, so an older save can never overwrite a newer one.
const _sq = {};
let _sc = Promise.resolve();
function queueSets(row) {
  const k = [row.cycle_id, row.day_num, row.session, row.task_index].join(':');
  if (_sq[k]) clearTimeout(_sq[k].tm);
  _sq[k] = { row, tm: setTimeout(() => sendSets(k), 600) };
}
function sendSets(k) {
  const q = _sq[k];
  if (!q) return;
  clearTimeout(q.tm); delete _sq[k];
  const { cycle_id, day_num, session, task_index, task_label, sets } = q.row;
  const body = JSON.stringify({ cycle_id, day_num, session, task_index, task_label, sets });
  _sc = _sc.then(() => fetch('/api/sets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true })).then(r => { if (!r.ok) throw 0; }).catch(() => toast('Sets not saved'));
}
function flushSets() { Object.keys(_sq).forEach(sendSets); }

// ---- Rest timer: keeps running when you go back to Today
let _restLen = null, RT = null;
function restLen() {
  if (_restLen == null) { let v = 90; try { v = +localStorage.getItem('catorce-rest') || 90; } catch (e) {} _restLen = v >= 30 && v <= 300 ? v : 90; }
  return _restLen;
}
const restLeft = () => RT ? Math.max(0, Math.ceil((RT.endAt - Date.now()) / 1000)) : 0;
function startRest() {
  if (RT) clearInterval(RT.timer);
  beep(880, .08);
  const s = restLen();
  RT = { endAt: Date.now() + s * 1000, total: s, beep: null, ex: { cy: SL.cy, n: SL.n, s: SL.s, i: SL.i, t: SL.t }, timer: setInterval(tickRest, 200) };
  wake(true);
}
function stopRest() {
  if (!RT) return;
  clearInterval(RT.timer); RT = null;
  if (!ctActive()) wake(false);
  if (SL && SL.view === 'rest') { SL.view = 'set'; drawSets(); const g = document.querySelector('#setScreen .sgo'); if (g) g.focus({ preventScroll: true }); }
  paintRest();
}
function tickRest() {
  if (!RT) return;
  const left = (RT.endAt - Date.now()) / 1000;
  if (left <= 0) { stopRest(); beep(988, .5); return; }
  const c = Math.ceil(left);
  if (c <= 3 && RT.beep !== c) { RT.beep = c; beep(660, .08); }
  paintRest();
}
function paintRest() {
  const el = $('setScreen');
  if (!el) { renderStart(); return; }
  const t = el.querySelector('.srtime');
  if (t && RT) { const v = fmt(restLeft()); if (t.textContent !== v) t.textContent = v; el.querySelector('.srbar i').style.width = Math.min(100, (RT.endAt - Date.now()) / 10 / RT.total) + '%'; }
  const m = el.querySelector('.srmini');
  if (m) { m.hidden = !RT; if (RT) m.textContent = 'Rest ' + fmt(restLeft()); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSets(); else if (RT) wake(true); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.getElementById('chartSheet')) closeSets(); });
