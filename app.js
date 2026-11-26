(() => {
  const STATE_KEY = 'ultria-timer-state-v1';
  const HISTORY_KEY = 'ultria-timer-history-v1';
  const PICK_KEY = 'ultria-timer-clickup-pick-v1';
  const OPEN_KEY = 'ultria-timer-clickup-open-v1';
  // Each person's ClickUp token and space, kept only in this browser and sent with every request.
  const CFG_KEY = 'ultria-timer-clickup-config-v1';
  try { localStorage.removeItem('ultria-timer-access-key-v1'); } catch {} // Old access-key scheme, no longer used.

  const $ = id => document.getElementById(id);
  const el = {
    task: $('task'), taskErr: $('task-error'), suggestions: $('task-suggestions'),
    status: $('status'), statusText: $('status-text'), clock: $('clock'),
    pauseCount: $('pause-count'), pauseTime: $('pause-time'), startedAt: $('started-at'),
    main: $('btn-main'), mainText: $('btn-main-text'), iconPlay: $('icon-play'), iconPause: $('icon-pause'),
    reset: $('btn-reset'), discard: $('btn-discard'),
    segments: $('segments'), segmentList: $('segment-list'),
    summary: $('summary'), summaryEmpty: $('summary-empty'),
    history: $('history'), historyEmpty: $('history-empty'),
    exportBtn: $('btn-export'), clearBtn: $('btn-clear'),
    cuMsg: $('cu-msg'), cuBody: $('cu-body'), cuRefresh: $('cu-refresh'), cuSettings: $('cu-settings'), cuConfig: $('cu-config'), cuToken: $('cu-token'), cuSpace: $('cu-space'),
    cuFindSpaces: $('cu-find-spaces'), cuForget: $('cu-forget'), cuConfigMsg: $('cu-config-msg'),
    cuClient: $('cu-client'), cuProject: $('cu-project'), cuSearch: $('cu-search'),
    cuList: $('cu-list'), cuCount: $('cu-count'),
    cuTreeTools: $('cu-tree-tools'), cuExpandAll: $('cu-expand-all'), cuCollapseAll: $('cu-collapse-all'),
    linked: $('linked'), linkedPath: $('linked-path'), linkedEst: $('linked-est'), linkedUrl: $('linked-url'), linkedClear: $('linked-clear'),
    progress: $('progress'), progActual: $('prog-actual'), progEst: $('prog-est'), progPct: $('prog-pct'), progBar: $('prog-bar'),
  };

  const load = (k, fallback) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  // segments: [{start, end|null}] — elapsed = sum of segment durations
  // link: the ClickUp task this measurement belongs to, or null for free-text tasks
  const emptyState = () => ({ task: '', segments: [], link: null });
  let state = { ...emptyState(), ...load(STATE_KEY, {}) };
  // Opens empty: a task is only restored when a measurement is still in progress.
  if (!state.segments.length) state = emptyState();
  let history = load(HISTORY_KEY, []);
  el.task.value = state.task || '';

  const isRunning = () => state.segments.length > 0 && state.segments[state.segments.length - 1].end == null;
  const hasTime = () => state.segments.length > 0;
  const elapsed = (now = Date.now()) => state.segments.reduce((a, s) => a + ((s.end ?? now) - s.start), 0);
  const pausedMs = (now = Date.now()) => {
    let p = 0;
    for (let i = 1; i < state.segments.length; i++) p += state.segments[i].start - state.segments[i - 1].end;
    if (state.segments.length && !isRunning()) p += now - state.segments[state.segments.length - 1].end;
    return p;
  };

  const pad = n => String(n).padStart(2, '0');
  const fmt = ms => { const t = Math.floor(ms / 1000); return `${pad(Math.floor(t / 3600))}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`; };
  const fmtHuman = ms => {
    const t = Math.round(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
    if (h) return `${h} h ${pad(m)} min`;
    if (m) return `${m} min ${pad(s)} s`;
    return `${s} s`;
  };
  const fmtHours = ms => `${(Math.round(ms / 36000) / 100).toLocaleString('es-UY', { maximumFractionDigits: 2 })} h`;
  const fmtTime = ts => new Date(ts).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  const fmtDate = ts => new Date(ts).toLocaleDateString('es-AR', { day: '2-digit', month: 'short' });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Real time already logged for a ClickUp task, plus the measurement in progress if it is linked to it.
  const actualFor = id => history.reduce((a, r) => a + (r.clickup?.id === id ? r.duration : 0), 0)
    + (state.link?.id === id ? elapsed() : 0);

  function renderClock() {
    const ms = elapsed();
    el.clock.innerHTML = `${fmt(ms)}<span class="ms">.${Math.floor((ms % 1000) / 100)}</span>`;
    el.pauseTime.textContent = fmt(pausedMs());
    renderTitle(ms);
    renderProgress();
  }

  // Tab title: the task and its time while working on it, the site name when nothing is being timed.
  const SITE_TITLE = 'Cronómetro · Ultria Labs';
  function renderTitle(ms) {
    const task = el.task.value.trim() || 'Sin nombre';
    const t = !hasTime() ? SITE_TITLE : isRunning() ? `▶ ${fmt(ms)} · ${task}` : `⏸ ${fmt(ms)} · ${task} (en pausa)`;
    if (document.title !== t) document.title = t;
  }

  function renderProgress() {
    const l = state.link;
    el.progress.hidden = !l;
    if (!l) return;
    const actual = actualFor(l.id);
    el.progActual.textContent = fmt(actual);
    el.progEst.textContent = l.estimateMs ? fmtHours(l.estimateMs) : 'sin estimación';
    if (l.estimateMs) {
      const pct = actual / l.estimateMs * 100;
      el.progPct.textContent = `${Math.floor(pct)} % del estimado`;
      el.progBar.style.width = `${Math.min(100, pct)}%`;
      el.progress.dataset.over = pct > 100 ? 'true' : 'false';
    } else {
      el.progPct.textContent = '';
      el.progBar.style.width = '0';
      el.progress.dataset.over = 'false';
    }
  }

  function renderControls() {
    const running = isRunning(), started = hasTime();
    el.status.dataset.state = running ? 'running' : started ? 'paused' : 'idle';
    el.statusText.textContent = running ? 'En curso' : started ? 'En pausa' : 'Listo para empezar';
    el.mainText.textContent = running ? 'Pausar' : started ? 'Continuar' : 'Iniciar';
    el.main.setAttribute('aria-pressed', running ? 'true' : 'false');
    el.iconPlay.toggleAttribute('hidden', running); el.iconPause.toggleAttribute('hidden', !running); // SVG has no .hidden property
    el.reset.disabled = !started; el.discard.disabled = !started;
    el.pauseCount.textContent = Math.max(0, state.segments.length - 1) + (started && !running ? 1 : 0);
    el.startedAt.textContent = started ? fmtTime(state.segments[0].start) : '—';

    el.segments.hidden = state.segments.length === 0;
    el.segmentList.innerHTML = state.segments.map((s, i) =>
      `<li><span>Tramo ${i + 1} · ${fmtTime(s.start)} – ${s.end ? fmtTime(s.end) : 'ahora'}</span><span data-seg="${i}">${fmt((s.end ?? Date.now()) - s.start)}</span></li>`
    ).join('');
  }

  function renderLinked() {
    const l = state.link;
    el.linked.hidden = !l;
    if (l) {
      el.linkedPath.textContent = `${l.client} · ${l.project} · ${l.path}`;
      el.linkedEst.textContent = l.estimateMs ? `Estimado: ${fmtHours(l.estimateMs)}${l.estimateRollup ? ' (suma de subtareas pendientes)' : ''}` : 'Sin estimación en ClickUp';
      el.linkedUrl.href = l.url;
    }
    renderProgress();
  }

  function renderHistory() {
    el.historyEmpty.hidden = history.length > 0;
    el.exportBtn.disabled = el.clearBtn.disabled = history.length === 0;
    el.history.innerHTML = history.map(r => `
      <li>
        <span class="task">${esc(r.task)}<span class="when">${fmtDate(r.start)} · ${fmtTime(r.start)} – ${fmtTime(r.end)}</span>${r.clickup ? `<span class="tag">${esc(r.clickup.client)} · ${esc(r.clickup.label)}</span>` : ''}</span>
        <span class="dur">${fmt(r.duration)}<small>${r.pauses} ${r.pauses === 1 ? 'pausa' : 'pausas'}${r.pausedMs ? ' · ' + fmtHuman(r.pausedMs) : ''}</small></span>
        <button class="btn btn-ghost btn-icon" type="button" data-del="${r.id}" aria-label="Borrar medición de ${esc(r.task)}">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
        </button>
      </li>`).join('');

    const totals = new Map();
    for (const r of history) {
      const t = totals.get(r.task) || { total: 0, count: 0 };
      t.total += r.duration; t.count++; totals.set(r.task, t);
    }
    const rows = [...totals.entries()].sort((a, b) => b[1].total - a[1].total);
    const max = rows.length ? rows[0][1].total : 1;
    el.summaryEmpty.hidden = rows.length > 0;
    el.summary.innerHTML = rows.map(([name, t]) => `
      <li>
        <span class="node" aria-hidden="true"></span>
        <span class="name">${esc(name)}<small>${t.count} ${t.count === 1 ? 'medición' : 'mediciones'} · promedio ${fmtHuman(t.total / t.count)}</small></span>
        <span class="total">${fmt(t.total)}</span>
        <span class="bar" aria-hidden="true"><span style="width:${Math.max(2, (t.total / max) * 100)}%"></span></span>
      </li>`).join('');

    el.suggestions.innerHTML = [...totals.keys()].map(n => `<option value="${esc(n)}">`).join('');
    renderProgress();
  }

  function persist() { state.task = el.task.value; save(STATE_KEY, state); }

  function toggle() {
    const now = Date.now();
    if (isRunning()) state.segments[state.segments.length - 1].end = now;
    else state.segments.push({ start: now, end: null });
    persist(); renderControls(); renderClock();
  }

  function validateTask() {
    const ok = el.task.value.trim().length > 0;
    el.task.setAttribute('aria-invalid', ok ? 'false' : 'true');
    el.taskErr.classList.toggle('show', !ok);
    if (!ok) el.task.focus();
    return ok;
  }

  function saveAndReset() {
    if (!hasTime() || !validateTask()) return;
    const now = Date.now();
    const segs = state.segments.map(s => ({ start: s.start, end: s.end ?? now }));
    const last = segs[segs.length - 1];
    history.unshift({
      id: now.toString(36) + Math.random().toString(36).slice(2, 6),
      task: el.task.value.trim(),
      clickup: state.link,
      start: segs[0].start,
      end: last.end,
      duration: segs.reduce((a, s) => a + s.end - s.start, 0),
      pauses: segs.length - 1,
      pausedMs: segs.slice(1).reduce((a, s, i) => a + s.start - segs[i].end, 0),
      segments: segs,
    });
    save(HISTORY_KEY, history);
    state = { task: el.task.value, segments: [], link: state.link };
    persist(); renderAll();
  }

  function discard() {
    if (!hasTime()) return;
    if (!window.confirm('¿Descartar esta medición sin guardarla?')) return;
    state.segments = []; persist(); renderAll();
  }

  // The first four columns match the "## Registro" table of docs/seguimiento/horas.md in the client repo.
  function exportCsv() {
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const iso = ts => new Date(ts).toLocaleString('sv-SE');
    const dmy = ts => { const d = new Date(ts); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
    const dec = n => n.toFixed(2).replace('.', ',');
    const head = ['Fecha', 'Sub punto', 'Horas', 'Nota', 'Cliente', 'Proyecto', 'Tarea', 'ID ClickUp', 'Estimado (h)',
      'Inicio', 'Fin', 'Duración (hh:mm:ss)', 'Duración (minutos)', 'Pausas', 'Tiempo en pausa (minutos)'];
    const lines = [head.map(q).join(',')];
    for (const r of [...history].reverse()) {
      const c = r.clickup;
      lines.push([
        dmy(r.start), c ? c.label : '', dec(r.duration / 3600000), '',
        c?.client, c?.project, r.task, c?.id, c?.estimateMs ? dec(c.estimateMs / 3600000) : '',
        iso(r.start), iso(r.end), fmt(r.duration), dec(r.duration / 60000), r.pauses, dec(r.pausedMs / 60000),
      ].map(q).join(','));
    }
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ultria-tiempos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  }

  function renderAll() { renderControls(); renderClock(); renderHistory(); renderLinked(); }

  // ---- ClickUp (read through server.js; the token never reaches the browser) ----

  let clients = [];
  let pick = load(PICK_KEY, { client: null, project: null });
  // Expanded parent tasks. Starts collapsed (services only); remembered per browser.
  const open = new Set(load(OPEN_KEY, []));
  const saveOpen = () => save(OPEN_KEY, [...open]);

  function cuMessage(html, tone) {
    el.cuMsg.hidden = !html;
    el.cuMsg.innerHTML = html || '';
    el.cuMsg.dataset.tone = tone || '';
  }

  // Sub point label for horas.md: "A / <name>" under a service ("A. ..."), so the log never hits an
  // ambiguous name; anything outside the estimate (pendings) is "Fuera de estimación: <name>".
  function prepare(project) {
    const byId = new Map(project.tasks.map(t => [t.id, { ...t, children: [] }]));
    const roots = [];
    for (const t of byId.values()) (t.parent && byId.has(t.parent) ? byId.get(t.parent).children : roots).push(t);
    const order = list => list.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'es'));
    const flat = [];
    const walk = (list, depth, chain, ancestors = []) => order(list).forEach(t => {
      t.depth = depth; t.chain = [...chain, t.name]; t.ancestors = ancestors;
      const top = t.chain[0], key = /^([A-Z])\.\s/.exec(top)?.[1];
      t.label = !key ? `Fuera de estimación: ${t.name}` : depth === 0 ? key : `${key} / ${t.name}`;
      flat.push(t); walk(t.children, depth + 1, t.chain, [...ancestors, t.id]);
    });
    walk(roots, 0, []);
    const sum = t => t.children.reduce((a, c) => a + (c.estimateMs || sum(c)), 0);
    for (const t of flat) if (!t.estimateMs && t.children.length) { t.rollup = sum(t); }
    return flat;
  }

  const currentClient = () => clients.find(c => c.id === pick.client) || clients[0];
  const currentProject = () => { const c = currentClient(); return c && (c.projects.find(p => p.id === pick.project) || c.projects[0]); };

  function renderPicker() {
    const c = currentClient(), p = currentProject();
    el.cuClient.innerHTML = clients.map(x => `<option value="${x.id}"${x === c ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
    el.cuProject.innerHTML = (c?.projects || []).map(x => `<option value="${x.id}"${x === p ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
    el.cuProject.disabled = !c || c.projects.length < 2;
    renderTaskList();
  }

  const CHEVRON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';

  // Searching shows a flat list of every match; otherwise rows follow the expanded tree.
  function renderTaskList(focus) {
    const p = currentProject();
    const flat = p ? prepare(p) : [];
    const q = el.cuSearch.value.trim().toLowerCase();
    const rows = q ? flat.filter(t => t.chain.join(' ').toLowerCase().includes(q)) : flat.filter(t => t.ancestors.every(id => open.has(id)));
    el.cuTreeTools.hidden = !!q || !flat.some(t => t.children.length);
    el.cuList.innerHTML = rows.length ? rows.map(t => {
      const est = t.estimateMs || t.rollup, parent = t.children.length > 0 && !q, isOpen = open.has(t.id);
      const toggle = parent
        ? `<button type="button" class="cu-toggle" data-toggle="${t.id}" aria-expanded="${isOpen}" aria-label="${isOpen ? 'Contraer' : 'Expandir'} ${esc(t.name)} (${t.children.length} subtareas)">${CHEVRON}</button>`
        : '<span class="cu-toggle" aria-hidden="true"></span>';
      return `<li class="cu-item${t.children.length ? ' is-parent' : ''}" style="--depth:${q ? 0 : t.depth}">${toggle}
        <button type="button" class="cu-pick" data-cu="${t.id}" aria-pressed="${state.link?.id === t.id}">
          <span class="cu-name">${esc(q && t.depth ? t.chain.join(' › ') : t.name)}${parent && !isOpen ? ` <span class="cu-kids">· ${t.children.length}</span>` : ''}</span>
          <span class="cu-meta">${est ? `<span>${fmtHours(est)}</span>` : ''}<span class="cu-status" style="--dot:${esc(t.color || '')}">${esc(t.status)}</span></span>
        </button></li>`;
    }).join('') : `<li class="cu-empty">${q ? 'Ninguna tarea pendiente coincide con la búsqueda.' : 'Este proyecto no tiene tareas pendientes.'}</li>`;
    if (focus) el.cuList.querySelector(focus)?.focus();
    const leaves = flat.filter(t => !t.children.length).length;
    el.cuCount.textContent = p ? `${flat.length} tareas sin terminar (${leaves} sin subtareas) en ${p.name}.` : '';
  }

  function link(id) {
    const c = currentClient(), p = currentProject();
    const t = prepare(p).find(x => x.id === id);
    if (!t) return;
    state.link = {
      id: t.id, name: t.name, client: c.name, project: p.name, path: t.chain.join(' › '), label: t.label,
      estimateMs: t.estimateMs || t.rollup || null, estimateRollup: !t.estimateMs && !!t.rollup, url: t.url,
    };
    el.task.value = t.name;
    el.task.setAttribute('aria-invalid', 'false'); el.taskErr.classList.remove('show');
    persist(); renderLinked(); renderTaskList(`[data-cu="${id}"]`);
  }

  function setOpen(id, value) {
    if (value === open.has(id)) return false;
    value ? open.add(id) : open.delete(id); saveOpen(); return true;
  }

  // Keep the linked task visible when the list opens collapsed.
  function revealLinked() {
    const p = currentProject(), id = state.link?.id;
    const t = id && p ? prepare(p).find(x => x.id === id) : null;
    if (t) { t.ancestors.forEach(a => open.add(a)); saveOpen(); }
  }

  function unlink() { state.link = null; persist(); renderLinked(); renderTaskList(); }

  let cfg = load(CFG_KEY, { token: '', space: '', spaceName: '' });
  const cfgHeaders = (c = cfg) => ({ ...(c.token ? { 'X-ClickUp-Token': c.token } : {}), ...(c.space ? { 'X-ClickUp-Space': c.space } : {}) });

  function toggleSettings(show = el.cuConfig.hidden) {
    el.cuConfig.hidden = !show;
    el.cuSettings.setAttribute('aria-expanded', String(show));
    if (!show) return;
    el.cuToken.value = cfg.token || '';
    el.cuSpace.innerHTML = cfg.space
      ? `<option value="${esc(cfg.space)}">${esc(cfg.spaceName || cfg.space)}</option>`
      : '<option value="">Primero buscá tus spaces</option>';
    configMessage('');
    (cfg.token ? el.cuFindSpaces : el.cuToken).focus();
  }

  function configMessage(text, tone) { el.cuConfigMsg.textContent = text; el.cuConfigMsg.dataset.tone = tone || ''; }

  async function findSpaces() {
    const token = el.cuToken.value.trim();
    if (!token) { configMessage('Pegá tu token primero.', 'error'); el.cuToken.focus(); return; }
    el.cuFindSpaces.disabled = true; configMessage('Buscando spaces…');
    try {
      const r = await fetch('/api/clickup?spaces=1', { headers: cfgHeaders({ token }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.message || `Error ${r.status}`);
      if (!data.spaces.length) { configMessage('Ese token no ve ningún space.', 'error'); return; }
      const multi = new Set(data.spaces.map(s => s.workspace)).size > 1;
      el.cuSpace.innerHTML = data.spaces.map(s =>
        `<option value="${esc(s.id)}"${s.id === cfg.space ? ' selected' : ''}>${esc(multi ? `${s.workspace} · ${s.name}` : s.name)}</option>`).join('');
      configMessage(`${data.spaces.length} ${data.spaces.length === 1 ? 'space encontrado' : 'spaces encontrados'}. Elegí el que tiene las carpetas de clientes.`);
      el.cuSpace.focus();
    } catch (e) {
      configMessage(e.message || 'No se pudo consultar ClickUp.', 'error');
    } finally { el.cuFindSpaces.disabled = false; }
  }

  async function loadClickUp(refresh) {
    if (location.protocol === 'file:') {
      cuMessage('Para ver tus tareas de ClickUp, abrí el cronómetro con <code>node server.js</code> y entrá a <code>http://localhost:4747</code>.');
      return;
    }
    el.cuRefresh.disabled = true;
    cuMessage(refresh ? 'Actualizando tareas…' : 'Cargando tareas de ClickUp…');
    try {
      const r = await fetch('/api/clickup' + (refresh ? '?refresh=1' : ''), { headers: cfgHeaders() });
      const data = await r.json().catch(() => ({}));
      // Missing or rejected credentials: ask for this person's token and space.
      if (['sin-token', 'sin-space', 'token-invalido', 'space-invalido'].includes(data.error)) {
        el.cuBody.hidden = true; el.cuRefresh.hidden = true;
        cuMessage(esc(data.message), data.error.endsWith('invalido') ? 'error' : '');
        if (el.cuConfig.hidden) toggleSettings(true);
        return;
      }
      if (!r.ok) throw new Error(data.message || `Error ${r.status}`);
      clients = data.clients.filter(c => c.projects.length);
      if (!clients.length) { cuMessage('No hay carpetas de clientes con proyectos en ClickUp.'); el.cuBody.hidden = true; return; }
      cuMessage(''); el.cuBody.hidden = false;
      revealLinked(); renderPicker();
    } catch (e) {
      cuMessage(esc(e.message || 'No se pudo leer ClickUp.'), 'error');
    } finally {
      el.cuRefresh.disabled = false;
      if (el.cuBody.hidden === false) el.cuRefresh.hidden = false;
    }
  }

  el.cuClient.addEventListener('change', () => { pick = { client: el.cuClient.value, project: null }; save(PICK_KEY, pick); renderPicker(); });
  el.cuProject.addEventListener('change', () => { pick = { ...pick, project: el.cuProject.value }; save(PICK_KEY, pick); renderTaskList(); });
  el.cuSearch.addEventListener('input', renderTaskList);
  el.cuRefresh.addEventListener('click', () => loadClickUp(true));
  el.cuSettings.addEventListener('click', () => toggleSettings());
  el.cuFindSpaces.addEventListener('click', findSpaces);
  el.cuConfig.addEventListener('submit', e => {
    e.preventDefault();
    const token = el.cuToken.value.trim(), opt = el.cuSpace.selectedOptions[0];
    if (!token) { configMessage('Pegá tu token de ClickUp.', 'error'); el.cuToken.focus(); return; }
    if (!opt?.value) { configMessage('Buscá tus spaces y elegí uno.', 'error'); el.cuFindSpaces.focus(); return; }
    cfg = { token, space: opt.value, spaceName: opt.textContent };
    save(CFG_KEY, cfg);
    toggleSettings(false);
    loadClickUp(true);
  });
  el.cuForget.addEventListener('click', () => {
    cfg = { token: '', space: '', spaceName: '' };
    try { localStorage.removeItem(CFG_KEY); } catch {}
    clients = []; el.cuBody.hidden = true;
    toggleSettings(false);
    loadClickUp(true);
  });
  el.cuList.addEventListener('click', e => {
    const tg = e.target.closest('[data-toggle]');
    if (tg) { setOpen(tg.dataset.toggle, !open.has(tg.dataset.toggle)); renderTaskList(`[data-toggle="${tg.dataset.toggle}"]`); return; }
    const b = e.target.closest('[data-cu]'); if (b) link(b.dataset.cu);
  });
  // Tree keys on a row: right arrow expands, left arrow collapses.
  el.cuList.addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const li = e.target.closest('.cu-item'), tg = li?.querySelector('[data-toggle]');
    if (!tg) return;
    e.preventDefault();
    const id = tg.dataset.toggle, focus = e.target.matches('[data-toggle]') ? `[data-toggle="${id}"]` : `[data-cu="${id}"]`;
    if (setOpen(id, e.key === 'ArrowRight')) renderTaskList(focus);
  });
  const allParents = () => { const p = currentProject(); return p ? prepare(p).filter(t => t.children.length).map(t => t.id) : []; };
  el.cuExpandAll.addEventListener('click', () => { allParents().forEach(id => open.add(id)); saveOpen(); renderTaskList(); });
  el.cuCollapseAll.addEventListener('click', () => { allParents().forEach(id => open.delete(id)); saveOpen(); renderTaskList(); });
  el.linkedClear.addEventListener('click', unlink);

  // ---- Events ----

  el.main.addEventListener('click', toggle);
  el.reset.addEventListener('click', saveAndReset);
  el.discard.addEventListener('click', discard);
  el.exportBtn.addEventListener('click', exportCsv);
  el.clearBtn.addEventListener('click', () => {
    if (!window.confirm('¿Borrar todo el historial? Esta acción no se puede deshacer.')) return;
    history = []; save(HISTORY_KEY, history); renderHistory();
  });
  el.history.addEventListener('click', e => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    history = history.filter(r => r.id !== b.dataset.del); save(HISTORY_KEY, history); renderHistory();
  });
  el.task.addEventListener('input', () => {
    // Typing a different name turns the measurement into a free-text task.
    if (state.link && el.task.value.trim() !== state.link.name) { state.link = null; renderLinked(); renderTaskList(); }
    persist();
    if (el.task.value.trim()) { el.task.setAttribute('aria-invalid', 'false'); el.taskErr.classList.remove('show'); }
  });
  el.task.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el.task.blur(); } });

  document.addEventListener('keydown', e => {
    if (e.target.closest('input, textarea, button, select, a') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space') { e.preventDefault(); toggle(); }
    else if (e.key === 'Enter') { e.preventDefault(); saveAndReset(); }
  });

  // Sync between tabs
  window.addEventListener('storage', e => {
    if (e.key === STATE_KEY) {
      state = { ...emptyState(), ...load(STATE_KEY, {}) };
      if (document.activeElement !== el.task) el.task.value = state.task || '';
      renderControls(); renderLinked(); renderTaskList();
    }
    if (e.key === HISTORY_KEY) { history = load(HISTORY_KEY, []); renderHistory(); }
  });

  let lastSegTick = 0;
  (function tick() {
    renderClock();
    if (isRunning() && Date.now() - lastSegTick > 1000) {
      lastSegTick = Date.now();
      const i = state.segments.length - 1, s = el.segmentList.querySelector(`[data-seg="${i}"]`);
      if (s) s.textContent = fmt(Date.now() - state.segments[i].start);
    } else if (!isRunning() && hasTime() && Date.now() - lastSegTick > 1000) {
      lastSegTick = Date.now(); el.pauseTime.textContent = fmt(pausedMs());
    }
    setTimeout(tick, 100);
  })();

  renderAll();
  loadClickUp(false);
})();
