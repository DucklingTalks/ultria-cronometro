// Ultria · cronómetro — función de Vercel: GET /api/clickup
// Lee de ClickUp las tareas no terminadas. Variables obligatorias en Vercel: CLICKUP_TOKEN, CLICKUP_SPACE_ID
// y ACCESS_KEY. Sin ACCESS_KEY no responde datos: el sitio es público y ClickUp es interno.

import { createHash, timingSafeEqual } from 'node:crypto';
import { clickupResponse } from '../lib/clickup.js';

const CACHE_MS = 60 * 1000;
let cache = null; // Per instance and short-lived; "Actualizar" (?refresh) always goes to ClickUp.

const json = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

// Constant-time comparison; hashing first makes both buffers the same length.
const sameKey = (a, b) => {
  const h = (s) => createHash('sha256').update(String(s)).digest();
  return timingSafeEqual(h(a), h(b));
};

export async function GET(request) {
  const key = process.env.ACCESS_KEY;
  if (!key) return json(503, { error: 'sin-clave', message: 'Falta ACCESS_KEY en las variables de entorno de Vercel. Sin clave, el cronómetro no muestra datos de ClickUp.' });
  if (!sameKey(request.headers.get('x-access-key') || '', key)) return json(401, { error: 'clave', message: 'Ingresá la clave de acceso para ver las tareas de ClickUp.' });

  const refresh = new URL(request.url).searchParams.has('refresh');
  if (!refresh && cache && Date.now() - cache.at < CACHE_MS) return json(200, cache.body);

  const res = await clickupResponse(process.env.CLICKUP_TOKEN, process.env.CLICKUP_SPACE_ID, {
    retryWaitMs: 5000,
    missingTokenMessage: 'Falta CLICKUP_TOKEN en las variables de entorno de Vercel.',
    missingSpaceMessage: 'Falta CLICKUP_SPACE_ID en las variables de entorno de Vercel.',
  });
  if (res.status === 200) cache = { at: Date.now(), body: res.body };
  return json(res.status, res.body);
}
