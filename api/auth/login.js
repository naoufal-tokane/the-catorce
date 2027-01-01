import { sql, json, fail, readBody } from '../_db.js';
import bcrypt from 'bcryptjs';
import { signToken, setAuthCookie } from '../_auth.js';
import { allow, clearLimit, clientIp } from '../_limit.js';
// Compared against when the email is unknown, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync('no-such-user', 10);
export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST only' });
  try {
    const { email, password } = await readBody(req);
    const e = String(email || '').trim().toLowerCase();
    if (!e || !password) return json(res, 400, { error: 'Email and password required' });
    const ip = clientIp(req), pair = 'login:' + ip + ':' + e;
    if (!(await allow('login:' + ip, 50, 900)) || !(await allow(pair, 10, 900)))
      return json(res, 429, { error: 'Too many attempts. Try again in 15 minutes.' });
    const rows = await sql`SELECT id, email, password_hash, first_name, last_name FROM users WHERE email = ${e}`;
    const user = rows[0];
    const ok = await bcrypt.compare(String(password), user ? user.password_hash : DUMMY_HASH);
    if (!user || !ok) return json(res, 401, { error: 'Invalid email or password' });
    await clearLimit(pair);
    setAuthCookie(res, signToken(user));
    json(res, 200, { ok: true, user: { id: user.id, email: user.email, first_name: user.first_name, last_name: user.last_name } });
  } catch (err) {
    fail(res, err);
  }
}
