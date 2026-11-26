// Ultria · cronómetro — lectura de ClickUp, compartida por server.js (local) y api/clickup.js (Vercel).
// Solo lectura: nunca escribe en ClickUp. El token lo pasa quien llama y nunca sale de este proceso.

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

// Same JSON shape for both servers: { status, body }. Token and space are both required.
export async function clickupResponse(token, space, opts) {
  if (!token) return { status: 503, body: { error: 'sin-token', message: opts?.missingTokenMessage || 'No hay token de ClickUp (CLICKUP_TOKEN).' } };
  if (!space) return { status: 503, body: { error: 'sin-space', message: opts?.missingSpaceMessage || 'Falta el space de ClickUp (CLICKUP_SPACE_ID).' } };
  try {
    return { status: 200, body: { fetchedAt: Date.now(), clients: await readClients(token, space, opts) } };
  } catch (e) {
    const auth = e.status === 401 || e.status === 403;
    return { status: 502, body: { error: auth ? 'token-invalido' : 'clickup', message: auth ? 'ClickUp rechazó el token. Revisá CLICKUP_TOKEN.' : e.message } };
  }
}
