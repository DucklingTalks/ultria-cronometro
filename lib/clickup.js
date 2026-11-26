// Ultria · cronómetro — lectura de ClickUp, compartida por server.js (local) y api/clickup.js (Vercel).
// Solo lectura: nunca escribe en ClickUp. El token lo pasa quien llama; acá no se guarda ni se registra.

// Personal tokens look like "pk_<digits>_<alphanumerics>"; space IDs are numeric. Anything else is rejected
// before it reaches a ClickUp URL or header.
const TOKEN_RE = /^[A-Za-z0-9_-]{10,200}$/;
const SPACE_RE = /^\d{1,30}$/;

function client(token, retryWaitMs) {
  return async function api(p) {
    for (let i = 0; i < 4; i++) {
      const r = await fetch('https://api.clickup.com/api/v2' + p, { headers: { Authorization: token } });
      if (r.status === 429) { await new Promise((res) => setTimeout(res, retryWaitMs)); continue; }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(`ClickUp respondió ${r.status} (${j.err || j.ECODE || 'sin detalle'})`), { status: r.status });
      return j;
    }
    throw new Error('ClickUp: demasiados reintentos (429).');
  };
}

// Folder = client, list = project. Returns every open task (any depth) of every list.
export async function readClients(token, space, { retryWaitMs = 15000 } = {}) {
  const api = client(token, retryWaitMs);
  const { folders } = await api(`/space/${space}/folder?archived=false`);
  const clients = [];
  for (const f of folders) {
    const projects = [];
    for (const l of f.lists || []) {
      const tasks = [];
      for (let page = 0; ; page++) {
        const r = await api(`/list/${l.id}/task?subtasks=true&include_closed=false&archived=false&page=${page}`);
        for (const t of r.tasks) {
          const type = t.status?.type;
          if (type === 'closed' || type === 'done') continue;
          tasks.push({
            id: t.id, name: t.name, parent: t.parent || null,
            status: t.status?.status || '', color: t.status?.color || '',
            estimateMs: t.time_estimate || null, url: t.url, order: Number(t.orderindex) || 0,
          });
        }
        if (r.last_page !== false || !r.tasks.length) break;
      }
      projects.push({ id: l.id, name: l.name, tasks });
    }
    clients.push({ id: f.id, name: f.name, projects });
  }
  return clients;
}

// Spaces the token can see, to pick one without hunting for its ID.
export async function readSpaces(token, { retryWaitMs = 15000 } = {}) {
  const api = client(token, retryWaitMs);
  const { teams } = await api('/team');
  const spaces = [];
  for (const t of teams || []) {
    const r = await api(`/team/${t.id}/space?archived=false`);
    for (const s of r.spaces || []) spaces.push({ id: s.id, name: s.name, workspace: t.name });
  }
  return spaces;
}

// Same { status, body } for both servers.
// mode "spaces" lists the token's spaces; otherwise reads the clients of `space`.
export async function clickupResponse({ token, space, mode, retryWaitMs, messages = {} }) {
  if (!token) return { status: 400, body: { error: 'sin-token', message: messages.missingToken || 'Configurá tu token de ClickUp.' } };
  if (!TOKEN_RE.test(token)) return { status: 400, body: { error: 'token-invalido', message: 'El token de ClickUp no tiene un formato válido.' } };
  try {
    if (mode === 'spaces') return { status: 200, body: { spaces: await readSpaces(token, { retryWaitMs }) } };
    if (!space) return { status: 400, body: { error: 'sin-space', message: messages.missingSpace || 'Elegí el space de ClickUp que tiene las carpetas de clientes.' } };
    if (!SPACE_RE.test(space)) return { status: 400, body: { error: 'space-invalido', message: 'El ID del space tiene que ser numérico.' } };
    return { status: 200, body: { fetchedAt: Date.now(), clients: await readClients(token, space, { retryWaitMs }) } };
  } catch (e) {
    const auth = e.status === 401 || e.status === 403;
    const missing = e.status === 404;
    return {
      status: 502,
      body: auth ? { error: 'token-invalido', message: 'ClickUp rechazó el token, o el token no tiene acceso a ese space.' }
        : missing ? { error: 'space-invalido', message: 'ClickUp no encontró ese space.' }
        : { error: 'clickup', message: e.message },
    };
  }
}
