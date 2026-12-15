import { dbGet, dbSet, checkPin, readBody, send } from './_db.js';
import { LOGOS_DEF } from './_logos-def.js';

const okImg = (s) => typeof s === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s);

export default async function handler(req, res) {
  try {
    const raw = await dbGet('logos_clubes');
    const logos = raw ? JSON.parse(raw) : { ...LOGOS_DEF };
    if (req.method === 'GET') return send(res, 200, { ok: true, logos });
    if (req.method !== 'POST') return send(res, 405, { ok: false });
    const body = await readBody(req);
    if (!(await checkPin(body.pin))) return send(res, 401, { ok: false, error: 'PIN incorrecto.' });
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    if (!name) return send(res, 400, { ok: false, error: 'Falta el nombre del club.' });
    if (body.img === '' || body.img == null) delete logos[name];
    else if (okImg(body.img) && body.img.length <= 400000) logos[name] = body.img;
    else return send(res, 400, { ok: false, error: 'La imagen no sirve o es muy pesada.' });
    const json = JSON.stringify(logos);
    if (json.length > 4500000) return send(res, 413, { ok: false, error: 'Ya no caben más logos. Borra alguno.' });
    await dbSet('logos_clubes', json);
    return send(res, 200, { ok: true });
  } catch (e) {
    if (e.message === 'NO_DB') return send(res, 503, { ok: false, error: 'NO_DB' });
    return send(res, 500, { ok: false, error: 'Error del servidor.' });
  }
}
