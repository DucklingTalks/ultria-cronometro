#!/usr/bin/env node
// Ultria · cronómetro — servidor local
// Sirve el cronómetro y lee de ClickUp las tareas no terminadas de cada carpeta de cliente.
// El token queda en este proceso: el navegador nunca lo ve. Solo lectura: no escribe en ClickUp.
// Token y space: los que mande el navegador (X-ClickUp-Token / X-ClickUp-Space) o, si no, los del .env.
// En Vercel, el mismo endpoint lo sirve api/clickup.js (solo con los datos de cada persona).

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clickupResponse } from './lib/clickup.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ENV_FILE = path.join(HERE, '.env'); // Only this repo's .env: never another project's token.

// KEY=value lines of .env. Real environment variables win over the file.
function readEnvFile() {
  const out = {};
  if (!fs.existsSync(ENV_FILE)) return out;
  for (const line of fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    // [ \t]* (not \s*) so an empty "KEY=" line never swallows the next line.
    const m = line.match(/^[ \t]*([A-Z0-9_]+)[ \t]*=[ \t]*"?([^"\r\n]*)"?[ \t]*$/);
    if (m && m[2].trim()) out[m[1]] = m[2].trim();
  }
  return out;
}
const fileEnv = readEnvFile();
const env = (k) => process.env[k] || fileEnv[k];

const HOST = '127.0.0.1';
const PORT = Number(env('CRONOMETRO_PORT')) || 4747;
const SPACE = env('CLICKUP_SPACE_ID') || null;
const CACHE_MS = 5 * 60 * 1000;
const STATIC = { '/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js', '/styles.css': 'styles.css', '/favicon.svg': 'favicon.svg' };
const TYPES = { '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

function loadToken() {
  if (process.env.CLICKUP_TOKEN) return { token: process.env.CLICKUP_TOKEN, from: 'variable de entorno CLICKUP_TOKEN' };
  return fileEnv.CLICKUP_TOKEN ? { token: fileEnv.CLICKUP_TOKEN, from: '.env' } : { token: null, from: null };
}

const { token, from } = loadToken();
const messages = {
  missingToken: 'Configurá tu token de ClickUp, o definí CLICKUP_TOKEN en el .env de este repo y reiniciá el servidor.',
  missingSpace: 'Elegí el space de ClickUp, o definí CLICKUP_SPACE_ID en el .env de este repo y reiniciá el servidor.',
};

let cache = null; // Only for the .env configuration; browser-provided tokens are never cached.

async function clickup(req, url) {
  const hToken = req.headers['x-clickup-token']?.trim(), hSpace = req.headers['x-clickup-space']?.trim();
  const mode = url.searchParams.has('spaces') ? 'spaces' : 'clients';
  const fromEnv = !hToken && !hSpace && mode === 'clients';
  if (fromEnv && token && SPACE && !url.searchParams.has('refresh') && cache && Date.now() - cache.at < CACHE_MS) return { status: 200, body: cache.body };
  const res = await clickupResponse({ token: hToken || token, space: hSpace || SPACE, mode, messages });
  if (fromEnv && res.status === 200) cache = { at: Date.now(), body: res.body };
  return res;
}

const server = http.createServer(async (req, res) => {
  // Only answer requests addressed to this machine (blocks DNS rebinding from other sites).
  const host = (req.headers.host || '').replace(/:\d+$/, '');
  if (host !== '127.0.0.1' && host !== 'localhost') { res.writeHead(403).end(); return; }
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (req.method !== 'GET') { res.writeHead(405).end(); return; }

  if (url.pathname === '/api/clickup') {
    const { status, body } = await clickup(req, url);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
    return;
  }
  const file = STATIC[url.pathname];
  if (!file) { res.writeHead(404).end('No encontrado'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)], 'Cache-Control': 'no-cache' });
  fs.createReadStream(path.join(HERE, file)).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`Cronómetro en http://localhost:${PORT}`);
  const missing = [!token && 'CLICKUP_TOKEN', !SPACE && 'CLICKUP_SPACE_ID'].filter(Boolean);
  console.log(missing.length
    ? `ClickUp: falta ${missing.join(' y ')} en el .env; cada persona puede configurarlo desde la página (botón Configurar).`
    : `ClickUp: token leído de ${from}, space ${SPACE}.`);
});
