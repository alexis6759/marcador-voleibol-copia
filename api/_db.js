import crypto from 'node:crypto';

let client = null;

async function getClient() {
  if (client) return client;
  const restUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const restToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (restUrl && restToken) {
    const { Redis } = await import('@upstash/redis');
    client = new Redis({ url: restUrl, token: restToken, automaticDeserialization: false });
    return client;
  }
  const url = process.env.REDIS_URL || process.env.KV_URL;
  if (url) {
    const { createClient } = await import('redis');
    const c = createClient({ url });
    c.on('error', () => {});
    await c.connect();
    client = c;
    return client;
  }
  return null;
}

export async function dbGet(key) {
  const c = await getClient();
  if (!c) throw new Error('NO_DB');
  const v = await c.get('mv:' + key);
  return v == null ? null : String(v);
}

export async function dbSet(key, value) {
  const c = await getClient();
  if (!c) throw new Error('NO_DB');
  await c.set('mv:' + key, value);
}

export const hashPin = (pin) =>
  crypto.createHash('sha256').update('marcador-voleibol:' + String(pin)).digest('hex');

export async function checkPin(pin) {
  const stored = await dbGet('pin');
  if (!stored) return false;
  const a = Buffer.from(stored), b = Buffer.from(hashPin(pin || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  const chunks = [];
  for await (const ch of req) chunks.push(ch);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
}

export function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}
