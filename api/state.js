import { dbGet, dbSet, checkPin, hashPin, readBody, send } from './_db.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [state, pin] = await Promise.all([dbGet('state'), dbGet('pin')]);
      return send(res, 200, { ok: true, state: state ? JSON.parse(state) : null, hasPin: !!pin });
    }
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method' });
    const body = await readBody(req);

    if (body.op === 'setpin') {
      const pinOk = /^\d{4,8}$/.test(String(body.newPin || ''));
      if (!pinOk) return send(res, 400, { ok: false, error: 'El PIN debe tener de 4 a 8 números.' });
      const existing = await dbGet('pin');
      if (existing && !(await checkPin(body.pin))) return send(res, 401, { ok: false, error: 'PIN actual incorrecto.' });
      await dbSet('pin', hashPin(body.newPin));
      return send(res, 200, { ok: true });
    }
    if (body.op === 'check') {
      return send(res, 200, { ok: await checkPin(body.pin) });
    }
    if (!(await checkPin(body.pin))) return send(res, 401, { ok: false, error: 'PIN incorrecto.' });
    const st = body.state;
    if (!st || typeof st !== 'object') return send(res, 400, { ok: false, error: 'state' });
    st.v = Date.now();
    const json = JSON.stringify(st);
    if (json.length > 20000) return send(res, 413, { ok: false, error: 'Demasiado grande.' });
    await dbSet('state', json);
    return send(res, 200, { ok: true, v: st.v });
  } catch (e) {
    if (e.message === 'NO_DB') return send(res, 503, { ok: false, error: 'NO_DB' });
    return send(res, 500, { ok: false, error: 'Error del servidor.' });
  }
}
