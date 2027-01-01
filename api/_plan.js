import { sql } from './_db.js';

// days.sessions holds the plan of a day once it has been edited in the app:
//   [{ id, time: 'HH:MM', name, ck?, tasks: [{ i, t }] }]
// id and i never change, so logged results stay with their exercise. Until a day is edited, sessions is null and the
// app reads the older am_tasks / pm_tasks, which are never changed.
// cycle_days keeps the plan as it was for days of the current cycle that had already passed when it was edited.
let ready = false;
export async function ensurePlan() {
  if (ready) return;
  await sql`ALTER TABLE days ADD COLUMN IF NOT EXISTS sessions JSONB`;
  await sql`CREATE TABLE IF NOT EXISTS cycle_days (
    cycle_id INTEGER NOT NULL,
    day_num INTEGER NOT NULL,
    title TEXT NOT NULL,
    sessions JSONB NOT NULL,
    PRIMARY KEY (cycle_id, day_num)
  )`;
  // The table only accepted am, pm and mode. task.js checks the name of the session now.
  await sql`DO $$ DECLARE c TEXT; BEGIN
    FOR c IN SELECT conname FROM pg_constraint WHERE conrelid = 'task_progress'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%session%'
    LOOP EXECUTE 'ALTER TABLE task_progress DROP CONSTRAINT ' || quote_ident(c); END LOOP;
  END $$`;
  ready = true;
}
export const SESSION_ID = /^(am|pm|s([3-9]|1\d))$/;
