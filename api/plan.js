import { sql, json, fail, intIn, readBody } from './_db.js';
import { getUser } from './_auth.js';
import { ensurePlan, SESSION_ID } from './_plan.js';

const text = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

// A day is named after its sessions; "Rest" only counts when nothing else is on.
const dayTitle = l => (l.filter(s => !/^rest$/i.test(s.name)).map(s => s.name).join(' + ') || 'Rest').slice(0, 200);

// Returns a clean day, or null if anything is out of range.
function cleanDay(d) {
  if (!d || !intIn(d.day_num, 1, 14) || !Array.isArray(d.sessions) || d.sessions.length > 8) return null;
  const ids = new Set(), sessions = [];
  for (const s of d.sessions) {
    if (!s || !SESSION_ID.test(s.id) || ids.has(s.id) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time) || !text(s.name, 60) || !Array.isArray(s.tasks) || s.tasks.length > 40) return null;
    ids.add(s.id);
    const seen = new Set(), tasks = [];
    for (const x of s.tasks) {
      if (!x || !intIn(x.i, 0, 199) || seen.has(x.i) || !text(x.t, 300)) return null;
      seen.add(x.i);
      tasks.push({ i: x.i, t: x.t.trim() });
    }
    const out = { id: s.id, time: s.time, name: s.name.trim(), tasks };
    if (text(s.ck, 120)) out.ck = s.ck;
    sessions.push(out);
  }
  sessions.sort((a, b) => a.time.localeCompare(b.time));
  return { day_num: d.day_num, sessions, title: text(d.title, 200) ? d.title : dayTitle(sessions) };
}

// POST { days: [{ day_num, sessions }], keep: [{ day_num, title, sessions }] }
// days: the new plan, for every cycle from now on. keep: the plan this cycle already followed on days that have passed.
export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST only' });
  const auth = getUser(req);
  if (!auth) return json(res, 401, { error: 'Not authenticated' });
  try {
    const body = await readBody(req);
    const list = v => Array.isArray(v) && v.length <= 14 ? v.map(cleanDay) : [null];
    const days = list(body.days), keep = list(body.keep || []);
    if (!days.length || days.includes(null) || keep.includes(null)) return json(res, 400, { error: 'Invalid payload' });
    await ensurePlan();
    const cyc = await sql`SELECT id FROM cycles WHERE user_id = ${auth.id} AND finished_at IS NULL ORDER BY cycle_num DESC LIMIT 1`;
    const q = [];
    if (cyc[0]) for (const d of keep) q.push(sql`
      INSERT INTO cycle_days (cycle_id, day_num, title, sessions) VALUES (${cyc[0].id}, ${d.day_num}, ${d.title}, ${JSON.stringify(d.sessions)}::jsonb)
      ON CONFLICT (cycle_id, day_num) DO NOTHING`);
    for (const d of days) {
      const s = JSON.stringify(d.sessions), title = dayTitle(d.sessions), rest = title === 'Rest', week = d.day_num > 7 ? 2 : 1;
      q.push(sql`UPDATE days SET sessions = ${s}::jsonb, title = ${title}, is_rest = ${rest} WHERE user_id = ${auth.id} AND day_num = ${d.day_num}`);
      q.push(sql`INSERT INTO days (user_id, day_num, week, title, am_tasks, pm_tasks, is_rest, sessions)
        SELECT ${auth.id}::int, ${d.day_num}::int, ${week}::int, ${title}::text, '[]', '[]', ${rest}::boolean, ${s}::jsonb
        WHERE NOT EXISTS (SELECT 1 FROM days WHERE user_id = ${auth.id} AND day_num = ${d.day_num})`);
    }
    await sql.transaction(q);
    json(res, 200, { ok: true });
  } catch (e) {
    fail(res, e);
  }
}
