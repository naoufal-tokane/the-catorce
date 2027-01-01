import { createHash } from 'node:crypto';
import { sql } from './_db.js';

// Fixed-window attempt counter in the database (serverless instances share no memory).
// Keys are hashed so IPs and emails are not stored in clear.
let ready = false;
async function ensureTable() {
  if (ready) return;
  await sql`CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at TIMESTAMPTZ NOT NULL)`;
  ready = true;
}
const hash = (k) => createHash('sha256').update(k).digest('hex');

// Set by Vercel; a visitor cannot override it.
export function clientIp(req) { return String(req.headers['x-real-ip'] || 'unknown'); }

// Counts one attempt; returns false once there have been more than max in the window.
export async function allow(key, max, seconds) {
  await ensureTable();
  const rows = await sql`
    INSERT INTO rate_limits (key, count, reset_at) VALUES (${hash(key)}, 1, now() + ${seconds}::int * INTERVAL '1 second')
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.reset_at <= now() THEN 1 ELSE rate_limits.count + 1 END,
      reset_at = CASE WHEN rate_limits.reset_at <= now() THEN EXCLUDED.reset_at ELSE rate_limits.reset_at END
    RETURNING count`;
  if (Math.random() < 0.01) await sql`DELETE FROM rate_limits WHERE reset_at <= now()`;
  return rows[0].count <= max;
}
export async function clearLimit(key) { await sql`DELETE FROM rate_limits WHERE key = ${hash(key)}`; }
