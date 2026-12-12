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
      CF.marcarAdmin(!!(SES && SES.rol === 'admin'));
      if (!SES) { await CF.cargarColegios(); vista('panelLogin'); setTimeout(() => $('lgUser').focus(), 50); return; }
      DATA = await apiCall('/api/panel' + qs());
      vista('panelBody');
      pintar();
      cargarRanking();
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
  // Salones al registrarse: una fila por salón (grado, grupo y número de estudiantes)
  const OPC_GRADOS = '<option value="">Grado…</option>' + R.GRADOS.map(g => `<option>${g}</option>`).join('');
  function filaSalon() {
    const div = document.createElement('div');
    div.className = 'salon-fila';
    div.innerHTML = `<label>Grado<select class="sfGrado">${OPC_GRADOS}</select></label>
      <label>Grupo<input class="sfGrupo" maxlength="2" placeholder="01, A…"></label>
      <label>Estudiantes<input class="sfCupo" type="number" min="1" max="60" placeholder="ej.: 12"></label>
      <button class="mini danger" type="button" title="Quitar este salón" aria-label="Quitar este salón">✕</button>`;
    div.querySelector('button').onclick = () => { div.remove(); if (!$('drSalones').children.length) filaSalon(); };
    $('drSalones').appendChild(div);
  }
  filaSalon();
  $('drAddSalon').onclick = () => { if ($('drSalones').children.length < 15) filaSalon(); };
  function leerSalones() {
    const out = [];
    for (const f of $('drSalones').children) {
      const grado = f.querySelector('.sfGrado').value, grupo = f.querySelector('.sfGrupo').value.trim(), cupo = f.querySelector('.sfCupo').value.trim();
      if (!grado && !grupo && !cupo) continue;   // fila vacía: se ignora
      if (!grado || !grupo || !cupo) throw new Error('Completa el grado, el grupo y el número de estudiantes de cada salón (o quita la fila).');
      if (!R.normalizarGrupo(grupo)) throw new Error(`El grupo «${grupo}» no es válido: usa un número (01, 02…) o una letra (A, B…).`);
      out.push({ grado: Number(grado), grupo, cupo: Number(cupo) });
    }
    return out;
  }
  $('docRegForm').onsubmit = async (e) => {
    e.preventDefault(); err('drErr');
    if (!$('drColegio').value) return err('drErr', 'Escribe el nombre del colegio y elígelo de la lista.');
    if (!$('drCodigo').value.trim()) return err('drErr', 'Escribe el código de acceso docente.');
    if ($('drPass').value !== $('drPass2').value) return err('drErr', 'Las contraseñas no coinciden.');
    let salones; try { salones = leerSalones(); } catch (x) { return err('drErr', x.message); }
    try {
      const r = await apiCall('/api/docentes/registro', { body: { colegio_id: Number($('drColegio').value), codigo: $('drCodigo').value, nombre: $('drNombre').value, usuario: $('drUser').value, clave: $('drPass').value, salones } });
      $('drPass').value = $('drPass2').value = $('drCodigo').value = '';
      $('drSalones').innerHTML = ''; filaSalon();
      tab('entrar'); await render();
      if (r.salones && r.salones.length) {
        await pedir({ titulo: 'Cuenta creada: estos son tus códigos', boton: 'Entendido', soloOk: true,
          html: '<p>Entrega a cada salón su código para que tus estudiantes se registren. También los ves siempre en el panel.</p>' +
            '<ul class="codigos-lista">' + r.salones.map(s => `<li><span>Salón <b>${esc(s.curso)}</b> · ${s.cupo} estudiantes</span><code>${esc(s.codigo)}</code></li>`).join('') + '</ul>' });
      } else toast('Cuenta docente creada. Ahora crea tus salones para obtener los códigos de registro.', 5000);
    } catch (x) { err('drErr', x.message); }
  };
  $('btnLogout').onclick = async () => { try { await apiCall('/api/logout', { body: {} }); } catch (e) { /* nada */ } SES = null; DATA = null; colegioSel = ''; filtro = ''; CF.marcarAdmin(false); render(); };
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
    $('pnIrAdmin').classList.toggle('hidden', SES.rol !== 'admin');

    // filtro por grado y curso (solo grados/cursos que existen en el colegio)
    const grados = [...new Set(DATA.grupos.map(g => g.grado))];
    $('pnFiltro').innerHTML = '<option value="">Todo el colegio</option>' + grados.map(g =>
      `<option value="g${g}">Grado ${g} (todos los cursos)</option>` + DATA.grupos.filter(x => x.grado === g).map(x => `<option value="g${g}-${esc(x.grupo)}">&nbsp;&nbsp;Curso ${esc(x.etiqueta)} · ${x.n}</option>`).join('')
    ).join('');
    $('pnFiltro').value = filtro;
    if ($('pnFiltro').value !== filtro) filtro = '';

    pintarSalones();
    const est = DATA.estudiantes;
    const ids = LEVELS.map(l => l.id);
    let intentos = 0, pistas = 0, sinP = 0, done = 0, tiempo = 0;
    est.forEach(s => ids.forEach(id => { const r = s.retos[id]; if (r) { intentos += r.intentos; pistas += r.pistas; if (r.completado) { done++; tiempo += r.tiempo_completado || 0; if (r.sin_pistas) sinP++; } } }));
    const terminaron = est.filter(s => ids.every(id => s.retos[id] && s.retos[id].completado)).length;
    $('kpis').innerHTML = [
      [est.length, 'estudiantes' + (filtro ? ' en el filtro' : '')],
      [done, 'retos superados'],
      [terminaron, `terminaron los ${LEVELS.length} retos`],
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
  // ---------- salones: código de registro y número de estudiantes ----------
  function pintarSalones() {
    $('pnSalonesCard').classList.toggle('hidden', !DATA.colegio);
    const L = DATA.salones || [];
    if (!L.length) { $('pnSalones').innerHTML = '<p class="muted">Aún no hay salones. Crea el primero abajo: los estudiantes no pueden registrarse sin el código de su salón.</p>'; return; }
    $('pnSalones').innerHTML = '<div class="salones">' + L.map(s => {
      const pct = Math.min(100, Math.round(s.registrados / s.cupo * 100)), lleno = s.registrados >= s.cupo;
      return `<div class="salon${lleno ? ' lleno' : ''}">
        <div class="salon-top"><b class="salon-curso">${esc(s.curso)}</b><span class="muted small">${s.docente ? esc(s.docente) : 'sin docente'}</span></div>
        <button class="codigo-btn" data-copiar="${esc(s.codigo)}" title="Copiar el código">${esc(s.codigo)} <span aria-hidden="true">⧉</span></button>
        <div class="cupo"><div class="cupo-barra"><div style="width:${pct}%"></div></div><span><b>${s.registrados}</b> de ${s.cupo} estudiantes${lleno ? ' · completo' : ''}</span></div>
        ${s.editable ? `<div class="row salon-acc">
          <button class="mini" data-cupo="${s.id}" data-curso="${esc(s.curso)}" data-n="${s.cupo}" data-reg="${s.registrados}">Cambiar número</button>
          <button class="mini" data-nuevo="${s.id}" data-curso="${esc(s.curso)}">Código nuevo</button>
          <button class="mini danger" data-borrar="${s.id}" data-curso="${esc(s.curso)}" title="Eliminar salón">✕</button></div>` : ''}
      </div>`;
    }).join('') + '</div>';
    const Q = (sel) => $('pnSalones').querySelectorAll(sel);
    Q('[data-copiar]').forEach(b => b.onclick = async () => {
      try { await navigator.clipboard.writeText(b.dataset.copiar); toast('Código copiado: <b>' + esc(b.dataset.copiar) + '</b>'); }
      catch (e) { toast('Código: <b>' + esc(b.dataset.copiar) + '</b>'); }
    });
    Q('[data-cupo]').forEach(b => b.onclick = async () => {
      const v = await pedir({ titulo: 'Estudiantes del salón ' + b.dataset.curso, texto: `Escribe cuántos estudiantes tiene el salón. Ya hay ${b.dataset.reg} registrados.`, campo: true, tipo: 'number', valor: b.dataset.n, placeholder: 'ej.: 12', boton: 'Guardar' });
      if (v == null) return;
      try { await apiCall(`/api/panel/salones/${b.dataset.cupo}/editar`, { body: { cupo: Number(v) } }); toast('Número de estudiantes actualizado.'); render(); } catch (e) { toast(esc(e.message)); }
    });
    Q('[data-nuevo]').forEach(b => b.onclick = async () => {
      const ok = await pedir({ titulo: '¿Código nuevo para ' + b.dataset.curso + '?', texto: 'El código actual deja de servir. Úsalo si el código se compartió con personas de fuera del salón. Los estudiantes que ya se registraron no se ven afectados.', boton: 'Crear código nuevo' });
      if (!ok) return;
      try { const r = await apiCall(`/api/panel/salones/${b.dataset.nuevo}/codigo`, { body: {} }); toast('Código nuevo: <b>' + esc(r.codigo) + '</b>', 5000); render(); } catch (e) { toast(esc(e.message)); }
    });
    Q('[data-borrar]').forEach(b => b.onclick = async () => {
      const ok = await pedir({ titulo: '¿Eliminar el salón ' + b.dataset.curso + '?', texto: 'Su código deja de servir y nadie más podrá registrarse en él. Los estudiantes que ya están registrados y su avance se conservan.', boton: 'Eliminar salón', peligro: true });
      if (!ok) return;
      try { await apiCall(`/api/panel/salones/${b.dataset.borrar}/borrar`, { body: {} }); render(); } catch (e) { toast(esc(e.message)); }
    });
  }
  $('pnSalonForm').onsubmit = async (e) => {
    e.preventDefault(); err('psErr');
    if (!R.normalizarGrupo($('psGrupo').value)) return err('psErr', 'El grupo debe ser un número (01, 02…) o una letra (A, B…).');
    try {
      const r = await apiCall('/api/panel/salones', { body: { colegio: colegioSel ? Number(colegioSel) : undefined, grado: Number($('psGrado').value), grupo: $('psGrupo').value, cupo: Number($('psCupo').value) } });
      $('psGrupo').value = $('psCupo').value = ''; $('psGrado').value = '';
      toast(`Salón <b>${esc(r.salon.curso)}</b> creado. Código: <b>${esc(r.salon.codigo)}</b>`, 6000);
      render();
    } catch (x) { err('psErr', x.message); }
  };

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

  $('lnkAdmin').onclick = (e) => { e.preventDefault(); CF.show('scrAdmin'); };
  // El administrador puede abrir el panel de un colegio desde la sección Administración
  function verColegio(id) { colegioSel = String(id); filtro = ''; CF.show('scrPanel'); }
  window.CFPanel = { render, verColegio };
})();
