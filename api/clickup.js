// Ultria · cronómetro — función de Vercel: GET /api/clickup
// Cada persona usa su propio token y space: el navegador los manda en los headers X-ClickUp-Token y
// X-ClickUp-Space, y esta función solo los reenvía a ClickUp. No guarda nada, no cachea entre personas
// y no lee ningún token del entorno: así un CLICKUP_TOKEN cargado por error en Vercel nunca queda expuesto.
// GET /api/clickup?spaces=1 lista los spaces del token para elegir uno.

import { clickupResponse } from '../lib/clickup.js';

const json = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

export async function GET(request) {
  const url = new URL(request.url);
  const res = await clickupResponse({
    token: request.headers.get('x-clickup-token')?.trim(),
    space: request.headers.get('x-clickup-space')?.trim(),
    mode: url.searchParams.has('spaces') ? 'spaces' : 'clients',
    retryWaitMs: 5000,
  });
  return json(res.status, res.body);
}
