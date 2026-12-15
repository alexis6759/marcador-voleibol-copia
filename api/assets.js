import { dbGet, dbSet, checkPin, readBody, send } from './_db.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const a = await dbGet('assets');
      return send(res, 200, { ok: true, assets: a ? JSON.parse(a) : { home: '', away: '', sponsors: [] } });
    }
    if (req.method !== 'POST') return send(res, 405, { ok: false });
    const body = await readBody(req);
    if (!(await checkPin(body.pin))) return send(res, 401, { ok: false, error: 'PIN incorrecto.' });
    const a = body.assets || {};
    const okImg = (s) => typeof s === 'string' && (s === '' || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s));
    const clean = {
      home: okImg(a.home) ? a.home : '',
      away: okImg(a.away) ? a.away : '',
      sponsors: Array.isArray(a.sponsors) ? a.sponsors.filter(okImg).slice(0, 8) : []
    };
    const json = JSON.stringify(clean);
    if (json.length > 3500000) return send(res, 413, { ok: false, error: 'Las imágenes son muy pesadas.' });
    await dbSet('assets', json);
    return send(res, 200, { ok: true });
  } catch (e) {
    if (e.message === 'NO_DB') return send(res, 503, { ok: false, error: 'NO_DB' });
    return send(res, 500, { ok: false, error: 'Error del servidor.' });
  }
}
