import jwt from 'jsonwebtoken';

// No fallback: this repo is public, so a secret written here would let anyone forge a login.
// Without a real JWT_SECRET nobody can log in, and existing sessions are refused.
const KNOWN_BAD = 'dev-insecure-secret-change-me';
const COOKIE = 'fp_session';
function secret() {
  const s = process.env.JWT_SECRET;
  if (!s || s === KNOWN_BAD) throw new Error('JWT_SECRET is not set');
  return s;
}
export function signToken(user) { return jwt.sign({ uid: user.id, email: user.email }, secret(), { algorithm: 'HS256', expiresIn: '30d' }); }
export function setAuthCookie(res, token) { res.setHeader('Set-Cookie', COOKIE + '=' + token + '; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=' + (60*60*24*30)); }
export function clearAuthCookie(res) { res.setHeader('Set-Cookie', COOKIE + '=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0'); }
export function getUser(req) {
  const raw = req.headers.cookie || '';
  const m = raw.split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='));
  if (!m) return null;
  let key;
  try { key = secret(); } catch (e) { console.error(e.message); return null; }
  try { const p = jwt.verify(m.slice(COOKIE.length + 1), key, { algorithms: ['HS256'] }); return { id: p.uid, email: p.email }; }
  catch (e) { return null; }
}
// Admins are listed by user id in ADMIN_USER_IDS (comma separated). Ids, not emails: emails are not verified at signup.
export function isAdmin(user) {
  return !!user && (process.env.ADMIN_USER_IDS || '').split(',').map(s => s.trim()).filter(Boolean).includes(String(user.id));
}
