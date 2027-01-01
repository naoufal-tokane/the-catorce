import { sql } from './_db.js';

// One row per exercise and day; sets = [{ w: kg or null, r: reps, d: done }].
// The best set is also written to task_progress by the app, so Last, Best, records and charts keep working.
let ready = false;
export async function ensureSets() {
  if (ready) return;
  await sql`CREATE TABLE IF NOT EXISTS exercise_sets (
    cycle_id INTEGER NOT NULL,
    day_num INTEGER NOT NULL,
    session TEXT NOT NULL,
    task_index INTEGER NOT NULL,
    task_label TEXT NOT NULL,
    sets JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (cycle_id, day_num, session, task_index)
  )`;
  ready = true;
}
