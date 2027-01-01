import { neon } from '@neondatabase/serverless';

export const sql = neon(process.env.DATABASE_URL);

export function json(res, status, body) {
  res.status(status).setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.send(JSON.stringify(body));
}

// Logs the real error for the server logs; the visitor only sees a generic message.
export function fail(res, e) {
  console.error(e);
  json(res, 500, { error: 'Something went wrong, please try again' });
}

export const intIn = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  return await new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => {
      try { const b = data ? JSON.parse(data) : {}; resolve(b && typeof b === 'object' ? b : {}); }
      catch { resolve({}); }
    });
  });
}
