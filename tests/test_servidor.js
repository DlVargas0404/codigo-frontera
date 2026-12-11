/*
 * Pruebas del servidor: cuentas, colegios, separación de datos por colegio, desbloqueo de la ruta,
 * verificación de retos en el servidor, cronómetro, puntaje y clasificación.
 *
 * Uso:  node tests/test_servidor.js                       (archivo local temporal)
 *       DATABASE_URL=postgres://... CF_PRUEBA_LIMPIAR_PG=si node tests/test_servidor.js
 *       (¡borra todas las tablas de esa base! úsalo solo con una base de pruebas)
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.CF_DATOS = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-datos-'));
process.env.CF_SECRETO = 'secreto-de-pruebas';
process.env.CF_ADMIN_USUARIO = 'admin';
process.env.CF_ADMIN_CLAVE = 'clave-admin-456';
process.env.CF_ADMIN_NOMBRE = 'Administrador';
const SOL = require('./soluciones.js');

let fail = 0, total = 0;
function check(name, cond, extra) { total++; if (!cond) fail++; console.log((cond ? 'ok   ' : 'FALLA') + ' ' + name + (cond ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); }
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  if (process.env.DATABASE_URL) {
    if (process.env.CF_PRUEBA_LIMPIAR_PG !== 'si') { console.log('Para probar con PostgreSQL agrega CF_PRUEBA_LIMPIAR_PG=si (borra las tablas de esa base).'); process.exit(1); }
    const { Pool } = require('pg');
    const { opcionesConexion } = require('../servidor/almacen_pg.js');
    const pool = new Pool(opcionesConexion(process.env.DATABASE_URL));
    await pool.query('DROP VIEW IF EXISTS v_ranking_reto, v_ranking_general; DROP TABLE IF EXISTS progreso, estudiantes, retos, docentes, colegios CASCADE;');
    await pool.end();
  }
  const { start, bd, LEVELS } = require('../server.js');
  const server = await start(0);
  console.log('Base de datos de la prueba:', bd().tipo, '\n');
  const base = `http://localhost:${server.address().port}`;
  const req = async (p, o = {}) => {
    const r = await fetch(base + p, { method: o.method || (o.body ? 'POST' : 'GET'), headers: Object.assign({ 'Content-Type': 'application/json' }, o.cf === false ? {} : { 'X-CF': '1' }, o.cookie ? { Cookie: o.cookie } : {}), body: o.body ? JSON.stringify(o.body) : undefined });
    let j = {}; try { j = await r.json(); } catch (e) { /* sin json */ }
    const raw = r.headers.get('set-cookie') || '';
    return { status: r.status, json: j, raw, cookie: raw.split(';')[0] };
  };

  // ---------- estado y archivos protegidos ----------
  const est = await req('/api/estado');
  check('Estado del servidor responde con versión y base de datos', est.status === 200 && est.json.servidor && est.json.version && est.json.bd, est.json);
  for (const f of ['/servidor/almacen_pg.js', '/db/schema.sql', '/datos/bd.json', '/server.js', '/tests/soluciones.js', '/package.json'])
    check(`Archivo interno no se sirve: ${f}`, (await fetch(base + f)).status === 403);
  check('El juego sí se sirve', (await fetch(base + '/js/reglas.js')).status === 200);

  // ---------- administrador y colegios ----------
  const adm = await req('/api/login', { body: { usuario: 'admin', clave: 'clave-admin-456' } });
  check('Administrador creado desde variables de entorno puede entrar', adm.status === 200 && adm.json.rol === 'admin', adm.json);
  check('Cookie de sesión HttpOnly y SameSite=Strict', /HttpOnly/.test(adm.raw) && /SameSite=Strict/.test(adm.raw), adm.raw);
  const A = adm.cookie;
  check('Petición POST sin cabecera del juego → 403', (await req('/api/login', { cf: false, body: { usuario: 'admin', clave: 'clave-admin-456' } })).status === 403);
  const cA = (await req('/api/admin/colegios', { cookie: A, body: { nombre: 'Colegio de Pruebas Alfa', municipio: 'Cúcuta' } })).json.colegio;
  const cB = (await req('/api/admin/colegios', { cookie: A, body: { nombre: 'Colegio de Pruebas Beta', municipio: 'Villa del Rosario' } })).json.colegio;
  check('El administrador crea colegios', cA && cB && cA.nombre === 'Colegio de Pruebas Alfa', { cA, cB });
  check('No se puede repetir un colegio', (await req('/api/admin/colegios', { cookie: A, body: { nombre: 'Colegio de Pruebas Alfa', municipio: 'Cúcuta' } })).status === 400);
  const pub = await req('/api/colegios');
  const nCat = require('../db/colegios_cucuta.json').colegios.length;
  check(`Catálogo cargado: ${nCat} colegios de Cúcuta + 2 creados`, pub.json.colegios.length === nCat + 2, pub.json.colegios.length);
  check('El catálogo incluye colegios del listado de la SEM y de la búsqueda web', pub.json.colegios.some(c => c.nombre === 'Instituto Técnico Nacional de Comercio') && pub.json.colegios.some(c => c.nombre === 'Centro Educativo Comfanorte'));
  check('La lista pública de colegios no muestra datos internos', !/CF-[A-Z0-9]{6}/.test(JSON.stringify(pub.json)));
  const catAdmin = (await req('/api/admin/colegios', { cookie: A })).json.colegios;
  check('El administrador ve todos los colegios del catálogo', catAdmin.filter(c => c.origen === 'catalogo').length === nCat);
  const comercio = catAdmin.find(c => c.nombre === 'Instituto Técnico Nacional de Comercio');
  const dCat = await req('/api/docentes/registro', { body: { usuario: 'profe.comercio', nombre: 'Docente Comercio', clave: 'clave-docente-9', colegio_id: comercio.id, codigo: 'Codigo_Frontera26' } });
  check('Un docente se registra en un colegio del catálogo', dCat.status === 200 && dCat.json.colegio_id === comercio.id, dCat.json);
  const eCat = await req('/api/estudiantes/registro', { body: { colegio_id: comercio.id, seudonimo: 'orion_2', grado: 10, grupo: 'B', edad: 'mayor', pin: '4321' } });
  check('Un estudiante se registra en un colegio del catálogo', eCat.status === 200 && eCat.json.estudiante.colegio.nombre === 'Instituto Técnico Nacional de Comercio', eCat.json);

  // ---------- registro de docentes ----------
  check('Registro docente sin el código de acceso docente → 403', (await req('/api/docentes/registro', { body: { usuario: 'profe.a', nombre: 'Docente A', clave: 'clave-docente-1', colegio_id: cA.id, codigo: '' } })).status === 403);
  check('Registro docente con código equivocado (otras mayúsculas) → 403', (await req('/api/docentes/registro', { body: { usuario: 'profe.a', nombre: 'Docente A', clave: 'clave-docente-1', colegio_id: cA.id, codigo: 'codigo_frontera26' } })).status === 403);
  check('Registro docente con contraseña corta → 400', (await req('/api/docentes/registro', { body: { usuario: 'profe.a', nombre: 'Docente A', clave: 'corta', colegio_id: cA.id, codigo: 'Codigo_Frontera26' } })).status === 400);
  const dA = await req('/api/docentes/registro', { body: { usuario: 'profe.a', nombre: 'Docente A', clave: 'clave-docente-1', colegio_id: cA.id, codigo: 'Codigo_Frontera26' } });
  check('Registro docente eligiendo el colegio y con el código de acceso → 200 y sesión', dA.status === 200 && dA.json.colegio_id === cA.id && dA.cookie.startsWith('cf_doc='), dA.json);
  check('Usuario docente repetido → 400', (await req('/api/docentes/registro', { body: { usuario: 'PROFE.A', nombre: 'Otro', clave: 'clave-docente-1', colegio_id: cA.id, codigo: 'Codigo_Frontera26' } })).status === 400);
  const dB = await req('/api/docentes/registro', { body: { usuario: 'profe.b', nombre: 'Docente B', clave: 'clave-docente-2', colegio_id: cB.id, codigo: 'Codigo_Frontera26' } });
  const DA = dA.cookie, DB_ = dB.cookie;
  check('Login docente con clave incorrecta → 401 con mensaje genérico', (await req('/api/login', { body: { usuario: 'profe.a', clave: 'mala-clave-0' } })).json.error === 'Usuario o contraseña incorrectos.');
  check('Docente no puede gestionar colegios', (await req('/api/admin/colegios', { cookie: DA })).status === 403);
  check('Cookie manipulada no da acceso', (await req('/api/panel', { cookie: DA.replace(/.$/, c => c === 'A' ? 'B' : 'A') })).status === 401);

  // ---------- registro de estudiantes ----------
  const regE = (b) => req('/api/estudiantes/registro', { body: Object.assign({ colegio_id: cA.id, grado: 6, grupo: 'A', edad: 'menor', pin: '1234' }, b) });
  check('Seudónimo con número de teléfono → 400', (await regE({ seudonimo: 'tel3001234567' })).status === 400);
  check('Grado 12 → 400', (await regE({ seudonimo: 'halcon_7', grado: 12 })).status === 400);
  check('Grupo no válido → 400', (await regE({ seudonimo: 'halcon_7', grupo: 'AB' })).status === 400);
  check('PIN de 3 cifras → 400', (await regE({ seudonimo: 'halcon_7', pin: '123' })).status === 400);
  const e1 = await regE({ seudonimo: 'halcon_7', grupo: 'a' });
  check('Registro de estudiante: grupo «a» se guarda como 6-A', e1.status === 200 && e1.json.estudiante.grado_grupo === '6-A', e1.json);
  check('Antes de la prueba de ubicación no hay retos abiertos', e1.json.desbloqueados.length === 0, e1.json.desbloqueados);
  check('Seudónimo repetido en el mismo colegio (otras mayúsculas) → 400', (await regE({ seudonimo: 'HALCON_7' })).status === 400);
  const e2 = await regE({ seudonimo: 'pixel_3', grado: 6, grupo: '1', edad: 'mayor' });
  check('Grupo «1» se guarda como 6-01', e2.json.estudiante && e2.json.estudiante.grado_grupo === '6-01', e2.json);
  const e3 = await req('/api/estudiantes/registro', { body: { colegio_id: cB.id, seudonimo: 'halcon_7', grado: 9, grupo: 'B', edad: 'mayor', pin: '5678' } });
  check('El mismo seudónimo sí puede existir en otro colegio', e3.status === 200, e3.json);
  const E1 = e1.cookie, E2 = e2.cookie, E3 = e3.cookie;
  check('Login de estudiante con PIN incorrecto → 401', (await req('/api/estudiantes/login', { body: { colegio_id: cA.id, seudonimo: 'halcon_7', pin: '0000' } })).status === 401);
  const lg = await req('/api/estudiantes/login', { body: { colegio_id: cA.id, seudonimo: 'Halcon_7', pin: '1234' } });
  check('Login de estudiante con seudónimo y PIN', lg.status === 200 && lg.json.estudiante.seudonimo === 'halcon_7', lg.json);

  // ---------- ruta y desbloqueo ----------
  check('Intento antes de la prueba de ubicación → 409', (await req('/api/retos/0-1/intento', { cookie: E1, body: SOL.intento(LEVELS[0], '0-1') })).status === 409);
  const u1 = await req('/api/ubicacion', { cookie: E1, body: { puntaje: 0 } });
  check('Puntaje 0 → ruta exploradora con solo 0-1 abierto', u1.json.estudiante.ruta === 'exploradora' && u1.json.desbloqueados.join() === '0-1', u1.json);
  check('La ruta no se puede cambiar repitiendo la prueba', (await req('/api/ubicacion', { cookie: E1, body: { puntaje: 3 } })).json.estudiante.ruta === 'exploradora');
  const u3 = await req('/api/ubicacion', { cookie: E3, body: { puntaje: 3 } });
  check('Puntaje 3 → ruta directa: nivel 0 de repaso + 1-1 abiertos', u3.json.estudiante.ruta === 'directa' && u3.json.desbloqueados.includes('1-1') && u3.json.desbloqueados.includes('0-5') && !u3.json.desbloqueados.includes('1-2'), u3.json.desbloqueados);
  check('Reto bloqueado → 403', (await req('/api/retos/0-2/intento', { cookie: E1, body: SOL.intento(LEVELS[1], '0-2') })).status === 403);
  check('Sin abrir el reto (cronómetro detenido) → 409', (await req('/api/retos/0-1/intento', { cookie: E1, body: SOL.intento(LEVELS[0], '0-1') })).status === 409);
  await req('/api/retos/0-1/reloj', { cookie: E1, body: { accion: 'iniciar' } });
  check('Bloque no permitido en el reto → 400', (await req('/api/retos/0-1/intento', { cookie: E1, body: { bloques: [{ type: 'mientras_no_meta', body: [] }] } })).status === 400);

  // ---------- cronómetro, verificación y puntaje ----------
  await req('/api/retos/0-1/reloj', { cookie: E1, body: { accion: 'iniciar' } });
  await sleep(2200);
  const lat = await req('/api/retos/0-1/reloj', { cookie: E1, body: { accion: 'latido' } });
  check('El cronómetro acumula el tiempo en el servidor', lat.json.tiempo >= 2 && lat.json.puntaje_posible <= 1000 - 2 * 2, lat.json);
  const mal = await req('/api/retos/0-1/intento', { cookie: E1, body: { bloques: [{ type: 'repetir', n: 2, body: [{ type: 'avanzar' }] }] } });
  check('Programa incorrecto → no se supera y cuenta el intento', mal.json.ok === false && mal.json.progreso.intentos === 1, mal.json);
  await req('/api/retos/0-1/pista', { cookie: E1, body: {} });
  const bien = await req('/api/retos/0-1/intento', { cookie: E1, body: SOL.intento(LEVELS[0], '0-1') });
  const t01 = bien.json.progreso && bien.json.progreso.tiempo_completado;
  check('Programa correcto → reto superado y 0-2 desbloqueado', bien.json.ok && bien.json.nuevo && bien.json.desbloqueados.includes('0-2') && bien.json.siguiente === '0-2', bien.json);
  check('Puntaje = 1000 − 2·segundos + 50 por estrella', bien.json.progreso.puntaje === 1000 - 2 * t01 + 50 * (bien.json.progreso.estrellas.filter(Boolean).length - 1) && t01 >= 2, bien.json.progreso);
  check('Se registra que usó pistas', bien.json.progreso.pistas === 1 && bien.json.progreso.sin_pistas === false, bien.json.progreso);
  const otra = await req('/api/retos/0-1/intento', { cookie: E1, body: SOL.intento(LEVELS[0], '0-1') });
  check('Repetir un reto superado no cambia su tiempo', otra.json.progreso.tiempo_completado === t01 && otra.json.nuevo === false, otra.json.progreso);
  // Código «tramposo»: el servidor lo vuelve a ejecutar y no lo acepta
  await req('/api/retos/1-1/reloj', { cookie: E3, body: { accion: 'iniciar' } });
  check('Código que no llega a la meta no se acepta aunque el navegador diga lo contrario', (await req('/api/retos/1-1/intento', { cookie: E3, body: { codigo: 'avanzar()\n', ok: true } })).json.ok === false);

  // completar todos los retos con halcon_7 (ruta exploradora)
  for (const l of LEVELS.slice(1)) {
    await req(`/api/retos/${l.id}/reloj`, { cookie: E1, body: { accion: 'iniciar' } });
    const r = await req(`/api/retos/${l.id}/intento`, { cookie: E1, body: SOL.intento(l, l.id) });
    if (!r.json.ok) check('Superar ' + l.id, false, r.json);
  }
  const atajo = await req('/api/retos/2-1/intento', { cookie: E1, body: { codigo: 'while not en_meta():\n    if camino_libre():\n        avanzar()\n    else:\n        girar_derecha()\n' } });
  check('El servidor exige el requisito del reto (un atajo con while no vale)', atajo.json.ok === false, atajo.json);
  const salidaMal = await req('/api/retos/4-3/intento', { cookie: E1, body: { codigo: 'print([1, 2, 3])\navanzar()\n' } });
  check('El servidor revisa lo que imprime el programa en cada mapa', salidaMal.json.ok === false, salidaMal.json);
  const yo = await req('/api/yo', { cookie: E1 });
  check('halcon_7 completó los 9 retos', Object.values(yo.json.retos).filter(r => r.completado).length === LEVELS.length, yo.json);
  // pixel_3: solo el primer reto, más lento
  await req('/api/ubicacion', { cookie: E2, body: { puntaje: 1 } });
  await req('/api/retos/0-1/reloj', { cookie: E2, body: { accion: 'iniciar' } });
  await sleep(3200);
  await req('/api/retos/0-1/intento', { cookie: E2, body: SOL.intento(LEVELS[0], '0-1') });

  // ---------- clasificación ----------
  const rk = await req('/api/ranking', { cookie: E2 });
  const r01 = rk.json.por_reto && rk.json.por_reto['0-1'];
  check('Top 5 del reto 0-1: primero el más rápido', r01 && r01.length === 2 && r01[0].seudonimo === 'halcon_7' && r01[1].yo === true && r01[0].tiempo <= r01[1].tiempo, rk.json);
  check('Clasificación general: solo quienes terminaron todos los retos', rk.json.general.length === 1 && rk.json.general[0].seudonimo === 'halcon_7' && rk.json.general[0].tiempo_promedio >= 0, rk.json.general);
  check('La clasificación no muestra datos de otro colegio', !JSON.stringify(rk.json).includes('Beta') && (await req('/api/ranking', { cookie: E3 })).json.por_reto['0-1'].length === 0);
  const rkg = await req('/api/ranking?alcance=grupo', { cookie: E2 });
  check('Clasificación filtrada por grupo (6-01)', rkg.json.por_reto['0-1'].length === 1 && rkg.json.por_reto['0-1'][0].seudonimo === 'pixel_3', rkg.json.por_reto['0-1']);

  // ---------- panel docente por colegio ----------
  const pA = await req('/api/panel', { cookie: DA });
  check('Docente A ve solo los estudiantes de su colegio', pA.status === 200 && pA.json.estudiantes.length === 2 && pA.json.colegio.id === cA.id, pA.json);
  check('El panel lista los grupos del colegio', pA.json.grupos.map(g => g.etiqueta).join() === '6-01,6-A', pA.json.grupos);
  const pAf = await req('/api/panel?grado=6&grupo=A', { cookie: DA });
  check('Filtro por grado y grupo', pAf.json.estudiantes.length === 1 && pAf.json.estudiantes[0].seudonimo === 'halcon_7', pAf.json.estudiantes);
  const pB = await req('/api/panel?colegio=' + cA.id, { cookie: DB_ });
  check('Docente B no puede ver el colegio A aunque lo pida', pB.json.colegio.id === cB.id && !pB.json.estudiantes.some(e => e.seudonimo === 'pixel_3'), pB.json);
  const idPixel = pA.json.estudiantes.find(e => e.seudonimo === 'pixel_3').id;
  check('Docente B no puede cambiar el PIN de un estudiante del colegio A', (await req(`/api/panel/estudiantes/${idPixel}/pin`, { cookie: DB_, body: { pin: '9999' } })).status === 404);
  check('Docente A cambia el PIN de su estudiante', (await req(`/api/panel/estudiantes/${idPixel}/pin`, { cookie: DA, body: { pin: '9999' } })).status === 200);
  check('El estudiante entra con el PIN nuevo', (await req('/api/estudiantes/login', { body: { colegio_id: cA.id, seudonimo: 'pixel_3', pin: '9999' } })).status === 200);
  const rkd = await req('/api/ranking?grado=6', { cookie: DA });
  check('El docente consulta la clasificación de su colegio', rkd.status === 200 && rkd.json.por_reto['0-1'].length === 2, rkd.json);
  check('Docente no puede borrar todos los datos (solo admin)', (await req('/api/panel/borrar', { cookie: DA, body: {} })).status === 403);
  const demo = await req('/api/panel/demo', { cookie: DA, body: {} });
  check('Datos simulados creados en el colegio del docente', demo.json.creados === 12, demo.json);
  const rkSim = await req('/api/ranking', { cookie: DA });
  check('Top 5 máximo por reto y en la general', Object.values(rkSim.json.por_reto).every(l => l.length <= 5) && rkSim.json.general.length <= 5 && rkSim.json.general.length >= 2, rkSim.json.general);
  check('Un estudiante simulado no puede iniciar sesión', (await req('/api/estudiantes/login', { body: { colegio_id: cA.id, seudonimo: 'condor_3', pin: '1234' } })).status === 401);
  await req('/api/panel/borrar-simulados', { cookie: DA, body: {} });
  check('Borrar simulados deja solo los reales', (await req('/api/panel', { cookie: DA })).json.estudiantes.length === 2);
  const pAdm = await req('/api/panel?colegio=' + cB.id, { cookie: A });
  check('El administrador puede ver cualquier colegio', pAdm.json.colegio.id === cB.id && pAdm.json.colegios.length === nCat + 2, pAdm.json);
  await req('/api/admin/docentes/profe.b/borrar', { cookie: A, body: {} });
  check('Si se elimina la cuenta, su sesión deja de valer', (await req('/api/panel', { cookie: DB_ })).status === 401);
  check('Tutor sin clave de IA → 503 (no 403)', (await req('/api/tutor', { cookie: E2, body: { reto_id: '0-1', pregunta: 'hola' } })).status === 503);

  // ---------- sección de administración ----------
  check('Un docente no puede ver las estadísticas generales', (await req('/api/admin/estadisticas', { cookie: DA })).status === 403);
  check('Un estudiante no puede ver las estadísticas generales', (await req('/api/admin/estadisticas', { cookie: E2 })).status === 401);
  const st = await req('/api/admin/estadisticas', { cookie: A });
  check('Estadísticas generales: totales, por colegio, por grado y por reto', st.status === 200 && st.json.total.estudiantes >= 3 && st.json.por_colegio.length >= 2 && st.json.por_grado.length >= 2 && st.json.por_reto.length === LEVELS.length, st.json.total);
  check('Las estadísticas cuentan a quien terminó todos los retos', st.json.total.terminaron === 1 && st.json.por_reto[0].superaron >= 2, st.json.total);
  const stF = await req(`/api/admin/estadisticas?colegio=${cA.id}&grado=6&grupo=A`, { cookie: A });
  check('Estadísticas filtradas por colegio, grado y curso', stF.json.total.estudiantes === 1 && stF.json.por_curso.length === 1 && stF.json.por_curso[0].curso === '6-A', stF.json.total);
  const le = await req('/api/admin/estudiantes?grado=6', { cookie: A });
  check('El administrador lista estudiantes de todos los colegios con filtros', le.json.total === 2 && le.json.estudiantes.every(e => e.grado === 6 && e.colegio), le.json);
  const idHalcon = le.json.estudiantes.find(e => e.seudonimo === 'halcon_7').id;
  check('Editar estudiante: seudónimo repetido en el colegio → 400', (await req(`/api/admin/estudiantes/${idHalcon}/editar`, { cookie: A, body: { seudonimo: 'PIXEL_3' } })).status === 400);
  const ed = await req(`/api/admin/estudiantes/${idHalcon}/editar`, { cookie: A, body: { seudonimo: 'halcon_8', grado: 7, grupo: 'b', colegio_id: cA.id } });
  check('El administrador edita seudónimo, grado y curso de un estudiante', ed.status === 200 && (await req('/api/admin/estudiantes?q=halcon_8', { cookie: A })).json.estudiantes[0].curso === '7-B');
  check('Un docente no puede usar la edición del administrador', (await req(`/api/admin/estudiantes/${idHalcon}/editar`, { cookie: DA, body: { grado: 8 } })).status === 403);
  await req(`/api/admin/estudiantes/${idHalcon}/reiniciar`, { cookie: A, body: {} });
  const yo2 = await req('/api/yo', { cookie: E1 });
  check('Reiniciar avance: sin retos y vuelve a la prueba de ubicación', Object.keys(yo2.json.retos).length === 0 && yo2.json.estudiante.ruta === null, yo2.json);
  const dc = await req('/api/admin/docentes/profe.a/editar', { cookie: A, body: { nombre: 'Docente A Editado', colegio_id: comercio.id } });
  check('El administrador cambia el nombre y el colegio de un docente', dc.status === 200 && (await req('/api/panel', { cookie: DA })).json.colegio.id === comercio.id);
  await req('/api/admin/docentes/profe.a/clave', { cookie: A, body: { clave: 'nueva-clave-123' } });
  check('Tras cambiar la contraseña, el docente entra con la nueva', (await req('/api/login', { body: { usuario: 'profe.a', clave: 'nueva-clave-123' } })).status === 200 && (await req('/api/login', { body: { usuario: 'profe.a', clave: 'clave-docente-1' } })).status === 401);

  server.close();
  await bd().cerrar();
  console.log(fail ? `\n${fail} de ${total} pruebas fallaron` : `\nLas ${total} pruebas del servidor pasaron`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
