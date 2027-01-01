import { sql, json, fail, intIn, readBody } from './_db.js';
import { getUser } from './_auth.js';
import { ensureSets } from './_sets.js';
import { SESSION_ID } from './_plan.js';

// Returns clean sets, or null if anything is out of range.
function clean(list) {
  if (!Array.isArray(list) || !list.length || list.length > 10) return null;
  const out = [];
  for (const s of list) {
    if (!s || typeof s !== 'object') return null;
    const w = s.w == null ? null : s.w;
    if (w !== null && !(typeof w === 'number' && w >= 0 && w <= 1000)) return null;
    if (!intIn(s.r, 0, 1000)) return null;
    out.push({ w, r: s.r, d: s.d === true });
  }
  return out;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST only' });
  const auth = getUser(req);
  if (!auth) return json(res, 401, { error: 'Not authenticated' });
  try {
    const { cycle_id, day_num, session, task_index, task_label, sets } = await readBody(req);
    const list = clean(sets);
    if (cycle_id == null || !intIn(day_num, 1, 14) || !SESSION_ID.test(session) || !intIn(task_index, 0, 199) || typeof task_label !== 'string' || !task_label || !list)
      return json(res, 400, { error: 'Invalid payload' });
    const own = await sql`SELECT id FROM cycles WHERE id = ${cycle_id} AND user_id = ${auth.id}`;
    if (!own[0]) return json(res, 403, { error: 'Forbidden' });
    await ensureSets();
    await sql`
      INSERT INTO exercise_sets (cycle_id, day_num, session, task_index, task_label, sets, updated_at)
      VALUES (${cycle_id}, ${day_num}, ${session}, ${task_index}, ${task_label.slice(0, 120)}, ${JSON.stringify(list)}::jsonb, now())
      ON CONFLICT (cycle_id, day_num, session, task_index)
      DO UPDATE SET task_label = EXCLUDED.task_label, sets = EXCLUDED.sets, updated_at = now()`;
    json(res, 200, { ok: true });
  } catch (e) {
    fail(res, e);
  }
}
