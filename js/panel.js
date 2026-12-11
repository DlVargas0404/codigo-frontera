/* Panel docente: inicio de sesión, registro con código de colegio, avance por curso,
   clasificación, datos simulados y administración de colegios y cuentas. */
(function () {
  'use strict';
  const CF = window.CF;
  const { $, esc, fmt, miles, apiCall, toast, pedir } = CF;
  const LEVELS = window.CF_LEVELS;
  const R = window.CFReglas;

  let SES = null, DATA = null, filtro = '', colegioSel = '', rkReto = LEVELS[0].id, RK = null;

  function vista(which) { ['panelOffline', 'panelLogin', 'panelBody'].forEach(id => $(id).classList.toggle('hidden', id !== which)); }
  function offline(title, html) { $('offTitle').textContent = title; $('offMsg').innerHTML = html; vista('panelOffline'); }
  const HOWTO = 'En la carpeta del proyecto haz doble clic en <code>iniciar.bat</code> (Windows) o ejecuta <code>node server.js</code>, y abre <code>http://localhost:8080</code>.';

  function qs() {
    const p = new URLSearchParams();
    if (colegioSel) p.set('colegio', colegioSel);
    const m = /^g(\d+)(?:-(\w+))?$/.exec(filtro);
    if (m) { p.set('grado', m[1]); if (m[2]) p.set('grupo', m[2]); }
    const s = p.toString(); return s ? '?' + s : '';
  }

  async function render() {
    const E = CF.estado;
    if (location.protocol === 'file:') { offline('El panel necesita el servidor', 'Abriste el juego con doble clic sobre <code>index.html</code>, así que estás en modo práctica. El panel docente, el registro por colegio y la clasificación necesitan el servidor del proyecto. ' + HOWTO); return; }
    if (E && E.servidor && !E.version) { offline('Servidor desactualizado', 'Está corriendo una versión anterior de <code>server.js</code>. Cierra la consola donde está corriendo (Ctrl + C) e inicia la versión nueva. ' + HOWTO); return; }
    if (!E && /\.github\.io$|\.netlify\.app$|\.pages\.dev$|\.vercel\.app$/.test(location.hostname)) {
      offline('El panel no está disponible en esta publicación', `Esta copia está publicada como página estática en <code>${esc(location.hostname)}</code>: se puede jugar en modo práctica, pero el panel, el registro por colegio y la clasificación necesitan el servidor con base de datos. Sigue la guía de despliegue (Render + Neon) del README.`);
      return;
    }
    if (!E || !E.servidor) { offline('Este no es el servidor del proyecto', `La página la está sirviendo otro programa (por ejemplo Live Server, http-server o Python) en <code>${esc(location.host)}</code>. ` + HOWTO); return; }
    try {
      SES = (await apiCall('/api/sesion')).docente;
      if (!SES) { await CF.cargarColegios(); vista('panelLogin'); setTimeout(() => $('lgUser').focus(), 50); return; }
      DATA = await apiCall('/api/panel' + qs());
      vista('panelBody');
      pintar();
      cargarRanking();
      if (SES.rol === 'admin') cargarAdmin();
    } catch (e) {
      if (e.status === 401 || e.status === 403) { SES = null; vista('panelLogin'); }
      else offline('No se pudo cargar el panel', 'Error: ' + esc(e.message) + '. Si el servidor está en Render y estuvo inactivo, espera unos 30 segundos a que despierte y actualiza.');
    }
  }

  // ---------- acceso ----------
  function tab(t) {
    $('tabDocEntrar').classList.toggle('on', t === 'entrar'); $('tabDocRegistro').classList.toggle('on', t === 'registro');
    $('loginForm').classList.toggle('hidden', t !== 'entrar'); $('docRegForm').classList.toggle('hidden', t !== 'registro');
  }
  $('tabDocEntrar').onclick = () => tab('entrar');
  const err = (id, m) => { $(id).textContent = m || ''; $(id).classList.toggle('hidden', !m); };
  $('tabDocRegistro').onclick = () => { tab('registro'); err('drErr', CF.colegios.length ? '' : 'Todavía no hay colegios: el administrador debe crearlos primero.'); };
  $('loginForm').onsubmit = async (e) => {
    e.preventDefault(); err('lgErr');
    try { await apiCall('/api/login', { body: { usuario: $('lgUser').value, clave: $('lgPass').value } }); $('lgPass').value = ''; render(); }
    catch (x) { err('lgErr', x.message); }
  };
  $('docRegForm').onsubmit = async (e) => {
    e.preventDefault(); err('drErr');
    if (!$('drColegio').value) return err('drErr', 'Escribe el nombre del colegio y elígelo de la lista.');
    if ($('drPass').value !== $('drPass2').value) return err('drErr', 'Las contraseñas no coinciden.');
    try {
      await apiCall('/api/docentes/registro', { body: { colegio_id: Number($('drColegio').value), codigo: $('drCodigo').value, nombre: $('drNombre').value, usuario: $('drUser').value, clave: $('drPass').value } });
      $('drPass').value = $('drPass2').value = '';
      toast('Cuenta docente creada. Ya puedes ver el avance de tu colegio.');
      tab('entrar'); render();
    } catch (x) { err('drErr', x.message); }
  };
  $('btnLogout').onclick = async () => { try { await apiCall('/api/logout', { body: {} }); } catch (e) { /* nada */ } SES = null; DATA = null; colegioSel = ''; filtro = ''; render(); };
  $('btnRefresh').onclick = () => render();

  // ---------- panel ----------
  function pintar() {
    $('pnUser').textContent = `${SES.nombre} (${SES.rol === 'admin' ? 'administrador' : 'docente'})`;
    $('pnColegio').textContent = DATA.colegio ? DATA.colegio.nombre : 'Aún no hay colegios';
    $('pnColegioBox').classList.toggle('hidden', SES.rol !== 'admin' || !(DATA.colegios || []).length);
    if (SES.rol === 'admin') {
      $('pnColegioSel').value = DATA.colegio ? String(DATA.colegio.id) : '';
      busPanel.setItems((DATA.colegios || []).map(c => ({ id: c.id, nombre: c.nombre, detalle: c.n_estudiantes ? c.n_estudiantes + ' estudiante(s)' : '' })));
    }
    $('btnWipe').classList.toggle('hidden', SES.rol !== 'admin');
    $('adminBox').classList.toggle('hidden', SES.rol !== 'admin');

    // filtro por grado y curso (solo grados/cursos que existen en el colegio)
    const grados = [...new Set(DATA.grupos.map(g => g.grado))];
    $('pnFiltro').innerHTML = '<option value="">Todo el colegio</option>' + grados.map(g =>
      `<option value="g${g}">Grado ${g} (todos los cursos)</option>` + DATA.grupos.filter(x => x.grado === g).map(x => `<option value="g${g}-${esc(x.grupo)}">&nbsp;&nbsp;Curso ${esc(x.etiqueta)} · ${x.n}</option>`).join('')
    ).join('');
    $('pnFiltro').value = filtro;
    if ($('pnFiltro').value !== filtro) filtro = '';

    const est = DATA.estudiantes;
    const ids = LEVELS.map(l => l.id);
    let intentos = 0, pistas = 0, sinP = 0, done = 0, tiempo = 0;
    est.forEach(s => ids.forEach(id => { const r = s.retos[id]; if (r) { intentos += r.intentos; pistas += r.pistas; if (r.completado) { done++; tiempo += r.tiempo_completado || 0; if (r.sin_pistas) sinP++; } } }));
    const terminaron = est.filter(s => ids.every(id => s.retos[id] && s.retos[id].completado)).length;
    $('kpis').innerHTML = [
      [est.length, 'estudiantes' + (filtro ? ' en el filtro' : '')],
      [done, 'retos superados'],
      [terminaron, 'terminaron los 9 retos'],
      [done ? fmt(tiempo / done) : '—', 'tiempo promedio por reto'],
      [done ? Math.round(sinP / done * 100) + ' %' : '—', 'superados sin pistas'],
      [pistas, 'pistas pedidas'],
      [intentos, 'ejecuciones']
    ].map(([v, t]) => `<div class="kpi"><b>${v}</b><span>${t}</span></div>`).join('');

    if (!DATA.colegio) { $('panelTable').innerHTML = '<p class="muted">Crea el primer colegio en la sección «Colegios» de abajo y entrega su código a los docentes.</p>'; $('hintChart').innerHTML = ''; return; }
    if (!est.length) {
      $('panelTable').innerHTML = `<p class="muted">Aún no hay estudiantes${filtro ? ' en este curso' : ''}. Los estudiantes se registran en la pantalla de inicio eligiendo <b>${esc(DATA.colegio.nombre)}</b>, su grado y su curso.</p>`;
      $('hintChart').innerHTML = ''; return;
    }
    let h = '<table><thead><tr><th>Seudónimo</th><th>Curso</th><th>Ruta</th>' + ids.map(i => `<th>${i}</th>`).join('') + '<th>Puntos</th><th>Tiempo</th><th>Pistas</th><th></th></tr></thead><tbody>';
    est.forEach(s => {
      let pts = 0, tt = 0, pp = 0;
      h += `<tr><td>${esc(s.seudonimo)}${s.simulado ? '<span class="sim">simulado</span>' : ''}${s.edad === 'menor' ? '<span class="sim" title="Menor de 13: tutor en modo guiado">&lt;13</span>' : ''}</td><td>${esc(s.grado)}</td><td>${esc(s.ruta || '—')}</td>`;
      ids.forEach(id => {
        const r = s.retos[id];
        if (!r) { h += '<td class="muted">·</td>'; return; }
        pp += r.pistas;
        if (r.completado) { pts += r.puntaje || 0; tt += r.tiempo_completado || 0; h += `<td class="done" title="${r.intentos} intento(s), ${r.pistas} pista(s), ${miles(r.puntaje)} pts">${'★'.repeat(r.estrellas.filter(Boolean).length)}<small>${fmt(r.tiempo_completado)}</small></td>`; }
        else h += `<td class="try" title="${fmt(r.tiempo)} en el reto">${r.intentos} int.<small>${fmt(r.tiempo)}</small></td>`;
      });
      h += `<td><b>${miles(pts)}</b></td><td>${fmt(tt)}</td><td>${pp}</td><td class="acc">${s.simulado ? '' : `<button class="mini" data-pin="${s.id}" data-n="${esc(s.seudonimo)}" title="Cambiar PIN">PIN</button>`}<button class="mini danger" data-del="${s.id}" data-n="${esc(s.seudonimo)}" title="Eliminar estudiante">✕</button></td></tr>`;
    });
    $('panelTable').innerHTML = h + '</tbody></table>';
    $('panelTable').querySelectorAll('[data-pin]').forEach(b => b.onclick = async () => {
      const pin = await pedir({ titulo: 'Nuevo PIN para ' + b.dataset.n, texto: 'Escribe un PIN de 4 a 6 números y díselo al estudiante en privado.', campo: true, tipo: 'text', patron: '\\d{4,6}', placeholder: '4 a 6 números', boton: 'Cambiar PIN' });
      if (pin == null) return;
      try { await apiCall(`/api/panel/estudiantes/${b.dataset.pin}/pin`, { body: { pin } }); toast('PIN actualizado.'); } catch (e) { toast(esc(e.message)); }
    });
    $('panelTable').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const ok = await pedir({ titulo: '¿Eliminar a ' + b.dataset.n + '?', texto: 'Se borrarán su cuenta y todo su avance. No se puede deshacer.', boton: 'Eliminar', peligro: true });
      if (!ok) return;
      try { await apiCall(`/api/panel/estudiantes/${b.dataset.del}/borrar`, { body: {} }); render(); } catch (e) { toast(esc(e.message)); }
    });

    const per = ids.map(id => [id, est.reduce((a, s) => a + ((s.retos[id] || {}).pistas || 0), 0)]).sort((a, b) => b[1] - a[1]);
    const max = Math.max(1, ...per.map(x => x[1]));
    $('hintChart').innerHTML = per.map(([id, v]) => {
      const l = LEVELS.find(x => x.id === id);
      return `<div class="bar"><span>${id} · ${esc(l.titulo)}</span><div style="width:${Math.max(2, v / max * 100)}%"></div><span>${v}</span></div>`;
    }).join('');
  }
  $('pnFiltro').onchange = () => { filtro = $('pnFiltro').value; render(); };
  const busPanel = window.CFBuscador.Buscador($('pnColegioBox'), { onChange: (id) => { if (!id || id === colegioSel) return; colegioSel = id; filtro = ''; render(); } });

  async function cargarRanking() {
    if (!DATA.colegio) { $('pnRank').innerHTML = ''; return; }
    try {
      RK = await apiCall('/api/ranking' + qs());
      const pintarRk = () => CF.pintarRanking($('pnRank'), RK, { reto: rkReto, onReto: (id) => { rkReto = id; pintarRk(); } });
      pintarRk();
    } catch (e) { $('pnRank').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }

  // ---------- datos simulados ----------
  const body = () => ({ colegio: colegioSel ? Number(colegioSel) : undefined });
  $('btnDemo').onclick = async () => { try { const r = await apiCall('/api/panel/demo', { body: body() }); toast(`${r.creados} estudiantes simulados agregados.`); render(); } catch (e) { toast(esc(e.message)); } };
  $('btnDemoOff').onclick = async () => { try { await apiCall('/api/panel/borrar-simulados', { body: body() }); toast('Estudiantes simulados eliminados.'); render(); } catch (e) { toast(esc(e.message)); } };
  $('btnWipe').onclick = async () => {
    const ok = await pedir({ titulo: '¿Borrar todos los estudiantes de ' + (DATA.colegio ? DATA.colegio.nombre : 'este colegio') + '?', texto: 'Se eliminan las cuentas y el avance de todos sus estudiantes (reales y simulados). Las cuentas docentes se conservan. No se puede deshacer.', boton: 'Borrar todo', peligro: true });
    if (!ok) return;
    try { await apiCall('/api/panel/borrar', { body: body() }); toast('Datos del colegio borrados.'); render(); } catch (e) { toast(esc(e.message)); }
  };

  // ---------- CSV ----------
  $('btnCsv').onclick = () => {
    if (!DATA || !DATA.estudiantes.length) { toast('No hay datos para exportar.'); return; }
    const rows = [['colegio', 'seudonimo', 'curso', 'ruta', 'simulado', 'reto', 'intentos', 'pistas', 'tiempo_en_reto_seg', 'completado', 'tiempo_completado_seg', 'puntaje', 'estrellas', 'sin_pistas']];
    DATA.estudiantes.forEach(s => LEVELS.forEach(l => {
      const r = s.retos[l.id]; if (!r) return;
      rows.push([DATA.colegio.nombre, s.seudonimo, s.grado, s.ruta, s.simulado ? 1 : 0, l.id, r.intentos, r.pistas, r.tiempo, r.completado ? 1 : 0, r.tiempo_completado == null ? '' : r.tiempo_completado, r.puntaje == null ? '' : r.puntaje, r.estrellas.filter(Boolean).length, r.sin_pistas ? 1 : 0]);
    }));
    const csv = rows.map(r => r.map(v => /[;"\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(';')).join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'codigo_frontera_' + (DATA.colegio.nombre.replace(/\W+/g, '_').toLowerCase()) + (filtro ? '_' + filtro.slice(1) : '') + '.csv';
    a.click();
  };

  // ---------- administración ----------
  async function cargarAdmin() {
    try {
      const [c, d] = await Promise.all([apiCall('/api/admin/colegios'), apiCall('/api/admin/docentes')]);
      COLS = c.colegios;
      pintarColegios();
      $('docTable').innerHTML = `<table><thead><tr><th>Usuario</th><th>Nombre</th><th>Rol</th><th>Colegio</th><th></th></tr></thead><tbody>
        ${d.docentes.map(x => `<tr><td>${esc(x.usuario)}</td><td>${esc(x.nombre)}</td><td>${x.rol === 'admin' ? 'administrador' : 'docente'}</td><td>${esc(x.colegio || 'todos')}</td>
          <td class="acc">${x.usuario === SES.usuario ? '' : `<button class="mini danger" data-bd="${esc(x.usuario)}">✕</button>`}</td></tr>`).join('')}</tbody></table>`;
      $('docTable').querySelectorAll('[data-bd]').forEach(b => b.onclick = async () => {
        const ok = await pedir({ titulo: '¿Eliminar la cuenta ' + b.dataset.bd + '?', texto: 'La persona ya no podrá entrar al panel. Los datos de los estudiantes se conservan.', boton: 'Eliminar cuenta', peligro: true });
        if (!ok) return;
        try { await apiCall(`/api/admin/docentes/${encodeURIComponent(b.dataset.bd)}/borrar`, { body: {} }); cargarAdmin(); } catch (e) { toast(esc(e.message)); }
      });
    } catch (e) { $('colTable').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }
  // Lista de colegios del administrador: se filtra mientras se escribe (son más de 400)
  let COLS = [];
  function pintarColegios() {
    const B = window.CFBuscador;
    const txt = $('colFiltro').value.trim();
    let lista = COLS.map(x => Object.assign({ _n: B.norm(x.nombre + ' ' + x.codigo_docente + ' ' + x.municipio) }, x));
    if (txt) lista = B.filtrar(lista, txt).lista;
    else lista.sort((a, b) => (b.n_estudiantes + b.n_docentes) - (a.n_estudiantes + a.n_docentes) || a.nombre.localeCompare(b.nombre, 'es'));
    const total = lista.length, MAXF = 40;
    lista = lista.slice(0, MAXF);
    $('colTable').innerHTML = !COLS.length ? '<p class="muted">Todavía no hay colegios. Crea el primero con el formulario de arriba.</p>'
      : `<p class="muted small">${COLS.length} colegios en total${txt ? ` · ${total} coinciden` : ' · primero los que tienen estudiantes o docentes'}${total > MAXF ? ` · se muestran ${MAXF}, escribe para buscar` : ''}.</p>
      <table><thead><tr><th>Colegio</th><th>Municipio</th><th>Código docente</th><th>Estudiantes</th><th>Docentes</th><th></th></tr></thead><tbody>
        ${lista.map(x => `<tr><td>${esc(x.nombre)}${x.origen === 'manual' ? ' <span class="sim">agregado</span>' : ''}</td><td>${esc(x.municipio)}</td><td><code class="codigo">${esc(x.codigo_docente)}</code></td><td>${x.n_estudiantes}</td><td>${x.n_docentes}</td>
          <td class="acc"><button class="mini" data-ver="${x.id}">Ver</button><button class="mini" data-cod="${x.id}">Nuevo código</button><button class="mini danger" data-bc="${x.id}" data-n="${esc(x.nombre)}">✕</button></td></tr>`).join('')}</tbody></table>`;
    $('colTable').querySelectorAll('[data-ver]').forEach(b => b.onclick = () => { colegioSel = b.dataset.ver; filtro = ''; render(); window.scrollTo(0, 0); });
    $('colTable').querySelectorAll('[data-cod]').forEach(b => b.onclick = async () => { try { await apiCall(`/api/admin/colegios/${b.dataset.cod}/codigo`, { body: {} }); cargarAdmin(); } catch (e) { toast(esc(e.message)); } });
    $('colTable').querySelectorAll('[data-bc]').forEach(b => b.onclick = async () => {
      const ok = await pedir({ titulo: '¿Eliminar ' + b.dataset.n + '?', texto: 'Se eliminan el colegio, sus cuentas docentes y todos sus estudiantes con su avance. No se puede deshacer.', boton: 'Eliminar colegio', peligro: true });
      if (!ok) return;
      try { await apiCall(`/api/admin/colegios/${b.dataset.bc}/borrar`, { body: {} }); if (String(colegioSel) === b.dataset.bc) colegioSel = ''; await CF.cargarColegios(); render(); } catch (e) { toast(esc(e.message)); }
    });
  }
  $('colFiltro').oninput = pintarColegios;
  // Al escribir un colegio nuevo, avisa si ya hay uno parecido en la lista
  $('colNombre').oninput = () => {
    const t = $('colNombre').value.trim();
    const clave = t.replace(/\b(colegio|instituto|instituci[oó]n|educativa|escuela|centro|educativo|de|del|la|el|los|las)\b/gi, ' ').trim();
    const p = clave.length >= 3 ? window.CFBuscador.filtrar(COLS.map(x => Object.assign({ _n: window.CFBuscador.norm(x.nombre) }, x)), clave).lista.slice(0, 3) : [];
    $('colSimilar').classList.toggle('hidden', !p.length);
    $('colSimilar').innerHTML = p.length ? 'Ya existen colegios parecidos: ' + p.map(x => '<b>' + esc(x.nombre) + '</b>').join(' · ') + '. Revisa que no lo estés repitiendo.' : '';
  };

  $('colForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const r = await apiCall('/api/admin/colegios', { body: { nombre: $('colNombre').value, municipio: $('colMunicipio').value } });
      $('colNombre').value = ''; $('colSimilar').classList.add('hidden');
      toast(`Colegio creado. Código para sus docentes: <b>${esc(r.colegio.codigo_docente)}</b>`, 7000);
      colegioSel = String(r.colegio.id); filtro = '';
      await CF.cargarColegios();
      render();
    } catch (x) { toast(esc(x.message)); }
  };

  window.CFPanel = { render };
})();
