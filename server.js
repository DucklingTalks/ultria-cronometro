#!/usr/bin/env node
// Ultria · cronómetro — servidor local
// Sirve el cronómetro y lee de ClickUp las tareas no terminadas de cada carpeta de cliente.
// El token queda en este proceso: el navegador nunca lo ve. Solo lectura: no escribe en ClickUp.
// En Vercel, el mismo endpoint lo sirve api/clickup.js (con clave de acceso).

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SPACE, clickupResponse } from './lib/clickup.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOST = '127.0.0.1';
const PORT = Number(process.env.CRONOMETRO_PORT) || 4747;
const SPACE = process.env.CLICKUP_SPACE_ID || DEFAULT_SPACE;
const ENV_FILE = path.join(HERE, '.env'); // Only this repo's .env: never another project's token.
const CACHE_MS = 5 * 60 * 1000;
const STATIC = { '/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js', '/styles.css': 'styles.css', '/favicon.svg': 'favicon.svg' };
const TYPES = { '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

function loadToken() {
  if (process.env.CLICKUP_TOKEN) return { token: process.env.CLICKUP_TOKEN, from: 'variable de entorno CLICKUP_TOKEN' };
  if (!fs.existsSync(ENV_FILE)) return { token: null, from: null };
  // [ \t]* (not \s*) so an empty "CLICKUP_TOKEN=" line never swallows the next line.
  const m = fs.readFileSync(ENV_FILE, 'utf8').match(/^[ \t]*CLICKUP_TOKEN[ \t]*=[ \t]*"?([^"\r\n]*)"?/m);
  return m && m[1].trim() ? { token: m[1].trim(), from: '.env' } : { token: null, from: null };
}

const { token, from } = loadToken();
const MISSING = 'No hay token de ClickUp. Definí CLICKUP_TOKEN como variable de entorno o en el archivo .env de este repo (copiá .env.example) y reiniciá el servidor.';

let cache = null;

async function clickup(refresh) {
  if (token && !refresh && cache && Date.now() - cache.at < CACHE_MS) return { status: 200, body: cache.body };
  const res = await clickupResponse(token, SPACE, { missingTokenMessage: MISSING });
  if (res.status === 200) cache = { at: Date.now(), body: res.body };
  return res;
}

const server = http.createServer(async (req, res) => {
  // Only answer requests addressed to this machine (blocks DNS rebinding from other sites).
  const host = (req.headers.host || '').replace(/:\d+$/, '');
  if (host !== '127.0.0.1' && host !== 'localhost') { res.writeHead(403).end(); return; }
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (req.method !== 'GET') { res.writeHead(405).end(); return; }

  if (url.pathname === '/api/clickup') {
    const { status, body } = await clickup(url.searchParams.has('refresh'));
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
  console.log(token ? `ClickUp: token leído de ${from} (space ${SPACE}).` : 'ClickUp: ERROR, falta CLICKUP_TOKEN (variable de entorno o .env de este repo). El cronómetro funciona, pero sin tareas de ClickUp.');
});
