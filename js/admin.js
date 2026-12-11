/* Sección de Administración: solo la cuenta de administrador.
   Estadísticas generales con filtros, y control de estudiantes, docentes y colegios. */
(function () {
  'use strict';
  const CF = window.CF;
  const { $, esc, fmt, miles, apiCall, toast, pedir } = CF;
  const LEVELS = window.CF_LEVELS;
  const B = window.CFBuscador;

  let tab = 'stats', COLS = [], STATS = null, EST = null, DOCS = null, SES = null, mostrar = 200;
  const busCol = B.Buscador($('admColBox'), { onChange: () => cargar() });

  // ---------- utilidades ----------
  const pct = (n) => (n == null ? '—' : n + ' %');
  const t = (s) => (s == null ? '—' : fmt(s));
  const barra = (v, max, txt) => `<div class="abar"><div style="width:${max ? Math.max(1.5, v / max * 100) : 0}%"></div><span>${txt}</span></div>`;
  const fecha = (d) => { try { return new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
  function filtros() {
    const p = new URLSearchParams();
    if ($('admColegio').value) p.set('colegio', $('admColegio').value);
    if ($('admGrado').value) { p.set('grado', $('admGrado').value); if ($('admGrupo').value.trim()) p.set('grupo', $('admGrupo').value.trim()); }
    if ($('admSim').checked) p.set('simulados', '1');
    if (tab === 'est' && $('admBuscar').value.trim()) p.set('q', $('admBuscar').value.trim());
    const s = p.toString(); return s ? '?' + s : '';
  }
  function textoFiltro() {
    const c = COLS.find(x => String(x.id) === $('admColegio').value);
    const partes = [c ? c.nombre : 'Todos los colegios'];
    if ($('admGrado').value) partes.push('grado ' + $('admGrado').value + ($('admGrupo').value.trim() ? ' · curso ' + $('admGrado').value + '-' + ($('admGrupo').value.trim().toUpperCase()) : ''));
    if ($('admSim').checked) partes.push('incluye simulados');
    return partes.join(' · ');
  }

  // Diálogo de edición con varios campos
  function editar(o) {
    return new Promise((resolve) => {
      const d = $('dlgEditar');
      $('edTitulo').textContent = o.titulo;
      $('edErr').classList.add('hidden');
      $('edCampos').innerHTML = o.campos.map(c => {
        if (c.tipo === 'select') return `<label class="${c.full ? 'full' : ''}">${esc(c.label)}<select id="ed_${c.id}">${c.opciones.map(([v, txt]) => `<option value="${esc(v)}" ${String(v) === String(c.valor) ? 'selected' : ''}>${esc(txt)}</option>`).join('')}</select></label>`;
        if (c.tipo === 'colegio') return `<label class="full">${esc(c.label)}<input type="hidden" id="ed_${c.id}" value="${esc(c.valor)}"><div class="combo" id="edc_${c.id}" data-for="ed_${c.id}" data-placeholder="Escribe el nombre del colegio…"></div></label>`;
        return `<label class="${c.full ? 'full' : ''}">${esc(c.label)}<input id="ed_${c.id}" type="${c.tipo || 'text'}" value="${esc(c.valor == null ? '' : c.valor)}" ${c.max ? `maxlength="${c.max}"` : ''} ${c.min ? `minlength="${c.min}"` : ''} ${c.requerido ? 'required' : ''} autocomplete="off"></label>`;
      }).join('');
      o.campos.filter(c => c.tipo === 'colegio').forEach(c => {
        const bus = B.Buscador($('edc_' + c.id));
        bus.setItems(COLS.map(x => ({ id: x.id, nombre: x.nombre })));
        $('ed_' + c.id).value = c.valor; bus.setItems(COLS.map(x => ({ id: x.id, nombre: x.nombre })));
      });
      d.onclose = () => {
        if (d.returnValue !== 'si') return resolve(null);
        const v = {}; o.campos.forEach(c => { v[c.id] = $('ed_' + c.id).value; });
        resolve(v);
      };
      d.returnValue = '';
      d.showModal();
    });
  }

  // ---------- entrada ----------
  async function render() {
    try { SES = (await apiCall('/api/sesion')).docente; } catch (e) { SES = null; }
    const ok = !!(SES && SES.rol === 'admin');
    CF.marcarAdmin(ok);
    $('admNoAuth').classList.toggle('hidden', ok);
    $('admBody').classList.toggle('hidden', !ok);
    if (!ok) return;
    $('admUser').textContent = `${SES.nombre} (administrador) · Solo esta cuenta puede ver esta sección.`;
    await cargarColegios();
    elegirTab(tab);
  }
  $('admIrPanel').onclick = (e) => { e.preventDefault(); CF.show('scrPanel'); };

  async function cargarColegios() {
    COLS = (await apiCall('/api/admin/colegios')).colegios;
    busCol.setItems([{ id: '', nombre: 'Todos los colegios' }].concat(COLS.map(c => ({ id: c.id, nombre: c.nombre, detalle: c.n_estudiantes ? c.n_estudiantes + ' estudiante(s)' : '' }))));
  }

  function elegirTab(t2) {
    tab = t2; mostrar = 200;
    [...$('admTabs').children].forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    ['stats', 'est', 'doc', 'col'].forEach(k => $({ stats: 'admStats', est: 'admEst', doc: 'admDoc', col: 'admCol' }[k]).classList.toggle('hidden', k !== tab));
    // qué filtros aplican en cada pestaña
    const usa = { stats: ['col', 'grado', 'sim'], est: ['col', 'grado', 'sim', 'buscar'], doc: ['col', 'buscar'], col: ['buscar'] }[tab];
    $('admColBox').classList.toggle('hidden', !usa.includes('col'));
    $('admGrado').classList.toggle('hidden', !usa.includes('grado'));
    $('admGrupo').classList.toggle('hidden', !usa.includes('grado'));
    $('admSim').parentElement.classList.toggle('hidden', !usa.includes('sim'));
    $('admBuscar').classList.toggle('hidden', !usa.includes('buscar'));
    $('admBuscar').placeholder = tab === 'doc' ? 'Buscar usuario o nombre…' : tab === 'col' ? 'Buscar colegio…' : 'Buscar seudónimo…';
    $('admCsv').classList.toggle('hidden', tab === 'col');
    cargar();
  }
  [...$('admTabs').children].forEach(b => b.onclick = () => { $('admBuscar').value = ''; elegirTab(b.dataset.t); });

  let espera = null;
  const recargar = () => { clearTimeout(espera); espera = setTimeout(cargar, 300); };
  $('admGrado').onchange = () => { if (!$('admGrado').value) $('admGrupo').value = ''; cargar(); };
  $('admGrupo').oninput = recargar;
  $('admSim').onchange = cargar;
  $('admBuscar').oninput = () => { if (tab === 'est') recargar(); else if (tab === 'doc') pintarDocentes(); else pintarColegios(); };
  $('admLimpiar').onclick = () => { busCol.set(''); $('admGrado').value = ''; $('admGrupo').value = ''; $('admSim').checked = false; $('admBuscar').value = ''; cargar(); };

  async function cargar() {
    try {
      if (tab === 'stats') { $('admStats').innerHTML = '<p class="muted">Calculando…</p>'; STATS = await apiCall('/api/admin/estadisticas' + filtros()); pintarStats(); }
      if (tab === 'est') { $('admEst').innerHTML = '<p class="muted">Cargando…</p>'; EST = await apiCall('/api/admin/estudiantes' + filtros()); pintarEstudiantes(); }
      if (tab === 'doc') { DOCS = (await apiCall('/api/admin/docentes')).docentes; pintarDocentes(); }
      if (tab === 'col') { await cargarColegios(); pintarColegios(); }
    } catch (e) {
      if (e.status === 401 || e.status === 403) return render();
      toast(esc(e.message));
    }
  }

  // ---------- estadísticas ----------
  function pintarStats() {
    const S = STATS, T = S.total;
    const kpi = (v, txt, sub) => `<div class="kpi"><b>${v}</b><span>${txt}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
    let h = `<p class="muted small">Mostrando: <b>${esc(textoFiltro())}</b>. Los estudiantes simulados ${S.filtro.simulados ? 'sí' : 'no'} se cuentan.</p>
      <div class="kpis">
        ${kpi(T.estudiantes, 'estudiantes', `${T.activos} ya jugaron`)}
        ${kpi(T.colegios_con_estudiantes, 'colegios con estudiantes')}
        ${kpi(T.docentes, 'docentes registrados')}
        ${kpi(T.retos_superados, 'retos superados', `${T.retos_promedio} por estudiante`)}
        ${kpi(T.terminaron, `terminaron los ${LEVELS.length} retos`, pct(T.pct_terminaron))}
        ${kpi(miles(T.puntaje_promedio), 'puntaje promedio')}
        ${kpi(t(T.tiempo_promedio_reto), 'tiempo promedio por reto')}
        ${kpi(T.pistas_promedio, 'pistas por estudiante', `${pct(T.pct_sin_pistas)} retos sin pistas`)}
      </div>
      <div class="admgrid">
        <div class="card"><h3>Rutas y edades</h3>
          ${barra(T.rutas.exploradora, T.estudiantes, `Ruta exploradora (bloques): ${T.rutas.exploradora}`)}
          ${barra(T.rutas.directa, T.estudiantes, `Ruta directa (código): ${T.rutas.directa}`)}
          ${barra(T.rutas.sin_prueba, T.estudiantes, `Sin prueba de ubicación: ${T.rutas.sin_prueba}`)}
          ${barra(T.edades.menor, T.estudiantes, `Menores de 13: ${T.edades.menor}`)}
          ${barra(T.edades.mayor, T.estudiantes, `13 años o más: ${T.edades.mayor}`)}
        </div>
        <div class="card"><h3>Nivel más alto alcanzado</h3>
          ${S.nivel_alcanzado.map(n => barra(n.estudiantes, T.estudiantes, `${esc((window.CF_NIVELES[n.nivel] || {}).titulo || 'Nivel ' + n.nivel)}: ${n.estudiantes}`)).join('')}
          ${barra(T.estudiantes - S.nivel_alcanzado.reduce((a, n) => a + n.estudiantes, 0), T.estudiantes, `Aún no superan ningún reto: ${T.estudiantes - S.nivel_alcanzado.reduce((a, n) => a + n.estudiantes, 0)}`)}
        </div>
      </div>`;
    const tablaGrupo = (titulo, filas, col1, clic) => {
      if (!filas.length) return '';
      const maxR = Math.max(1, ...filas.map(f => f.retos_promedio));
      return `<div class="card"><h3>${titulo}</h3><div class="tablewrap"><table class="adm"><thead><tr><th>${col1}</th><th>Estudiantes</th><th>Retos promedio</th><th>Terminaron</th><th>Puntaje prom.</th><th>Tiempo/reto</th><th>Pistas prom.</th>${filas[0].docentes !== undefined ? '<th>Docentes</th>' : ''}</tr></thead><tbody>
        ${filas.map((f, k) => `<tr ${clic ? `class="clic" data-k="${k}"` : ''}><td>${esc(f._nombre)}</td><td>${f.estudiantes}</td><td>${barra(f.retos_promedio, maxR, f.retos_promedio + ' / ' + LEVELS.length)}</td><td>${f.terminaron} (${pct(f.pct_terminaron)})</td><td>${miles(f.puntaje_promedio)}</td><td>${t(f.tiempo_promedio_reto)}</td><td>${f.pistas_promedio}</td>${f.docentes !== undefined ? `<td>${f.docentes}</td>` : ''}</tr>`).join('')}
        </tbody></table></div>${clic ? '<p class="muted small">Haz clic en una fila para filtrar por ella.</p>' : ''}</div>`;
    };
    h += tablaGrupo('Por grado', S.por_grado.map(f => Object.assign({ _nombre: 'Grado ' + f.grado }, f)), 'Grado', 'grado');
    if (S.por_curso.length) h += tablaGrupo('Por curso', S.por_curso.map(f => Object.assign({ _nombre: f.curso }, f)), 'Curso', 'curso');
    if (!S.filtro.colegio) h += tablaGrupo('Por colegio', S.por_colegio.slice(0, 60).map(f => Object.assign({ _nombre: f.colegio }, f)), 'Colegio', 'colegio')
      + (S.por_colegio.length > 60 ? `<p class="muted small">Se muestran los 60 colegios con más estudiantes de ${S.por_colegio.length}.</p>` : '');
    const maxP = 100;
    h += `<div class="card"><h3>Por reto</h3><div class="tablewrap"><table class="adm"><thead><tr><th>Reto</th><th>Superaron</th><th>Intentaron</th><th>Tiempo prom.</th><th>Intentos prom.</th><th>Pistas prom.</th></tr></thead><tbody>
      ${S.por_reto.map(r => `<tr><td><b>${r.reto}</b> · ${esc(r.titulo)}<small>${esc(r.concepto)}</small></td><td>${barra(r.pct_superaron, maxP, r.superaron + ' (' + r.pct_superaron + ' %)')}</td><td>${r.intentaron}</td><td>${t(r.tiempo_promedio)}</td><td>${r.intentos_promedio}</td><td>${r.pistas_promedio}</td></tr>`).join('')}
      </tbody></table></div><p class="muted small">Los retos con muchos intentos y pistas y pocos estudiantes que los superan son los más difíciles: buenos candidatos para reforzar en clase.</p></div>`;
    if (!T.estudiantes) h = `<p class="muted small">Mostrando: <b>${esc(textoFiltro())}</b>.</p><div class="card"><p class="muted">No hay estudiantes con estos filtros. Prueba con otros filtros o marca «Incluir simulados».</p></div>`;
    $('admStats').innerHTML = h;
    $('admStats').querySelectorAll('tr.clic').forEach(tr => tr.onclick = () => {
      const tabla = tr.closest('.card').querySelector('h3').textContent;
      const k = Number(tr.dataset.k);
      if (tabla === 'Por grado') { $('admGrado').value = String(S.por_grado[k].grado); $('admGrupo').value = ''; }
      if (tabla === 'Por curso') { $('admGrado').value = String(S.por_curso[k].grado); $('admGrupo').value = S.por_curso[k].grupo; }
      if (tabla === 'Por colegio') busCol.set(String(S.por_colegio[k].colegio_id));
      cargar();
    });
  }

  // ---------- estudiantes ----------
  function pintarEstudiantes() {
    const L = EST.estudiantes;
    let h = `<div class="card"><h3>Estudiantes</h3><p class="muted small">${EST.total} estudiante(s) · ${esc(textoFiltro())}${EST.total > L.length ? ` · se cargaron los primeros ${L.length}; usa los filtros para acotar` : ''}.</p>`;
    if (!L.length) h += '<p class="muted">No hay estudiantes con estos filtros.</p>';
    else h += `<div class="tablewrap"><table class="adm"><thead><tr><th>Seudónimo</th><th>Colegio</th><th>Curso</th><th>Edad</th><th>Ruta</th><th>Retos</th><th>Puntos</th><th>Tiempo</th><th>Pistas</th><th>Registro</th><th></th></tr></thead><tbody>
      ${L.slice(0, mostrar).map(e => `<tr><td>${esc(e.seudonimo)}${e.simulado ? '<span class="sim">simulado</span>' : ''}</td><td>${esc(e.colegio)}</td><td>${esc(e.curso)}</td><td>${e.edad === 'menor' ? '&lt;13' : '13+'}</td><td>${esc(e.ruta || '—')}</td>
        <td>${e.retos}/${LEVELS.length}</td><td>${miles(e.puntaje)}</td><td>${fmt(e.tiempo)}</td><td>${e.pistas}</td><td>${fecha(e.creado)}</td>
        <td class="acc"><button class="mini" data-ed="${e.id}">Editar</button>${e.simulado ? '' : `<button class="mini" data-pin="${e.id}">PIN</button>`}<button class="mini" data-re="${e.id}">Reiniciar</button><button class="mini danger" data-del="${e.id}">✕</button></td></tr>`).join('')}
      </tbody></table></div>${L.length > mostrar ? `<button class="ghost" id="admMas">Mostrar más (${L.length - mostrar} restantes)</button>` : ''}`;
    $('admEst').innerHTML = h + '</div>';
    const por = (id) => L.find(x => String(x.id) === String(id));
    const mas = document.getElementById('admMas'); if (mas) mas.onclick = () => { mostrar += 200; pintarEstudiantes(); };
    $('admEst').querySelectorAll('[data-ed]').forEach(b => b.onclick = async () => {
      const e = por(b.dataset.ed);
      const v = await editar({ titulo: 'Editar estudiante ' + e.seudonimo, campos: [
        { id: 'seudonimo', label: 'Seudónimo', valor: e.seudonimo, max: 20, requerido: true, full: true },
        { id: 'colegio_id', label: 'Colegio', tipo: 'colegio', valor: e.colegio_id },
        { id: 'grado', label: 'Grado', tipo: 'select', valor: e.grado, opciones: [6, 7, 8, 9, 10, 11].map(g => [g, g]) },
        { id: 'grupo', label: 'Grupo', valor: e.grupo, max: 2, requerido: true },
        { id: 'edad', label: 'Edad', tipo: 'select', valor: e.edad, opciones: [['menor', 'Menos de 13'], ['mayor', '13 o más']] },
        { id: 'ruta', label: 'Ruta', tipo: 'select', valor: e.ruta || '', opciones: [['', 'Sin prueba (la vuelve a hacer)'], ['exploradora', 'Exploradora (bloques)'], ['directa', 'Directa (código)']] }
      ] });
      if (!v) return;
      try { await apiCall(`/api/admin/estudiantes/${e.id}/editar`, { body: Object.assign(v, { colegio_id: Number(v.colegio_id) || e.colegio_id, grado: Number(v.grado) }) }); toast('Estudiante actualizado.'); cargar(); }
      catch (x) { toast(esc(x.message)); }
    });
    $('admEst').querySelectorAll('[data-pin]').forEach(b => b.onclick = async () => {
      const e = por(b.dataset.pin);
      const pin = await pedir({ titulo: 'Nuevo PIN para ' + e.seudonimo, texto: 'Escribe un PIN de 4 a 6 números y entrégalo al estudiante en privado.', campo: true, patron: '\\d{4,6}', placeholder: '4 a 6 números', boton: 'Cambiar PIN' });
      if (pin == null) return;
      try { await apiCall(`/api/panel/estudiantes/${e.id}/pin`, { body: { pin } }); toast('PIN actualizado.'); } catch (x) { toast(esc(x.message)); }
    });
    $('admEst').querySelectorAll('[data-re]').forEach(b => b.onclick = async () => {
      const e = por(b.dataset.re);
      const ok = await pedir({ titulo: '¿Reiniciar el avance de ' + e.seudonimo + '?', texto: 'Se borran sus retos, tiempos y puntos, y vuelve a hacer la prueba de ubicación. La cuenta se conserva.', boton: 'Reiniciar', peligro: true });
      if (!ok) return;
      try { await apiCall(`/api/admin/estudiantes/${e.id}/reiniciar`, { body: {} }); toast('Avance reiniciado.'); cargar(); } catch (x) { toast(esc(x.message)); }
    });
    $('admEst').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const e = por(b.dataset.del);
      const ok = await pedir({ titulo: '¿Eliminar a ' + e.seudonimo + '?', texto: 'Se borran su cuenta y todo su avance. No se puede deshacer.', boton: 'Eliminar', peligro: true });
      if (!ok) return;
      try { await apiCall(`/api/panel/estudiantes/${e.id}/borrar`, { body: {} }); toast('Estudiante eliminado.'); cargar(); } catch (x) { toast(esc(x.message)); }
    });
  }

  // ---------- docentes ----------
  function pintarDocentes() {
    if (!DOCS) return;
    const q = B.norm($('admBuscar').value.trim());
    const col = $('admColegio').value;
    const L = DOCS.filter(d => (!col || String(d.colegio_id) === col) && (!q || B.norm(d.usuario + ' ' + d.nombre + ' ' + (d.colegio || '')).includes(q)));
    $('admDoc').innerHTML = `<div class="card"><h3>Cuentas docentes</h3><p class="muted small">${L.length} cuenta(s). Los docentes se registran con el código de acceso docente; aquí puedes corregir sus datos, cambiar su contraseña o eliminarlos.</p>
      ${L.length ? `<div class="tablewrap"><table class="adm"><thead><tr><th>Usuario</th><th>Nombre</th><th>Rol</th><th>Colegio</th><th>Estudiantes del colegio</th><th>Registro</th><th></th></tr></thead><tbody>
      ${L.map(d => `<tr><td>${esc(d.usuario)}</td><td>${esc(d.nombre)}</td><td>${d.rol === 'admin' ? '<b>administrador</b>' : 'docente'}</td><td>${esc(d.colegio || 'todos')}</td><td>${d.estudiantes_colegio == null ? '—' : d.estudiantes_colegio}</td><td>${fecha(d.creado)}</td>
        <td class="acc"><button class="mini" data-ed="${esc(d.usuario)}">Editar</button><button class="mini" data-cl="${esc(d.usuario)}">Contraseña</button>${d.usuario === SES.usuario ? '' : `<button class="mini danger" data-bd="${esc(d.usuario)}">✕</button>`}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">No hay cuentas con estos filtros.</p>'}</div>`;
    const por = (u) => DOCS.find(d => d.usuario === u);
    $('admDoc').querySelectorAll('[data-ed]').forEach(b => b.onclick = async () => {
      const d = por(b.dataset.ed);
      const campos = [{ id: 'nombre', label: 'Nombre completo', valor: d.nombre, max: 120, requerido: true, full: true }];
      if (d.rol !== 'admin') campos.push({ id: 'colegio_id', label: 'Colegio', tipo: 'colegio', valor: d.colegio_id });
      const v = await editar({ titulo: 'Editar cuenta ' + d.usuario, campos });
      if (!v) return;
      if (v.colegio_id !== undefined) v.colegio_id = Number(v.colegio_id) || d.colegio_id;
      try { await apiCall(`/api/admin/docentes/${encodeURIComponent(d.usuario)}/editar`, { body: v }); toast('Cuenta actualizada.'); cargar(); } catch (x) { toast(esc(x.message)); }
    });
    $('admDoc').querySelectorAll('[data-cl]').forEach(b => b.onclick = async () => {
      const clave = await pedir({ titulo: 'Nueva contraseña para ' + b.dataset.cl, texto: 'Mínimo 10 caracteres. Entrégala a la persona en privado y pídele que la recuerde.', campo: true, tipo: 'text', placeholder: 'Nueva contraseña', boton: 'Cambiar contraseña' });
      if (clave == null) return;
      try { await apiCall(`/api/admin/docentes/${encodeURIComponent(b.dataset.cl)}/clave`, { body: { clave } }); toast('Contraseña cambiada.'); } catch (x) { toast(esc(x.message)); }
    });
    $('admDoc').querySelectorAll('[data-bd]').forEach(b => b.onclick = async () => {
      const ok = await pedir({ titulo: '¿Eliminar la cuenta ' + b.dataset.bd + '?', texto: 'La persona ya no podrá entrar al panel. Los datos de los estudiantes se conservan.', boton: 'Eliminar cuenta', peligro: true });
      if (!ok) return;
      try { await apiCall(`/api/admin/docentes/${encodeURIComponent(b.dataset.bd)}/borrar`, { body: {} }); toast('Cuenta eliminada.'); cargar(); } catch (x) { toast(esc(x.message)); }
    });
  }

  // ---------- colegios ----------
  function pintarColegios() {
    const txt = $('admBuscar').value.trim();
    let lista = COLS.map(x => Object.assign({ _n: B.norm(x.nombre + ' ' + x.municipio) }, x));
    if (txt) lista = B.filtrar(lista, txt).lista;
    else lista.sort((a, b) => (b.n_estudiantes + b.n_docentes) - (a.n_estudiantes + a.n_docentes) || a.nombre.localeCompare(b.nombre, 'es'));
    const total = lista.length, MAXF = 50;
    lista = lista.slice(0, MAXF);
    $('colTable').innerHTML = `<p class="muted small">${COLS.length} colegios en total${txt ? ` · ${total} coinciden` : ' · primero los que tienen estudiantes o docentes'}${total > MAXF ? ` · se muestran ${MAXF}, escribe en el buscador de arriba` : ''}.</p>
      <table class="adm"><thead><tr><th>Colegio</th><th>Municipio</th><th>Estudiantes</th><th>Docentes</th><th></th></tr></thead><tbody>
      ${lista.map(x => `<tr><td>${esc(x.nombre)}${x.origen === 'manual' ? ' <span class="sim">agregado</span>' : ''}</td><td>${esc(x.municipio)}</td><td>${x.n_estudiantes}</td><td>${x.n_docentes}</td>
        <td class="acc"><button class="mini" data-st="${x.id}">Estadísticas</button><button class="mini" data-ver="${x.id}">Panel</button><button class="mini danger" data-bc="${x.id}" data-n="${esc(x.nombre)}">✕</button></td></tr>`).join('')}</tbody></table>`;
    $('colTable').querySelectorAll('[data-st]').forEach(b => b.onclick = () => { busCol.set(b.dataset.st); $('admBuscar').value = ''; elegirTab('stats'); });
    $('colTable').querySelectorAll('[data-ver]').forEach(b => b.onclick = () => window.CFPanel.verColegio(b.dataset.ver));
    $('colTable').querySelectorAll('[data-bc]').forEach(b => b.onclick = async () => {
      const ok = await pedir({ titulo: '¿Eliminar ' + b.dataset.n + '?', texto: 'Se eliminan el colegio, sus cuentas docentes y todos sus estudiantes con su avance. No se puede deshacer.', boton: 'Eliminar colegio', peligro: true });
      if (!ok) return;
      try { await apiCall(`/api/admin/colegios/${b.dataset.bc}/borrar`, { body: {} }); await CF.cargarColegios(); cargar(); } catch (e) { toast(esc(e.message)); }
    });
  }
  $('colNombre').oninput = () => {
    const tx = $('colNombre').value.trim();
    const clave = tx.replace(/\b(colegio|instituto|instituci[oó]n|educativa|escuela|centro|educativo|de|del|la|el|los|las)\b/gi, ' ').trim();
    const p = clave.length >= 3 ? B.filtrar(COLS.map(x => Object.assign({ _n: B.norm(x.nombre) }, x)), clave).lista.slice(0, 3) : [];
    $('colSimilar').classList.toggle('hidden', !p.length);
    $('colSimilar').innerHTML = p.length ? 'Ya existen colegios parecidos: ' + p.map(x => '<b>' + esc(x.nombre) + '</b>').join(' · ') + '. Revisa que no lo estés repitiendo.' : '';
  };
  $('colForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const r = await apiCall('/api/admin/colegios', { body: { nombre: $('colNombre').value, municipio: $('colMunicipio').value } });
      $('colNombre').value = ''; $('colSimilar').classList.add('hidden');
      toast(`Colegio creado: <b>${esc(r.colegio.nombre)}</b>. Ya aparece en la lista para estudiantes y docentes.`, 6000);
      await CF.cargarColegios(); await cargarColegios(); pintarColegios();
    } catch (x) { toast(esc(x.message)); }
  };

  // ---------- exportar ----------
  $('admCsv').onclick = () => {
    const rows = [];
    if (tab === 'stats' && STATS) {
      rows.push(['Filtro', textoFiltro()], []);
      rows.push(['POR COLEGIO'], ['colegio', 'estudiantes', 'docentes', 'retos_promedio', 'terminaron', 'pct_terminaron', 'puntaje_promedio', 'tiempo_promedio_reto_seg', 'pistas_promedio']);
      STATS.por_colegio.forEach(f => rows.push([f.colegio, f.estudiantes, f.docentes, f.retos_promedio, f.terminaron, f.pct_terminaron, f.puntaje_promedio, f.tiempo_promedio_reto == null ? '' : f.tiempo_promedio_reto, f.pistas_promedio]));
      rows.push([], ['POR GRADO'], ['grado', 'estudiantes', 'retos_promedio', 'terminaron', 'puntaje_promedio', 'tiempo_promedio_reto_seg']);
      STATS.por_grado.forEach(f => rows.push([f.grado, f.estudiantes, f.retos_promedio, f.terminaron, f.puntaje_promedio, f.tiempo_promedio_reto == null ? '' : f.tiempo_promedio_reto]));
      rows.push([], ['POR RETO'], ['reto', 'titulo', 'intentaron', 'superaron', 'pct_superaron', 'tiempo_promedio_seg', 'intentos_promedio', 'pistas_promedio']);
      STATS.por_reto.forEach(r => rows.push([r.reto, r.titulo, r.intentaron, r.superaron, r.pct_superaron, r.tiempo_promedio == null ? '' : r.tiempo_promedio, r.intentos_promedio, r.pistas_promedio]));
    } else if (tab === 'est' && EST) {
      rows.push(['seudonimo', 'colegio', 'curso', 'edad', 'ruta', 'retos_superados', 'puntaje', 'tiempo_seg', 'pistas', 'intentos', 'simulado']);
      EST.estudiantes.forEach(e => rows.push([e.seudonimo, e.colegio, e.curso, e.edad, e.ruta || '', e.retos, e.puntaje, e.tiempo, e.pistas, e.intentos, e.simulado ? 1 : 0]));
    } else if (tab === 'doc' && DOCS) {
      rows.push(['usuario', 'nombre', 'rol', 'colegio']);
      DOCS.forEach(d => rows.push([d.usuario, d.nombre, d.rol, d.colegio || '']));
    } else return toast('No hay datos para exportar.');
    const csv = rows.map(r => r.map(v => /[;"\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'codigo_frontera_admin_' + { stats: 'estadisticas', est: 'estudiantes', doc: 'docentes' }[tab] + '.csv';
    a.click();
  };

  window.CFAdmin = { render };
})();
