/* Lógica principal del estudiante: acceso, ruta de retos, cronómetro, ejecución, tutor y clasificación. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const LEVELS = window.CF_LEVELS;
  const R = window.CFReglas;
  const fmt = R.formatoTiempo;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const miles = (n) => Number(n || 0).toLocaleString('es-CO');

  // ---------------- comunicación con el servidor ----------------
  async function apiCall(path, opts) {
    opts = opts || {};
    const res = await fetch(new URL(path.replace(/^\//, ''), new URL('./', location.href)).href, {
      method: opts.method || (opts.body ? 'POST' : 'GET'), credentials: 'same-origin', keepalive: !!opts.keepalive,
      headers: { 'Content-Type': 'application/json', 'X-CF': '1' },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    let data = {}; try { data = await res.json(); } catch (e) { /* vacío */ }
    if (!res.ok) { const err = new Error(data.error || ('Error ' + res.status)); err.status = res.status; throw err; }
    return data;
  }

  // ---------------- utilidades de interfaz ----------------
  function toast(t, ms) { const el = $('toast'); el.innerHTML = t; el.classList.remove('hidden'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.add('hidden'), ms || 3500); }
  // Diálogo propio (confirmar o pedir un dato) sin usar alert/prompt del navegador
  function pedir(o) {
    return new Promise((resolve) => {
      const d = $('dlg');
      $('dlgTitle').textContent = o.titulo || '';
      $('dlgText').textContent = o.texto || '';
      const inp = $('dlgInput');
      inp.classList.toggle('hidden', !o.campo);
      inp.value = ''; inp.placeholder = o.placeholder || ''; inp.type = o.tipo || 'text';
      if (o.patron) inp.setAttribute('pattern', o.patron); else inp.removeAttribute('pattern');
      inp.required = !!o.campo;
      $('dlgOk').textContent = o.boton || 'Aceptar';
      $('dlgOk').classList.toggle('danger-btn', !!o.peligro);
      d.onclose = () => resolve(d.returnValue === 'si' ? (o.campo ? inp.value : true) : null);
      d.returnValue = '';
      d.showModal();
      if (o.campo) setTimeout(() => inp.focus(), 30);
    });
  }

  // ---------------- estado ----------------
  let MODO = 'cargando';   // 'servidor' (con base de datos) o 'practica' (sin servidor, solo este navegador)
  let ESTADO = null;       // respuesta de /api/estado
  let PERFIL = null;       // { estudiante, retos, desbloqueados, puntaje_total }
  let COLEGIOS = [];
  const CF = window.CF = { $, esc, fmt, miles, apiCall, toast, pedir, show: null, pintarRanking: null, get modo() { return MODO; }, get estado() { return ESTADO; }, get colegios() { return COLEGIOS; } };

  function recalcular(p) {
    const hechos = new Set(Object.keys(p.retos).filter(id => p.retos[id] && p.retos[id].completado));
    p.desbloqueados = [...R.desbloqueados(p.estudiante.ruta, hechos)];
    p.puntaje_total = Object.values(p.retos).reduce((a, r) => a + (r.completado ? r.puntaje || 0 : 0), 0);
    return p;
  }
  const vacio = () => ({ intentos: 0, pistas: 0, tiempo: 0, completado: false, tiempo_completado: null, puntaje: null, estrellas: [false, false, false], sin_pistas: null });
  const rec = (id) => (PERFIL.retos[id] = PERFIL.retos[id] || vacio());

  // Modo práctica: el mismo juego guardado en el navegador
  const PKEY = 'cf_practica_v2';
  const Local = {
    cargar() { try { return JSON.parse(localStorage.getItem(PKEY)); } catch (e) { return null; } },
    guardar() { try { if (MODO === 'practica' && PERFIL) localStorage.setItem(PKEY, JSON.stringify(PERFIL)); } catch (e) { /* sin almacenamiento */ } }
  };

  // Mismas operaciones con servidor o sin él
  const B = {
    async ubicar(puntaje) {
      if (MODO === 'servidor') return (PERFIL = await apiCall('/api/ubicacion', { body: { puntaje } }));
      if (!PERFIL.estudiante.ruta) PERFIL.estudiante.ruta = puntaje >= 2 ? 'directa' : 'exploradora';
      recalcular(PERFIL); Local.guardar(); return PERFIL;
    },
    async reloj(id, accion, keepalive) {
      if (MODO === 'servidor') return apiCall(`/api/retos/${id}/reloj`, { body: { accion }, keepalive });
      return { tiempo: null };
    },
    async pista(id) {
      if (MODO === 'servidor') { const r = await apiCall(`/api/retos/${id}/pista`, { body: {} }); PERFIL.retos[id] = r.progreso; return; }
      rec(id).pistas++; Local.guardar();
    },
    async intento(id, payload, local) {
      if (MODO === 'servidor') {
        try { return await apiCall(`/api/retos/${id}/intento`, { body: payload }); } catch (e) {
          if (e.status !== 409) throw e;
          await B.reloj(id, 'iniciar');            // el servidor se reinició: se vuelve a abrir el reto
          return apiCall(`/api/retos/${id}/intento`, { body: payload });
        }
      }
      // práctica: se aplica la misma regla de puntaje en el navegador
      const l = LEVELS.find(x => x.id === id);
      const r = rec(id); r.intentos++;
      let nuevo = false;
      if (local.ok) {
        const st = [true, local.size <= l.eficiencia.max, !!l.experto.check(local.code)];
        if (!r.completado) { nuevo = true; r.completado = true; r.tiempo_completado = Math.round(segundos()); r.sin_pistas = r.pistas === 0; }
        r.estrellas = r.estrellas.map((v, i) => v || st[i]);
        r.puntaje = R.puntaje(r.tiempo_completado, r.estrellas);
      }
      recalcular(PERFIL); Local.guardar();
      const sig = R.siguiente(PERFIL.estudiante.ruta, new Set(Object.keys(PERFIL.retos).filter(k => PERFIL.retos[k].completado)));
      return { ok: local.ok, nuevo, progreso: r, desbloqueados: PERFIL.desbloqueados, siguiente: sig ? sig.id : null };
    }
  };

  // ---------------- pantallas ----------------
  const screens = ['scrHome', 'scrPlace', 'scrMap', 'scrPlay', 'scrRank', 'scrPanel', 'scrAdmin'];
  function show(id) {
    if (id !== 'scrPlay') relojDetener();
    screens.forEach(s => $(s).classList.toggle('hidden', s !== id));
    if (renderer) renderer.stop();
    $('toast').classList.add('hidden');
    ['navMap', 'navRank', 'navPanel', 'navAdmin'].forEach(n => $(n).classList.remove('on'));
    if (id === 'scrHome') renderHome();
    if (id === 'scrMap') { $('navMap').classList.add('on'); renderRuta(); }
    if (id === 'scrRank') { $('navRank').classList.add('on'); renderRank(); }
    if (id === 'scrPanel') { $('navPanel').classList.add('on'); if (window.CFPanel) window.CFPanel.render(); }
    if (id === 'scrAdmin') { $('navAdmin').classList.add('on'); if (window.CFAdmin) window.CFAdmin.render(); }
    window.scrollTo(0, 0);
    updateWho();
  }
  CF.show = show;
  function updateWho() {
    if (!PERFIL) { $('who').textContent = ''; return; }
    const e = PERFIL.estudiante;
    $('who').innerHTML = MODO === 'servidor'
      ? `<b>${esc(e.seudonimo)}</b> · ${esc(e.grado_grupo)} · ${miles(PERFIL.puntaje_total)} pts`
      : `<b>${esc(e.seudonimo)}</b> · modo práctica · ${miles(PERFIL.puntaje_total)} pts`;
  }
  function irARuta() { if (!PERFIL) { toast('Primero entra con tu seudónimo.'); show('scrHome'); return; } show(PERFIL.estudiante.ruta ? 'scrMap' : 'scrPlace'); }
  $('goHome').onclick = () => show('scrHome');
  $('navMap').onclick = irARuta;
  $('navRank').onclick = () => {
    if (MODO !== 'servidor') { toast('La clasificación necesita el servidor del proyecto (en modo práctica no hay otros jugadores).'); return; }
    if (!PERFIL) { toast('Entra con tu seudónimo para ver la clasificación de tu colegio. Los docentes la ven en su panel.'); show('scrHome'); return; }
    show('scrRank');
  };
  $('navPanel').onclick = () => show('scrPanel');
  $('navAdmin').onclick = () => show('scrAdmin');
  // El botón «Administración» solo aparece con la sesión del administrador
  CF.marcarAdmin = (esAdmin) => { $('navAdmin').classList.toggle('hidden', !esAdmin); };

  // ---------------- inicio: entrar, registrarse o practicar ----------------
  // Buscadores de colegio (se escribe el nombre y la lista se va reduciendo)
  const BUS = {};
  document.querySelectorAll('.combo[data-for]:not(.combo-panel)').forEach(c => { BUS[c.dataset.for] = window.CFBuscador.Buscador(c); });
  CF.buscadores = BUS;
  function llenarColegios() {
    const items = COLEGIOS.map(c => ({ id: c.id, nombre: c.nombre, detalle: c.municipio && c.municipio !== 'Cúcuta' ? c.municipio : '' }));
    ['enColegio', 'reColegio', 'drColegio'].forEach(id => BUS[id] && BUS[id].setItems(items));
    try {
      const ult = localStorage.getItem('cf_colegio');
      if (ult && COLEGIOS.some(c => String(c.id) === ult)) { if (!$('enColegio').value) BUS.enColegio.set(ult); if (!$('reColegio').value) BUS.reColegio.set(ult); }
    } catch (e) { /* nada */ }
    $('sinColegios').classList.toggle('hidden', COLEGIOS.length > 0);
  }
  async function cargarColegios() {
    if (MODO !== 'servidor') return;
    try { COLEGIOS = (await apiCall('/api/colegios')).colegios; } catch (e) { COLEGIOS = []; }
    llenarColegios();
  }
  CF.cargarColegios = cargarColegios;
  function renderHome() {
    ['homeSesion', 'homeAcceso', 'homePractica'].forEach(id => $(id).classList.add('hidden'));
    if (MODO === 'cargando') return;
    if (PERFIL) {
      const e = PERFIL.estudiante;
      $('homeSesion').classList.remove('hidden');
      $('hsNombre').textContent = 'Hola, ' + e.seudonimo;
      const hechos = Object.values(PERFIL.retos).filter(r => r.completado).length;
      $('hsDetalle').textContent = MODO === 'servidor'
        ? `${e.colegio ? e.colegio.nombre : ''} · curso ${e.grado_grupo} · ${hechos} de ${LEVELS.length} retos · ${miles(PERFIL.puntaje_total)} puntos`
        : `Modo práctica (sin servidor) · ${hechos} de ${LEVELS.length} retos · ${miles(PERFIL.puntaje_total)} puntos`;
      return;
    }
    if (MODO === 'servidor') { $('homeAcceso').classList.remove('hidden'); return; }
    $('homePractica').classList.remove('hidden');
  }
  $('hsContinuar').onclick = irARuta;
  $('hsSalir').onclick = async () => {
    if (MODO === 'servidor') { try { await apiCall('/api/estudiantes/salir', { body: {} }); } catch (e) { /* nada */ } }
    else { const ok = await pedir({ titulo: '¿Cerrar el modo práctica?', texto: 'Se borrará el avance guardado en este navegador.', boton: 'Cerrar y borrar', peligro: true }); if (!ok) return; try { localStorage.removeItem(PKEY); } catch (e) { /* nada */ } }
    PERFIL = null; show('scrHome');
  };
  function tab(on) {
    $('tabEntrar').classList.toggle('on', on === 'entrar'); $('tabRegistro').classList.toggle('on', on === 'registro');
    $('formEntrar').classList.toggle('hidden', on !== 'entrar'); $('formRegistro').classList.toggle('hidden', on !== 'registro');
  }
  $('tabEntrar').onclick = () => tab('entrar');
  $('tabRegistro').onclick = () => tab('registro');
  function prevGrado() {
    const g = $('reGrado').value, gr = R.normalizarGrupo($('reGrupo').value);
    $('reGradoPrev').innerHTML = 'Tu curso se verá así: <b>' + (g && gr ? esc(R.etiquetaGrado(g, gr)) : '—') + '</b>';
  }
  $('reGrado').onchange = prevGrado; $('reGrupo').oninput = prevGrado;
  function errEn(id, msg) { $(id).textContent = msg; $(id).classList.toggle('hidden', !msg); }

  $('formEntrar').onsubmit = async (ev) => {
    ev.preventDefault(); errEn('enErr', '');
    if (!$('enColegio').value) return errEn('enErr', 'Escribe el nombre de tu colegio y elígelo de la lista.');
    try {
      PERFIL = await apiCall('/api/estudiantes/login', { body: { colegio_id: Number($('enColegio').value), seudonimo: $('enNick').value.trim(), pin: $('enPin').value } });
      try { localStorage.setItem('cf_colegio', $('enColegio').value); } catch (e) { /* nada */ }
      $('enPin').value = '';
      irARuta();
    } catch (e) { errEn('enErr', e.message); }
  };
  $('formRegistro').onsubmit = async (ev) => {
    ev.preventDefault(); errEn('reErr', '');
    if (!$('reColegio').value) return errEn('reErr', 'Escribe el nombre de tu colegio y elígelo de la lista.');
    if ($('rePin').value !== $('rePin2').value) return errEn('reErr', 'Los dos PIN no coinciden.');
    if (!R.normalizarGrupo($('reGrupo').value)) return errEn('reErr', 'El grupo debe ser un número (01, 02…) o una letra (A, B…).');
    try {
      PERFIL = await apiCall('/api/estudiantes/registro', { body: {
        colegio_id: Number($('reColegio').value), seudonimo: $('reNick').value.trim(), grado: Number($('reGrado').value),
        grupo: $('reGrupo').value, edad: $('reEdad').value, pin: $('rePin').value } });
      try { localStorage.setItem('cf_colegio', $('reColegio').value); } catch (e) { /* nada */ }
      $('rePin').value = $('rePin2').value = '';
      toast(`Cuenta creada: <b>${esc(PERFIL.estudiante.seudonimo)}</b> · ${esc(PERFIL.estudiante.grado_grupo)}. Recuerda tu PIN.`, 5000);
      show('scrPlace');
    } catch (e) { errEn('reErr', e.message); }
  };
  $('homePractica').onsubmit = (ev) => {
    ev.preventDefault();
    const nick = $('prNick').value.trim().replace(/\s+/g, '_');
    if (!nick) return;
    PERFIL = recalcular({ estudiante: { seudonimo: nick, edad: $('prEdad').value, ruta: null, grado_grupo: '—' }, retos: {}, desbloqueados: [], puntaje_total: 0 });
    Local.guardar();
    show('scrPlace');
  };

  // ---------------- prueba de ubicación ----------------
  $('placeForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const score = ['q1', 'q2', 'q3'].reduce((a, q) => a + Number(f.get(q)), 0);
    try { await B.ubicar(score); } catch (err) { toast(err.message); return; }
    const ruta = PERFIL.estudiante.ruta;
    const r = $('placeResult');
    r.classList.remove('hidden');
    r.innerHTML = ruta === 'directa'
      ? `<div class="route"><b>Ruta directa · código escrito</b><p class="muted">Acertaste ${score} de 3. Empiezas en el nivel 1, escribiendo Python. Los retos con bloques quedan abiertos para repasar.</p></div>`
      : `<div class="route"><b>Ruta exploradora · bloques</b><p class="muted">Acertaste ${score} de 3. Empiezas con bloques; cada bloque muestra su equivalente en Python para que pases al código cuando estés listo.</p></div>`;
    r.innerHTML += '<button class="primary" id="goMap">Ver mi ruta de retos →</button>';
    $('goMap').onclick = () => show('scrMap');
    e.target.classList.add('hidden');
    updateWho();
  };

  // ---------------- ruta de retos (con bloqueo) ----------------
  function renderRuta() {
    if (!PERFIL) return;
    const ruta = PERFIL.estudiante.ruta;
    if (!ruta) { show('scrPlace'); return; }
    $('routeLabel').textContent = ruta === 'directa' ? 'Ruta directa · empiezas en el nivel 1 (el nivel 0 queda de repaso)' : 'Ruta exploradora · empiezas en el nivel 0 con bloques';
    const ab = new Set(PERFIL.desbloqueados);
    const hechosSet = new Set(Object.keys(PERFIL.retos).filter(k => PERFIL.retos[k].completado));
    const sig = R.siguiente(ruta, hechosSet);
    const hechos = LEVELS.filter(l => hechosSet.has(l.id));
    const tTot = hechos.reduce((a, l) => a + (PERFIL.retos[l.id].tiempo_completado || 0), 0);
    $('routeStats').innerHTML = `
      <div><b>${hechos.length}/${LEVELS.length}</b><span>retos superados</span></div>
      <div><b>${miles(PERFIL.puntaje_total)}</b><span>puntos</span></div>
      <div><b>${hechos.length ? fmt(tTot / hechos.length) : '—'}</b><span>tiempo promedio</span></div>`;
    const cont = $('route'); cont.innerHTML = '';
    let i = 0;
    const niveles = [...new Set(LEVELS.map(l => l.nivel))].sort((x, y) => x - y);
    niveles.forEach(n => {
      const h = document.createElement('h3'); h.className = 'rsec';
      h.innerHTML = esc((window.CF_NIVELES[n] || {}).titulo || 'Nivel ' + n) + (window.CF_LECCIONES[n] ? ` <button class="mini lecc" data-n="${n}">📘 Lección</button>` : '');
      cont.appendChild(h);
      const bl = h.querySelector('.lecc'); if (bl) bl.onclick = () => mostrarLeccion(n);
      LEVELS.filter(l => l.nivel === n).forEach(l => {
        const r = PERFIL.retos[l.id];
        const done = r && r.completado, open = ab.has(l.id), next = sig && sig.id === l.id;
        const st = done ? 'done' : next ? 'next' : open ? 'open' : 'lock';
        const node = document.createElement('div');
        node.className = 'rnode st-' + st;
        node.style.setProperty('--x', String(Math.round(8 + 30 * (1 + Math.sin(i * 1.1)) / 2 * 1.6)));
        const estrellas = (r ? r.estrellas : [false, false, false]).map(x => `<span class="star ${x ? 'on' : ''}">★</span>`).join('');
        const extra = done ? `<span class="rmeta">⏱ ${fmt(r.tiempo_completado)} · <b>${miles(r.puntaje)}</b> pts</span>`
          : next ? '<span class="rmeta here">¡Aquí vas!</span>'
          : open ? `<span class="rmeta">${ruta === 'directa' && l.nivel === 0 ? 'Repaso opcional' : 'Disponible'}${r && r.intentos ? ' · ' + r.intentos + ' intento(s)' : ''}</span>`
          : '<span class="rmeta">Bloqueado: supera el reto anterior</span>';
        node.innerHTML = `<button class="rdot" aria-label="Reto ${l.id}">${st === 'lock' ? '🔒' : done ? '✓' : esc(l.id)}</button>
          <div class="rinfo"><span class="id">${esc(l.id)} · ${esc(l.concepto)}</span><b>${esc(l.titulo)}</b><span class="place">${esc(l.lugar)}</span><span>${estrellas}</span>${extra}</div>`;
        node.querySelector('.rdot').onclick = node.querySelector('.rinfo').onclick = () => {
          if (st === 'lock') {
            const idx = LEVELS.indexOf(l); const prev = LEVELS[idx - 1];
            toast(prev ? `Este reto se abre cuando superes «${esc(prev.titulo)}» (${prev.id}).` : 'Reto bloqueado.'); return;
          }
          openLevel(l);
        };
        cont.appendChild(node); i++;
      });
    });
    if (window.CF_LOCKED.length) {
      const h = document.createElement('h3'); h.className = 'rsec'; h.textContent = 'Próximos niveles (en desarrollo)'; cont.appendChild(h);
      window.CF_LOCKED.forEach(l => {
        const node = document.createElement('div');
        node.className = 'rnode st-future';
        node.style.setProperty('--x', String(Math.round(8 + 30 * (1 + Math.sin(i * 1.1)) / 2 * 1.6)));
        node.innerHTML = `<span class="rdot">🔒</span><div class="rinfo"><span class="id">Nivel ${l.nivel}</span><b>${esc(l.titulo)}</b><span class="place">${esc(l.lugar)}</span><span class="muted small">${esc(l.texto)}</span></div>`;
        cont.appendChild(node); i++;
      });
    }
    requestAnimationFrame(dibujarCamino);
  }
  // Línea del camino entre los retos (continua donde ya pasó, punteada donde falta)
  function dibujarCamino() {
    const wrap = document.querySelector('.routewrap'), svg = $('routeSvg');
    if (!wrap || $('scrMap').classList.contains('hidden')) return;
    const box = wrap.getBoundingClientRect();
    svg.setAttribute('width', box.width); svg.setAttribute('height', box.height);
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    const nodes = [...wrap.querySelectorAll('.rnode')];
    const pts = nodes.map(n => { const b = n.querySelector('.rdot').getBoundingClientRect(); return { x: b.left - box.left + b.width / 2, y: b.top - box.top + b.height / 2, done: n.classList.contains('st-done') }; });
    let html = '';
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k], my = (a.y + b.y) / 2;
      html += `<path d="M${a.x},${a.y} C${a.x},${my} ${b.x},${my} ${b.x},${b.y}" class="${a.done ? 'camino ok' : 'camino'}"/>`;
    }
    svg.innerHTML = html;
  }
  window.addEventListener('resize', () => { if (!$('scrMap').classList.contains('hidden')) dibujarCamino(); });

  // ---------------- cronómetro del reto ----------------
  const T = { id: null, base: 0, desde: 0, corre: false, hb: null, tick: null, fin: null };
  function segundos() { return T.base + (T.corre ? (performance.now() - T.desde) / 1000 : 0); }
  function pintarReloj() {
    if (!cur) return;
    const r = PERFIL && PERFIL.retos[cur.id];
    if (T.fin != null) {
      $('timer').classList.add('fin');
      $('tClock').textContent = fmt(T.fin);
      $('tScore').parentElement.innerHTML = `<b id="tScore">${miles(r && r.puntaje)}</b> pts · superado`;
      return;
    }
    $('timer').classList.remove('fin');
    const s = segundos();
    $('tClock').textContent = fmt(s);
    const pos = R.puntajePosible(s);
    $('tScore').parentElement.innerHTML = `<b id="tScore">${miles(pos)}</b> pts posibles`;
    $('timer').classList.toggle('bajo', pos <= 300);
  }
  function correr() {
    T.corre = true; T.desde = performance.now();
    clearInterval(T.tick); clearInterval(T.hb);
    T.tick = setInterval(pintarReloj, 250);
    T.hb = setInterval(latido, 15000);
  }
  async function relojIniciar(l) {
    relojDetener();
    T.id = l.id;
    const r = PERFIL.retos[l.id];
    if (r && r.completado) { T.fin = r.tiempo_completado; pintarReloj(); return; }
    T.fin = null; T.base = r ? r.tiempo || 0 : 0;
    correr(); pintarReloj();
    try {
      const x = await B.reloj(l.id, 'iniciar');
      if (x && x.tiempo != null && !x.completado && T.id === l.id) { T.base = x.tiempo; T.desde = performance.now(); }
    } catch (e) { if (e.status === 401) sesionPerdida(); }
  }
  async function latido() {
    if (!T.corre || !T.id) return;
    if (MODO === 'practica') { rec(T.id).tiempo = Math.round(segundos()); Local.guardar(); return; }
    try {
      const x = await B.reloj(T.id, 'latido');
      if (x && x.tiempo != null && T.corre && !x.completado) { T.base = x.tiempo; T.desde = performance.now(); }
    } catch (e) { if (e.status === 401) sesionPerdida(); }
  }
  function relojPausa() {
    if (!T.corre) return;
    T.base = segundos(); T.corre = false;
    clearInterval(T.tick); clearInterval(T.hb);
    if (MODO === 'practica') { if (T.id) { rec(T.id).tiempo = Math.round(T.base); Local.guardar(); } }
    else if (T.id) B.reloj(T.id, 'pausa', true).catch(() => { /* sin conexión */ });
  }
  function relojDetener() { relojPausa(); T.id = null; }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) relojPausa();
    else if (T.id && T.fin == null && !$('scrPlay').classList.contains('hidden')) {
      correr();
      B.reloj(T.id, 'iniciar').then(x => { if (x && x.tiempo != null && !x.completado) { T.base = x.tiempo; T.desde = performance.now(); } }).catch(() => { /* nada */ });
    }
  });
  window.addEventListener('pagehide', relojPausa);

  // ---------------- reto ----------------
  let renderer = null, editor = null, cur = null, mapIdx = 0, hintLevel = 0, running = false, lastError = null, iaOn = false;
  renderer = new CFRenderer($('cv'));
  window.addEventListener('resize', () => renderer.resize());
  editor = new CFBlocks.BlockEditor($('palette'), $('program'), onBlocksChange);

  const bKey = () => 'cf_borr_' + (MODO === 'servidor' && PERFIL ? 'e' + PERFIL.estudiante.id : 'local');
  function borradores() { try { return JSON.parse(localStorage.getItem(bKey())) || {}; } catch (e) { return {}; } }
  function guardarBorrador(id, v) { try { const b = borradores(); b[id] = v; localStorage.setItem(bKey(), JSON.stringify(b)); } catch (e) { /* nada */ } }

  function onBlocksChange() {
    if (!cur || cur.modo !== 'bloques') return;
    const { code } = editor.python();
    $('pyPreview').textContent = code;
    $('edCount').textContent = `${editor.count()} bloque(s) · meta de eficiencia: ${cur.eficiencia.max}`;
    guardarBorrador(cur.id, editor.program);
  }

  function openLevel(l) {
    if (!PERFIL.desbloqueados.includes(l.id)) { toast('Ese reto todavía está bloqueado.'); return; }
    cur = l; mapIdx = 0; hintLevel = 0; lastError = null;
    show('scrPlay');
    $('lvMeta').textContent = `Reto ${l.id} · ${l.concepto} · ${l.lugar}`;
    $('lvTitle').textContent = l.titulo;
    $('lvStory').textContent = l.historia;
    $('lvGoal').textContent = l.objetivo + (l.maps.length > 1 ? ' Se prueba en ' + l.maps.length + ' mapas.' : '');
    pintarAprende(l);
    renderStars();
    const tabs = $('mapTabs'); tabs.innerHTML = '';
    if (l.maps.length > 1) l.maps.forEach((m, i) => { const b = document.createElement('button'); b.textContent = 'Mapa ' + (i + 1); b.onclick = () => selectMap(i); tabs.appendChild(b); });
    selectMap(0);
    const isBlocks = l.modo === 'bloques';
    $('blockMode').classList.toggle('hidden', !isBlocks);
    $('codeMode').classList.toggle('hidden', isBlocks);
    $('edTitle').textContent = isBlocks ? 'Programa con bloques' : 'Programa en Python';
    const drafts = borradores();
    if (isBlocks) { editor.setAllowed(l.bloques); editor.load(drafts[l.id] || []); }
    else { ca.value = drafts[l.id] || l.starter || ''; updateGutter(); updateCodeCount(); }
    $('tutorFeed').innerHTML = '';
    const guided = PERFIL.estudiante.edad === 'menor';
    $('tutorMode').textContent = guided ? 'modo guiado' : (iaOn ? 'modo conversación' : 'modo guiado · sin conexión');
    $('askForm').classList.toggle('hidden', guided || !iaOn);
    const r = PERFIL.retos[l.id];
    say(r && r.completado
      ? `Ya superaste este reto en ${fmt(r.tiempo_completado)} (${miles(r.puntaje)} puntos). Puedes repetirlo para ganar las estrellas que te faltan; el tiempo ya no cambia.`
      : 'El cronómetro ya empezó: entre más rápido llegues a la meta, más puntos ganas. ' + (isBlocks
        ? 'Arma el programa con los bloques. Haz clic en un bloque para agregarlo o arrástralo. Para meter bloques dentro de «repetir», haz clic primero en su espacio.'
        : 'Escribe una instrucción por línea. Las líneas dentro de un for, while, if o def llevan 4 espacios de sangría (la tecla Tab los pone).'), 'info');
    updateHintBtn();
    $('console').classList.add('hidden');
    relojIniciar(l);
    if (window.CF_LECCIONES[l.nivel] && leccionPendiente(l.nivel)) setTimeout(() => mostrarLeccion(l.nivel), 250);
  }
  $('btnBack').onclick = () => show('scrMap');

  // Valores de los datos del reto escritos como en Python
  function dato(v) {
    if (typeof v === 'string') return '"' + v + '"';
    if (Array.isArray(v)) return '[' + v.map(dato).join(', ') + ']';
    if (v && typeof v === 'object') return '{' + Object.entries(v).map(([k, x]) => '"' + k + '": ' + dato(x)).join(', ') + '}';
    return String(v);
  }
  // Explicación del concepto, datos de cada mapa y condición obligatoria
  function pintarAprende(l) {
    let h = '';
    if (l.explicacion) h += `<details class="aprende" ${PERFIL && (PERFIL.retos[l.id] || {}).intentos ? '' : 'open'}><summary>📘 Lo nuevo en este reto</summary><p>${esc(l.explicacion)}</p>${l.ejemplo ? `<p class="muted small">Ejemplo (con otros datos):</p><pre>${esc(l.ejemplo)}</pre>` : ''}${window.CF_LECCIONES[l.nivel] ? `<button class="mini" id="btnLeccion">Ver la lección completa del nivel ${l.nivel}</button>` : ''}</details>`;
    const conDatos = l.maps.filter(m => m.datos || m.salida);
    if (conDatos.length) {
      h += '<div class="datos"><b>Datos del reto</b>' + l.maps.map((m, k) => {
        const lineas = Object.entries(m.datos || {}).map(([n, v]) => `${n} = ${dato(v)}`);
        if (m.salida) lineas.push('# debe imprimir: ' + m.salida.join(' / '));
        return `<div><span class="muted small">${l.maps.length > 1 ? 'Mapa ' + (k + 1) : 'Mapa'}</span><pre>${esc(lineas.join('\n'))}</pre></div>`;
      }).join('') + '<p class="muted small">Estas variables ya existen cuando empieza tu programa. Usa sus nombres, no los números: cada mapa trae datos distintos.</p></div>';
    }
    if (l.requisito) h += `<p class="req">✔ Obligatorio: ${esc(l.requisito.texto)}</p>`;
    $('lvAprende').innerHTML = h;
    const b = document.getElementById('btnLeccion'); if (b) b.onclick = () => mostrarLeccion(l.nivel);
  }
  // Mini-lección del nivel (se muestra sola la primera vez)
  function mostrarLeccion(n) {
    const L = window.CF_LECCIONES[n]; if (!L) return;
    $('lecTitulo').textContent = L.titulo;
    $('lecCuerpo').innerHTML = L.partes.map(p => `<h4>${esc(p.t)}</h4><p>${esc(p.x)}</p>${p.c ? `<pre>${esc(p.c)}</pre>` : ''}`).join('');
    $('dlgLeccion').showModal();
  }
  CF.mostrarLeccion = mostrarLeccion;
  function leccionPendiente(n) {
    const k = 'cf_lecc_' + (MODO === 'servidor' && PERFIL ? PERFIL.estudiante.id : 'local') + '_' + n;
    try { if (localStorage.getItem(k)) return false; localStorage.setItem(k, '1'); } catch (e) { /* nada */ }
    return true;
  }

  function selectMap(i) {
    mapIdx = i;
    [...$('mapTabs').children].forEach((b, k) => b.classList.toggle('on', k === i));
    renderer.setMap(cur.maps[i]);
  }
  function renderStars() {
    const r = PERFIL.retos[cur.id];
    const st = r ? r.estrellas : [false, false, false];
    const items = [['Llegar a la meta', st[0]], [cur.eficiencia.texto + ' (+50)', st[1]], [cur.experto.texto + ' (opcional, +50)', st[2]]];
    $('lvStars').innerHTML = items.map(([t, on]) => `<li class="${on ? 'on' : ''}"><span class="star ${on ? 'on' : ''}">★</span> ${esc(t)}</li>`).join('');
  }

  // ---------------- editor de código ----------------
  const ca = $('codeArea');
  function updateGutter(mark) {
    const n = Math.max(ca.value.split('\n').length, 1);
    let h = '';
    for (let i = 1; i <= n; i++) { const cls = mark && mark.line === i ? mark.cls : ''; h += cls ? `<span class="${cls}">${i}</span>\n` : i + '\n'; }
    $('gutter').innerHTML = h;
    $('gutter').scrollTop = ca.scrollTop;
  }
  function updateCodeCount() {
    if (!cur || cur.modo !== 'codigo') return;
    $('edCount').textContent = `${CFInterpreter.countLines(ca.value.replace(/^\s*#.*$/gm, ''))} línea(s) · meta de eficiencia: ${cur.eficiencia.max}`;
  }
  ca.addEventListener('input', () => { updateGutter(); updateCodeCount(); if (cur) guardarBorrador(cur.id, ca.value); });
  ca.addEventListener('scroll', () => { $('gutter').scrollTop = ca.scrollTop; });
  ca.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      ca.setRangeText('    ', ca.selectionStart, ca.selectionEnd, 'end');
      ca.dispatchEvent(new Event('input'));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const s = ca.selectionStart;
      const lineStart = ca.value.lastIndexOf('\n', s - 1) + 1;
      const line = ca.value.slice(lineStart, s);
      let ind = line.match(/^ */)[0];
      if (/:\s*$/.test(line)) ind += '    ';
      ca.setRangeText('\n' + ind, s, ca.selectionEnd, 'end');
      ca.dispatchEvent(new Event('input'));
    }
  });

  // ---------------- tutor ----------------
  function say(text, cls, pre) {
    const el = document.createElement('div');
    el.className = 'msg ' + (cls || '');
    el.textContent = text;
    if (pre) { const p = document.createElement('pre'); p.textContent = pre; el.appendChild(p); }
    $('tutorFeed').appendChild(el);
    $('tutorFeed').scrollTop = $('tutorFeed').scrollHeight;
  }
  function updateHintBtn() { $('hintLvl').textContent = hintLevel < 3 ? `(${hintLevel + 1} de 3)` : '(ya viste las 3)'; }
  $('btnHint').onclick = () => {
    if (!cur) return;
    if (hintLevel >= 3) { say('Ya viste todas las pistas de este reto. Compara la última con tu programa línea por línea.', 'hint'); return; }
    const p = cur.pistas[hintLevel];
    const labels = ['Pista 1 · idea', 'Pista 2 · más concreta', 'Pista 3 · casi la solución'];
    if (p.includes('\n')) say(labels[hintLevel] + ':', 'hint', p); else say(`${labels[hintLevel]}: ${p}`, 'hint');
    hintLevel++; updateHintBtn();
    B.pista(cur.id).catch(() => { /* se registra la próxima vez */ });
  };
  $('askForm').onsubmit = async (e) => {
    e.preventDefault();
    const q = $('askIn').value.trim(); if (!q) return;
    $('askIn').value = '';
    say(q, 'me');
    try {
      const code = cur.modo === 'bloques' ? editor.python().code : ca.value;
      const ans = await CFTutor.ask(q, { level: cur, code, lastError, ruta: PERFIL.estudiante.ruta });
      say(ans, 'hint');
      B.pista(cur.id).catch(() => { /* nada */ });
    } catch (err) { say('El tutor de IA no respondió. Usa el botón de pistas.', 'err'); }
  };

  // ---------------- ejecución ----------------
  $('btnReset').onclick = () => { renderer.stop(); selectMap(mapIdx); updateGutter(); if (editor) editor.render(); };
  $('btnRun').onclick = async () => {
    if (running) { renderer.stop(); return; }
    const isBlocks = cur.modo === 'bloques';
    let code, lineMap = {};
    if (isBlocks) { const py = editor.python(); code = py.code; lineMap = py.map; if (editor.count() === 0) { say('Todavía no hay bloques en el programa.', 'err'); return; } }
    else code = ca.value;
    const size = isBlocks ? editor.count() : CFInterpreter.countLines(code.replace(/^\s*#.*$/gm, ''));
    let results = null, errLocal = null;
    try { results = cur.maps.map(m => CFInterpreter.run(code, m)); }
    catch (err) { if (err instanceof CFInterpreter.CFError) errLocal = err; else throw err; }
    const mapasOk = !!results && results.every(x => x.success);
    const reqOk = !cur.requisito || cur.requisito.check(code);
    const okLocal = mapasOk && reqOk;
    // El servidor verifica el mismo programa mientras se ve la animación
    const reto = cur;
    const verif = B.intento(reto.id, isBlocks ? { bloques: editor.program } : { codigo: code }, { ok: okLocal, size, code }).catch(e => ({ error: e }));

    if (errLocal) {
      lastError = errLocal.message;
      say((errLocal.line ? `Línea ${errLocal.line}: ` : '') + errLocal.message, 'err');
      if (errLocal.kind === 'indentacion') say('En Python, las líneas que están dentro de un for, while, if o def llevan 4 espacios al inicio.', 'info');
      updateGutter({ line: errLocal.line, cls: 'err' });
      const v = await verif; aplicarResultado(reto, v, false);
      adapt();
      return;
    }
    running = true; $('btnRun').textContent = '■ Detener';
    const speed = Number($('speed').value);
    for (let i = 0; i < results.length; i++) {
      selectMap(i);
      await renderer.play(results[i].frames, speed, (f) => {
        if (isBlocks) editor.render(lineMap[f.line]);
        else updateGutter({ line: f.line, cls: 'run' });
      });
      if (renderer.stopped) break;
      if (!results[i].success) break;
      if (i < results.length - 1) await new Promise(r => setTimeout(r, 350));
    }
    running = false; $('btnRun').textContent = '▶ Ejecutar';
    if (isBlocks) editor.render(); else updateGutter();
    const out = results.flatMap((r, k) => (results.length > 1 && r.output.length ? [`— mapa ${k + 1} —`] : []).concat(r.output));
    $('console').classList.toggle('hidden', out.length === 0);
    $('console').textContent = out.length ? 'Salida de print():\n' + out.slice(0, 60).join('\n') : '';

    const v = await verif;
    if (cur !== reto) return;
    if (mapasOk && !reqOk) {
      lastError = 'Falta cumplir: ' + cur.requisito.texto;
      say('¡El dron llegó! Pero este reto tiene una condición obligatoria: ' + cur.requisito.texto + '.', 'err');
      say('La idea es practicar el concepto nuevo; mira la sección «Lo nuevo en este reto» y la pista 1.', 'info');
      aplicarResultado(reto, v, false);
      return;
    }
    if (!okLocal) {
      const d = CFTutor.diagnose(cur, results, { ruta: PERFIL.estudiante.ruta });
      lastError = d.msgs.join(' ');
      d.msgs.forEach((m, i) => say(m, i === 0 ? 'err' : 'info'));
      if (d.line && cur.modo === 'codigo') updateGutter({ line: d.line, cls: 'err' });
      aplicarResultado(reto, v, false);
      adapt();
      return;
    }
    aplicarResultado(reto, v, true, size);
  };

  function sesionPerdida() {
    relojDetener(); PERFIL = null;
    toast('Tu sesión se cerró (pasaron varias horas o el docente cambió tu PIN). Vuelve a entrar con tu seudónimo y PIN.', 6000);
    show('scrHome');
  }

  function aplicarResultado(reto, v, okLocal, size) {
    if (v && v.error) {
      if (v.error.status === 401) { sesionPerdida(); return; }
      say('No se pudo guardar este intento en el servidor (' + v.error.message + '). Revisa la conexión y vuelve a ejecutar.', 'err');
      return;
    }
    PERFIL.retos[reto.id] = v.progreso;
    PERFIL.desbloqueados = v.desbloqueados;
    recalcular(PERFIL);
    updateWho(); renderStars();
    if (!v.ok) {
      if (okLocal) say('El servidor no pudo confirmar la solución. Vuelve a ejecutar el programa.', 'err');
      return;
    }
    const r = v.progreso;
    T.fin = r.tiempo_completado; relojPausa(); pintarReloj();
    lastError = null;
    const l = reto;
    let msg = v.nuevo ? `¡Reto superado en ${fmt(r.tiempo_completado)}! Ganaste ${miles(r.puntaje)} puntos.` : `¡Funciona otra vez! Puntaje del reto: ${miles(r.puntaje)}.`;
    if (!r.estrellas[1]) msg += ` ¿Puedes lograrlo con ${l.eficiencia.max} ${l.modo === 'bloques' ? 'bloques' : 'líneas'} o menos? Ahora usas ${size}. (+50 puntos)`;
    else if (!r.estrellas[2]) msg += ` Reto experto opcional (+50): ${l.experto.texto.toLowerCase()}.`;
    else msg += ' Tres estrellas.';
    say(msg, 'ok');
    const next = v.siguiente && LEVELS.find(x => x.id === v.siguiente);
    if (v.nuevo && next) {
      toast(`Reto ${l.id} superado · se abrió el siguiente · <button class="primary" id="nextBtn">${esc(next.titulo)} →</button>`, 7000);
      const nb = document.getElementById('nextBtn'); if (nb) nb.onclick = () => { $('toast').classList.add('hidden'); openLevel(next); };
    } else if (v.nuevo && !next) {
      toast('¡Completaste todos los retos disponibles! Mira tu lugar en la clasificación general.', 7000);
    }
  }

  // Adaptación: tras 3 intentos fallidos sin pistas, el tutor ofrece ayuda
  function adapt() {
    const r = PERFIL.retos[cur.id] || vacio();
    if (r.intentos >= 3 && hintLevel === 0 && !r.completado) say(`Llevas ${r.intentos} intentos. Está bien equivocarse: así se depura. ¿Quieres una pista? Usa el botón «Pedir pista».`, 'hint');
    if (r.intentos >= 6 && !r.completado && cur.nivel === 1 && PERFIL.estudiante.ruta === 'directa') say('Si este reto se siente muy difícil, puedes repasar el mismo concepto con bloques en el nivel 0 y volver.', 'info');
  }

  // ---------------- clasificación ----------------
  let rkReto = LEVELS[0].id, rkAlcance = 'colegio';
  // Dibuja los dos Top 5: por reto (menor tiempo) y general (quienes terminaron todo, por promedio)
  function pintarRanking(el, data, opts) {
    opts = opts || {};
    const sel = opts.reto || rkReto;
    const fila = (x, cols) => `<tr class="${x.yo ? 'yo' : ''}"><td class="pos p${x.posicion}">${x.posicion}</td><td>${esc(x.seudonimo)}${x.yo ? ' <span class="tag">tú</span>' : ''}</td><td>${esc(x.grado)}</td>${cols}</tr>`;
    const lista = data.por_reto[sel] || [];
    const nivel = LEVELS.find(l => l.id === sel);
    let mio = '';
    if (opts.perfil && opts.perfil.retos[sel] && opts.perfil.retos[sel].completado && !lista.some(x => x.yo)) {
      const r = opts.perfil.retos[sel]; mio = `<p class="muted small">Tu marca en este reto: ⏱ ${fmt(r.tiempo_completado)} · ${miles(r.puntaje)} pts (todavía fuera del Top 5).</p>`;
    }
    el.innerHTML = `
      <div class="rkgrid">
        <div class="rkcol">
          <h3>Top 5 por reto · menor tiempo</h3>
          <div class="chips">${LEVELS.map(l => `<button data-r="${l.id}" class="${l.id === sel ? 'on' : ''}">${l.id}</button>`).join('')}</div>
          <p class="muted small">${esc(nivel.id)} · ${esc(nivel.titulo)}</p>
          ${lista.length ? `<table class="rk"><thead><tr><th>#</th><th>Seudónimo</th><th>Curso</th><th>Tiempo</th><th>Puntos</th></tr></thead><tbody>
            ${lista.map(x => fila(x, `<td>${fmt(x.tiempo)}</td><td>${miles(x.puntaje)}</td>`)).join('')}</tbody></table>` : '<p class="muted">Nadie ha superado este reto todavía.</p>'}
          ${mio}
        </div>
        <div class="rkcol">
          <h3>Top 5 general · completaron los ${LEVELS.length} retos</h3>
          <p class="muted small">Ordenado por el tiempo promedio por reto (menor es mejor).</p>
          ${data.general.length ? `<table class="rk"><thead><tr><th>#</th><th>Seudónimo</th><th>Curso</th><th>Promedio</th><th>Total</th><th>Puntos</th></tr></thead><tbody>
            ${data.general.map(x => fila(x, `<td>${fmt(x.tiempo_promedio)}</td><td>${fmt(x.tiempo_total)}</td><td>${miles(x.puntaje_total)}</td>`)).join('')}</tbody></table>` : '<p class="muted">Todavía nadie ha terminado todos los retos. ¡Puedes ser el primero!</p>'}
        </div>
      </div>`;
    el.querySelectorAll('.chips button').forEach(b => b.onclick = () => { if (opts.onReto) opts.onReto(b.dataset.r); else { rkReto = b.dataset.r; pintarRanking(el, data, opts); } });
  }
  CF.pintarRanking = pintarRanking;
  let rkData = null;
  async function renderRank() {
    $('rkColegio').textContent = PERFIL && PERFIL.estudiante.colegio ? 'Clasificación · ' + PERFIL.estudiante.colegio.nombre : 'Clasificación';
    [...$('rkAlcance').children].forEach(b => {
      b.classList.toggle('on', b.dataset.a === rkAlcance);
      if (b.dataset.a === 'grado') b.textContent = 'Grado ' + PERFIL.estudiante.grado;
      if (b.dataset.a === 'grupo') b.textContent = 'Curso ' + PERFIL.estudiante.grado_grupo;
    });
    $('rkBody').innerHTML = '<p class="muted">Cargando…</p>';
    try {
      rkData = await apiCall('/api/ranking?alcance=' + rkAlcance);
      pintarRanking($('rkBody'), rkData, { perfil: PERFIL });
    } catch (e) { if (e.status === 401) sesionPerdida(); else $('rkBody').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }
  [...$('rkAlcance').children].forEach(b => b.onclick = () => { rkAlcance = b.dataset.a; renderRank(); });

  // ---------------- canvas decorativo del inicio ----------------
  (function hero() {
    const cv = $('heroCanvas'); const g = cv.getContext('2d');
    const N = 9; let t = 0;
    const grid = ['~~~~~~~~~', '#.......#', '#.##.##.#', '#.#...#.#', '#...#...#', '#.#.#.#.#', '#.......#', '##.###.##', '#########'];
    const path = [[1, 1], [2, 1], [3, 1], [4, 1], [4, 2], [4, 3], [5, 3], [6, 3], [7, 3], [7, 4], [7, 5], [7, 6], [6, 6], [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [1, 5], [1, 4], [1, 3], [1, 2]];
    function frame() {
      if ($('scrHome').classList.contains('hidden')) { requestAnimationFrame(frame); return; }
      const s = cv.getBoundingClientRect().width; const dpr = devicePixelRatio || 1;
      if (!s) { requestAnimationFrame(frame); return; }
      if (cv.width !== Math.round(s * dpr)) { cv.width = cv.height = Math.round(s * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const T2 = s / N; t += 0.012;
      g.fillStyle = '#0E151C'; g.fillRect(0, 0, s, s);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const c = grid[y][x];
        g.fillStyle = c === '#' ? '#2A3744' : c === '~' ? '#14506B' : '#18242F';
        g.fillRect(x * T2 + 1, y * T2 + 1, T2 - 2, T2 - 2);
        if (c === '#' && (x * 7 + y * 3) % 4 === 0) { g.fillStyle = 'rgba(242,183,5,' + (0.15 + 0.15 * Math.sin(t * 3 + x + y)) + ')'; g.fillRect(x * T2 + T2 * .3, y * T2 + T2 * .4, T2 * .16, T2 * .16); }
      }
      const k = (t * 2) % path.length, i = Math.floor(k), f = k - i;
      const a = path[i], b = path[(i + 1) % path.length];
      const px = (a[0] + (b[0] - a[0]) * f) * T2 + T2 / 2, py = (a[1] + (b[1] - a[1]) * f) * T2 + T2 / 2;
      g.strokeStyle = 'rgba(242,183,5,.35)'; g.lineWidth = 4; g.beginPath();
      for (let j = 0; j <= i; j++) { const p = path[j]; j ? g.lineTo(p[0] * T2 + T2 / 2, p[1] * T2 + T2 / 2) : g.moveTo(p[0] * T2 + T2 / 2, p[1] * T2 + T2 / 2); }
      g.lineTo(px, py); g.stroke();
      g.fillStyle = '#E8EEF2'; g.beginPath(); g.arc(px, py, T2 * .16, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#F2B705'; g.beginPath(); g.arc(px, py, T2 * .06, 0, Math.PI * 2); g.fill();
      g.font = `${Math.round(T2 * .28)}px ui-monospace, monospace`; g.fillStyle = 'rgba(185,227,220,.75)';
      ['while not en_meta():', '    if camino_libre():', '        avanzar()', '    else:', '        girar_derecha()'].forEach((l, j) => g.fillText(l, T2 * .4, s - T2 * (1.9 - j * .34)));
      requestAnimationFrame(frame);
    }
    frame();
  })();

  // ---------------- arranque ----------------
  (async function arrancar() {
    if (location.protocol !== 'file:') {
      try { ESTADO = await apiCall('/api/estado'); } catch (e) { ESTADO = null; }
    }
    MODO = ESTADO && ESTADO.servidor && ESTADO.version ? 'servidor' : 'practica';
    if (ESTADO && ESTADO.version) $('verLabel').textContent = 'v' + ESTADO.version.replace(/\.0$/, '') + (MODO === 'servidor' ? '' : ' · práctica');
    else $('verLabel').textContent = 'v1.0 · modo práctica';
    iaOn = !!(ESTADO && ESTADO.ia);
    if (MODO === 'servidor') {
      try { const ses = await apiCall('/api/sesion'); CF.marcarAdmin(!!(ses.docente && ses.docente.rol === 'admin')); PERFIL = ses.estudiante ? await apiCall('/api/yo') : null; } catch (e) { PERFIL = null; }
      await cargarColegios();
    } else {
      const p = Local.cargar();
      if (p && p.estudiante) PERFIL = recalcular(p);
    }
    renderHome(); updateWho();
  })();
})();
