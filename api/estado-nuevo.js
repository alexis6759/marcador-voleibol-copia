import { dbGet, dbSet, checkPin, readBody, send } from './_db.js';

// Estado del overlay nuevo. Usa su propia llave para no tocar el marcador actual.
const KEY = 'estado_nuevo';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const s = await dbGet(KEY);
      return send(res, 200, { ok: true, state: s ? JSON.parse(s) : null });
    }
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method' });
    const body = await readBody(req);
    if (!(await checkPin(body.pin))) return send(res, 401, { ok: false, error: 'PIN incorrecto.' });
    const st = body.state;
    if (!st || typeof st !== 'object' || Array.isArray(st)) return send(res, 400, { ok: false, error: 'state' });
    st.v = Date.now();
    const json = JSON.stringify(st);
    if (json.length > 20000) return send(res, 413, { ok: false, error: 'Demasiado grande.' });
    await dbSet(KEY, json);
    return send(res, 200, { ok: true, v: st.v });
  } catch (e) {
    if (e.message === 'NO_DB') return send(res, 503, { ok: false, error: 'NO_DB' });
    return send(res, 500, { ok: false, error: 'Error del servidor.' });
  }
}
