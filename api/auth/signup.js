import { sql, json, fail, readBody } from '../_db.js';
import bcrypt from 'bcryptjs';
import { signToken, setAuthCookie } from '../_auth.js';
import { allow, clientIp } from '../_limit.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST only' });
  try {
    const { email, password, first_name, last_name } = await readBody(req);
    const e = String(email || '').trim().toLowerCase();
    const fn = String(first_name || '').trim().slice(0, 80) || null;
    const ln = String(last_name || '').trim().slice(0, 80) || null;
    if (!e || e.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return json(res, 400, { error: 'Valid email required' });
    if (!password || String(password).length < 8) return json(res, 400, { error: 'Password must be at least 8 characters' });
    if (Buffer.byteLength(String(password)) > 72) return json(res, 400, { error: 'Password is too long (72 characters maximum)' });
    if (!(await allow('signup:' + clientIp(req), 10, 3600))) return json(res, 429, { error: 'Too many sign-ups. Try again later.' });
    const existing = await sql`SELECT id FROM users WHERE email = ${e}`;
    if (existing[0]) return json(res, 409, { error: 'An account with this email already exists' });
    const hash = await bcrypt.hash(String(password), 10);
    const rows = await sql`INSERT INTO users (email, password_hash, first_name, last_name, created_at) VALUES (${e}, ${hash}, ${fn}, ${ln}, now()) RETURNING id, email, first_name, last_name`;
    const user = rows[0];
    setAuthCookie(res, signToken(user));
    json(res, 200, { ok: true, user: { id: user.id, email: user.email, first_name: user.first_name, last_name: user.last_name } });
  } catch (err) {
    fail(res, err);
  }
}
