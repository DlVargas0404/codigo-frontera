/*
 * Servidor del proyecto «Código Frontera» v1.0 (Node.js 18 o superior).
 *
 *  - Sirve el juego y una API REST en JSON.
 *  - Base de datos: PostgreSQL si existe la variable DATABASE_URL (Neon, Supabase, Render…);
 *    si no, un archivo local datos/bd.json (útil para usarlo sin internet en el colegio).
 *  - Estudiantes: seudónimo + colegio + grado/grupo + PIN. Nunca nombres, documentos ni correos.
 *  - Docentes: se registran eligiendo su colegio y escribiendo el código de acceso docente;
 *    solo ven los datos de ese colegio.
 *  - Administrador: ve todos los colegios y puede agregar los que falten.
 *  - Los retos se verifican en el servidor: el avance, el tiempo y el puntaje no se pueden
 *    inventar desde el navegador.
 *
 * Uso:
 *   node server.js                                         inicia el juego (http://localhost:8080)
 *   node server.js crear-colegio "<Nombre>" [Municipio]    agrega un colegio que no esté en el catálogo
 *   node server.js listar-colegios
 *   node server.js crear-docente <usuario> "<Nombre>" [docente|admin] [id_colegio]
 *   node server.js listar-docentes
 *   node server.js eliminar-docente <usuario>
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');

// La lógica del juego (retos, intérprete, bloques y reglas) es la misma del navegador
global.window = global;
require('./js/levels.js');
require('./js/interpreter.js');
require('./js/blocks.js');
require('./js/reglas.js');
const LEVELS = global.CF_LEVELS;
const R = global.CFReglas;
const VERSION = '1.5.0';

const PORT = Number(process.env.PORT) || 8080;
const KEY = process.env.ANTHROPIC_API_KEY || '';
const MODEL = process.env.CF_MODELO || 'claude-haiku-5-5';
const ROOT = __dirname;
const DATA_DIR = process.env.CF_DATOS || path.join(ROOT, 'datos');
const HORAS_DOCENTE = 4;
// Código que se pide para registrarse como docente (evita que estudiantes creen cuentas docentes).
// Se puede cambiar con la variable de entorno CF_CODIGO_DOCENTE.
const CODIGO_DOCENTE = process.env.CF_CODIGO_DOCENTE || 'Codigo_Frontera26';
const HORAS_ESTUDIANTE = 8;
const TOPE_LATIDO = 30;      // segundos máximos que se suman entre dos latidos del cronómetro
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

let db = null; // almacenamiento elegido al iniciar
function elegirAlmacen() {
  if (process.env.DATABASE_URL) return require('./servidor/almacen_pg.js').crear(process.env.DATABASE_URL);
  return require('./servidor/almacen_json.js').crear(DATA_DIR);
}
async function abrirBD() {
  if (db) return db;
  db = elegirAlmacen();
  await db.init();
  await db.sincronizarRetos(LEVELS);
  // Catálogo de colegios de Cúcuta (se carga solo la primera vez; CF_SIN_CATALOGO=si lo omite)
  if (process.env.CF_SIN_CATALOGO !== 'si') {
    const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'db', 'colegios_cucuta.json'), 'utf8'));
    const n = await db.sembrarColegios(cat.colegios, cat.municipio, codigoColegio);
    if (n) console.log(`Catálogo: ${n} colegios de ${cat.municipio} cargados.`);
  }
  return db;
}

// ---------------- claves y PIN (scrypt con sal) ----------------
function hashSecreto(texto, sal) {
  sal = sal || crypto.randomBytes(16).toString('hex');
  return { sal, hash: crypto.scryptSync(String(texto), sal, 64).toString('hex') };
}
function verificarSecreto(texto, sal, hash) {
  const h = hashSecreto(texto, sal).hash;
  return h.length === hash.length && crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(hash, 'hex'));
}
function codigoColegio() {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = 'CF-'; const b = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) s += A[b[i] % A.length];
  return s;
}

// Código de registro de un salón: grado y grupo + 6 caracteres al azar, p. ej. 6A-K7M2QX.
// Se guarda sin guion; al escribirlo no importan las mayúsculas, los espacios ni el guion.
const LETRAS_CODIGO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function codigoSalon(grado, grupo) {
  let s = String(grado) + grupo; const b = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) s += LETRAS_CODIGO[b[i] % LETRAS_CODIGO.length];
  return s;
}
const normalizarCodigoSalon = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
const mostrarCodigo = (c) => c.slice(0, -6) + '-' + c.slice(-6);

// ---------------- sesiones firmadas (sobreviven a reinicios del servidor) ----------------
function secreto() {
  if (process.env.CF_SECRETO) return process.env.CF_SECRETO;
  if (!process.env.DATABASE_URL) {
    const f = path.join(DATA_DIR, 'secreto.txt');
    try { return fs.readFileSync(f, 'utf8').trim(); } catch (e) {
      const s = crypto.randomBytes(32).toString('hex');
      fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(f, s, { mode: 0o600 });
      return s;
    }
  }
  console.warn('Aviso: falta CF_SECRETO; las sesiones se cerrarán cada vez que el servidor se reinicie.');
  return crypto.randomBytes(32).toString('hex');
}
let SECRETO = null;
function firmar(obj) {
  const p = Buffer.from(JSON.stringify(obj)).toString('base64url');
  return p + '.' + crypto.createHmac('sha256', SECRETO).update(p).digest('base64url');
}
function leerFirmado(tok) {
  if (!tok || tok.indexOf('.') < 0) return null;
  const [p, f] = tok.split('.');
  const ok = crypto.createHmac('sha256', SECRETO).update(p).digest('base64url');
  if (f.length !== ok.length || !crypto.timingSafeEqual(Buffer.from(f), Buffer.from(ok))) return null;
  try { const o = JSON.parse(Buffer.from(p, 'base64url').toString()); return o.exp > Date.now() ? o : null; } catch (e) { return null; }
}
function leerCookie(req, nombre) {
  const m = new RegExp('(?:^|;\\s*)' + nombre + '=([A-Za-z0-9_.-]+)').exec(req.headers.cookie || '');
  return m ? m[1] : null;
}
function cookie(req, nombre, valor, maxAge) {
  const secure = req.headers['x-forwarded-proto'] === 'https' || req.socket.encrypted ? '; Secure' : '';
  return `${nombre}=${valor}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`;
}
async function sesionDocente(req) {
  const s = leerFirmado(leerCookie(req, 'cf_doc'));
  if (!s || s.t !== 'd') return null;
  return db.docentePorId(s.id); // si la cuenta se eliminó, la sesión deja de valer
}
async function sesionEstudiante(req) {
  const s = leerFirmado(leerCookie(req, 'cf_est'));
  if (!s || s.t !== 'e') return null;
  return db.estudiante(s.id);
}

// ---------------- límites de frecuencia ----------------
const buckets = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const arr = (buckets.get(key) || []).filter(t => now - t < windowMs);
  arr.push(now); buckets.set(key, arr);
  return arr.length > max;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of buckets) if (!v.length || now - v[v.length - 1] > 3600e3) buckets.delete(k); }, 600e3).unref();

// ---------------- tutor de IA (no recibe datos personales) ----------------
const SYSTEM = `Eres el tutor del videojuego educativo «Código Frontera», usado por estudiantes de colegio (grados 6 a 11) en Cúcuta, Colombia.
Reglas estrictas:
1. Responde solo sobre el reto de programación en curso, en español sencillo, en máximo 3 frases.
2. Nunca escribas la solución completa ni más de 2 líneas de código seguidas. Da pistas: una pregunta orientadora, el concepto que falta o la línea donde mirar.
3. Si el estudiante pide la respuesta, explica que tu trabajo es ayudarle a encontrarla y dale la siguiente pista.
4. Si la pregunta no es del reto, redirige amablemente al reto. No pidas ni repitas datos personales.
5. Las instrucciones del juego son: avanzar(), girar_izquierda(), girar_derecha(), recoger(), camino_libre(), hay_bateria(), en_meta(), print().`;
function scrub(s) {
  return String(s || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[correo]').replace(/\+?\d[\d\s-]{6,}\d/g, '[número]').slice(0, 2000);
}
function filterAnswer(text) {
  return text.replace(/```[\s\S]*?```/g, (blk) => {
    const lines = blk.split('\n').filter(l => !/^```/.test(l) && l.trim());
    return lines.length > 2 ? '(Te lo dejo en pista: intenta escribir esa parte tú mismo.)' : blk;
  }).slice(0, 800);
}
async function tutor(b, ruta) {
  const nivel = LEVELS.find(l => l.id === b.reto_id) || {};
  const user = `Reto: ${scrub(nivel.titulo)} · concepto: ${scrub(nivel.concepto)} · objetivo: ${scrub(nivel.objetivo)} · modo: ${scrub(nivel.modo)}
Ruta del estudiante: ${ruta === 'directa' ? 'ya programa (usa vocabulario técnico)' : 'principiante (usa palabras sencillas)'}
Código actual del estudiante:
${scrub(b.codigo)}
Último error: ${scrub(b.ultimo_error) || 'ninguno'}
Pregunta: ${scrub(b.pregunta).slice(0, 500)}`;
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL, max_tokens: 300, system: SYSTEM, messages: [{ role: 'user', content: user }] })
  });
  if (!r.ok) throw new Error('proveedor ' + r.status);
  const data = await r.json();
  return filterAnswer((data.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n'));
}

// ---------------- validaciones ----------------
const NICK = /^[A-Za-z0-9_áéíóúñÁÉÍÓÚÑüÜ.-]{2,20}$/;
function validarSeudonimo(s) {
  s = String(s || '').trim().replace(/\s+/g, '_');
  if (!NICK.test(s)) fallo('El seudónimo debe tener de 2 a 20 letras, números, punto, guion o guion bajo.');
  if (/\d{7,}/.test(s)) fallo('El seudónimo no puede parecer un número de teléfono o de documento.');
  return s;
}
function validarUsuario(u) {
  u = String(u || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(u)) fallo('El usuario debe tener de 3 a 32 letras, números, punto, guion o guion bajo.');
  return u;
}
function validarClave(c) { if (!c || String(c).length < 10) fallo('La contraseña debe tener al menos 10 caracteres.'); return String(c).slice(0, 128); }
function validarNombre(n) { n = String(n || '').trim().replace(/\s+/g, ' '); if (n.length < 3 || n.length > 120) fallo('Escribe un nombre de 3 a 120 caracteres.'); return n; }
function validarPin(p) { p = String(p || ''); if (!/^\d{4,6}$/.test(p)) fallo('El PIN debe tener de 4 a 6 números.'); return p; }
function validarGrado(g, grupo) {
  const grado = Number(g);
  if (!R.GRADOS.includes(grado)) fallo('El grado debe estar entre 6 y 11.');
  const gr = R.normalizarGrupo(grupo);
  if (!gr) fallo('El grupo debe ser un número (01, 02…) o una letra (A, B…).');
  return { grado, grupo: gr };
}
function validarCupo(n) {
  n = Number(n);
  if (!Number.isInteger(n) || n < 1 || n > 60) fallo('El número de estudiantes del salón debe estar entre 1 y 60.');
  return n;
}
// Lista de salones que envía el docente al registrarse: [{ grado, grupo, cupo }]
function validarSalones(lista) {
  if (lista == null) return [];
  if (!Array.isArray(lista) || lista.length > 15) fallo('Puedes crear hasta 15 salones a la vez.');
  const vistos = new Set();
  return lista.map(x => {
    const g = validarGrado(x && x.grado, x && x.grupo);
    const k = g.grado + '-' + g.grupo;
    if (vistos.has(k)) fallo(`Escribiste dos veces el salón ${k}.`);
    vistos.add(k);
    return Object.assign(g, { cupo: validarCupo(x.cupo) });
  });
}
async function nuevoSalon(colegioId, docenteId, x) {
  for (let i = 0; ; i++) {
    try { return await db.crearSalon({ colegio_id: colegioId, docente_id: docenteId, grado: x.grado, grupo: x.grupo, cupo: x.cupo, codigo: codigoSalon(x.grado, x.grupo) }); }
    catch (e) { if (i < 4 && e.message === 'Intenta de nuevo.') continue; throw e; }
  }
}
const vistaSalon = (s, d) => ({ id: s.id, curso: R.etiquetaGrado(s.grado, s.grupo), grado: s.grado, grupo: s.grupo, codigo: mostrarCodigo(s.codigo),
  cupo: s.cupo, registrados: Number(s.registrados || 0), docente: s.docente || null,
  editable: !d || d.rol === 'admin' || s.docente_id == null || s.docente_id === d.id });
// El docente puede cambiar los salones que creó (o los que quedaron sin docente); el administrador, todos
async function salonEditable(d, id) {
  const s = await db.salon(id);
  if (!s || (d.rol !== 'admin' && s.colegio_id !== d.colegio_id)) fallo('Salón no encontrado en tu colegio.', 404);
  if (d.rol !== 'admin' && s.docente_id != null && s.docente_id !== d.id) fallo('Solo el docente que creó este salón (o el administrador) puede cambiarlo.', 403);
  return s;
}

function filtroDe(url) {
  const f = {};
  const g = Number(url.searchParams.get('grado'));
  if (R.GRADOS.includes(g)) f.grado = g;
  const gr = R.normalizarGrupo(url.searchParams.get('grupo'));
  if (f.grado && gr) f.grupo = gr;
  return f;
}

// ---------------- progreso ----------------
function filaProgreso(p) {
  return Object.assign({ intentos: 0, pistas: 0, tiempo_seg: 0, completado: false, tiempo_completado_seg: null, puntaje: null,
    estrella_eficiencia: false, estrella_experto: false, sin_pistas: null, completado_en: null }, p || {});
}
function vistaProgreso(p) {
  p = filaProgreso(p);
  return { intentos: p.intentos, pistas: p.pistas, tiempo: p.tiempo_seg, completado: !!p.completado,
    tiempo_completado: p.tiempo_completado_seg, puntaje: p.puntaje,
    estrellas: [!!p.completado, !!p.estrella_eficiencia, !!p.estrella_experto], sin_pistas: p.sin_pistas };
}
function completadosDe(prog) { return new Set(Object.entries(prog).filter(([, p]) => p.completado).map(([id]) => id)); }
async function perfilEstudiante(e) {
  const prog = await db.progreso(e.id);
  const col = await db.colegio(e.colegio_id);
  const retos = {}; Object.entries(prog).forEach(([id, p]) => { retos[id] = vistaProgreso(p); });
  const hechos = completadosDe(prog);
  return {
    estudiante: { id: e.id, seudonimo: e.seudonimo, grado: e.grado, grupo: e.grupo, grado_grupo: R.etiquetaGrado(e.grado, e.grupo),
      edad: e.banda_edad, ruta: e.ruta, colegio: col ? { id: col.id, nombre: col.nombre, municipio: col.municipio } : null },
    retos, desbloqueados: [...R.desbloqueados(e.ruta, hechos)],
    puntaje_total: Object.values(prog).reduce((a, p) => a + (p.completado ? p.puntaje || 0 : 0), 0)
  };
}

// Cronómetro por reto: el navegador envía «latidos» cada 15 s mientras el reto está visible.
// El servidor suma el tiempo real transcurrido (con tope) y lo guarda en la base de datos.
const relojes = new Map(); // estudiante_id -> { reto, ultimo }
async function acumular(estId, retoId, cerrar) {
  const r = relojes.get(estId);
  let total = null;
  if (r && r.reto === retoId) {
    const seg = Math.min(TOPE_LATIDO, (Date.now() - r.ultimo) / 1000);
    r.ultimo = Date.now();
    if (seg >= 0.5) total = await db.sumarTiempo(estId, retoId, seg);
  }
  if (cerrar) relojes.delete(estId);
  return total;
}

function validarBloques(lista, permitidos, prof) {
  if (!Array.isArray(lista) || prof > 6) fallo('Programa de bloques no válido.');
  let n = 0;
  const limpio = lista.map(b => {
    if (!b || !permitidos.includes(b.type)) fallo('Bloque no permitido en este reto.');
    if (++n > 80) fallo('El programa es demasiado largo.');
    const c = { id: 0, type: b.type };
    if (b.type === 'repetir') { c.n = Math.trunc(Number(b.n)); if (!(c.n >= 1 && c.n <= 50)) fallo('«repetir» debe estar entre 1 y 50.'); }
    if (global.CFBlocks.DEFS[b.type].container) c.body = validarBloques(b.body || [], permitidos, prof + 1);
    if (global.CFBlocks.DEFS[b.type].hasElse) c.els = validarBloques(b.els || [], permitidos, prof + 1);
    return c;
  });
  return limpio;
}

function evaluarPrograma(nivel, b) {
  let code, size;
  if (nivel.modo === 'bloques') {
    const prog = validarBloques(b.bloques, nivel.bloques, 0);
    if (!prog.length) return { ok: false, size: 0, code: '' };
    code = global.CFBlocks.toPython(prog).code;
    size = global.CFBlocks.count(prog);
  } else {
    code = String(b.codigo || '').slice(0, 6000);
    size = global.CFInterpreter.countLines(code.replace(/^\s*#.*$/gm, ''));
  }
  let ok = false;
  try { ok = nivel.maps.every(m => global.CFInterpreter.run(code, m).success); }
  catch (e) { if (!(e instanceof global.CFInterpreter.CFError)) throw e; ok = false; }
  if (ok && nivel.requisito && !nivel.requisito.check(code)) ok = false;
  return { ok, size, code };
}

// ---------------- datos simulados para demostraciones ----------------
async function crearSimulados(colegioId) {
  const nombres = ['condor_3', 'pixel_77', 'nube_azul', 'rayo_9', 'tigre_11', 'luna_06', 'cometa_5', 'brisa_21', 'faro_8', 'ceiba_4', 'orion_2', 'mango_10'];
  const grupos = [[6, 'A'], [6, 'B'], [9, '01'], [10, '02']];
  const pin = hashSecreto(crypto.randomBytes(8).toString('hex'));
  let n = 0;
  for (let k = 0; k < nombres.length; k++) {
    const [grado, grupo] = grupos[k % grupos.length];
    let e;
    try {
      e = await db.crearEstudiante({ colegio_id: colegioId, seudonimo: nombres[k], grado, grupo, banda_edad: grado < 8 ? 'menor' : 'mayor',
        pin_sal: pin.sal, pin_hash: pin.hash, simulado: true, ruta: k % 3 === 0 ? 'directa' : 'exploradora', puntaje_ubicacion: k % 3 === 0 ? 3 : 1 });
    } catch (err) { continue; }
    n++;
    const hechos = new Set();
    const cuantos = k < 3 ? LEVELS.length : 2 + Math.floor(Math.random() * (LEVELS.length - 2));
    for (let i = 0; i < LEVELS.length + 1 && hechos.size < cuantos; i++) {
      const sig = R.siguiente(e.ruta, hechos) || LEVELS.find(l => !hechos.has(l.id));
      if (!sig) break;
      const t = (sig.nivel === 0 ? 40 : 110) + Math.floor(Math.random() * (sig.nivel === 0 ? 120 : 300));
      const pistas = Math.floor(Math.random() * 3);
      const ef = Math.random() > .4, ex = Math.random() > .7;
      await db.guardarProgreso(e.id, sig.id, filaProgreso({ intentos: 1 + Math.floor(Math.random() * 5), pistas, tiempo_seg: t, completado: true,
        tiempo_completado_seg: t, puntaje: R.puntaje(t, [true, ef, ex]), estrella_eficiencia: ef, estrella_experto: ex, sin_pistas: pistas === 0,
        completado_en: new Date(Date.now() - Math.floor(Math.random() * 864e5)).toISOString() }));
      hechos.add(sig.id);
    }
    const pend = R.siguiente(e.ruta, hechos);
    if (pend) await db.guardarProgreso(e.id, pend.id, filaProgreso({ intentos: 2 + Math.floor(Math.random() * 4), pistas: Math.floor(Math.random() * 3), tiempo_seg: 60 + Math.floor(Math.random() * 200) }));
  }
  return n;
}

// ---------------- estadísticas generales (administrador) ----------------
function resumenEstudiante(e) {
  let hechos = 0, puntos = 0, tiempo = 0, pistas = 0, intentos = 0, sinPistas = 0, nivelMax = -1;
  Object.entries(e.retos).forEach(([id, p]) => {
    pistas += Number(p.pistas) || 0; intentos += Number(p.intentos) || 0;
    if (p.completado) {
      hechos++; puntos += Number(p.puntaje) || 0; tiempo += Number(p.tiempo_completado_seg) || 0; if (p.sin_pistas) sinPistas++;
      const l = LEVELS.find(x => x.id === id); if (l && l.nivel > nivelMax) nivelMax = l.nivel;
    }
  });
  return { hechos, puntos, tiempo, pistas, intentos, sinPistas, nivelMax, termino: hechos >= LEVELS.length };
}
function agregar(grupo) {
  const n = grupo.length, r = grupo.map(x => x._r);
  const sum = (k) => r.reduce((a, x) => a + x[k], 0);
  const hechos = sum('hechos');
  return {
    estudiantes: n,
    activos: r.filter(x => x.intentos > 0).length,
    retos_superados: hechos,
    retos_promedio: n ? Math.round(hechos / n * 10) / 10 : 0,
    terminaron: r.filter(x => x.termino).length,
    pct_terminaron: n ? Math.round(r.filter(x => x.termino).length / n * 100) : 0,
    puntaje_promedio: n ? Math.round(sum('puntos') / n) : 0,
    tiempo_promedio_reto: hechos ? Math.round(sum('tiempo') / hechos) : null,
    pistas_promedio: n ? Math.round(sum('pistas') / n * 10) / 10 : 0,
    pct_sin_pistas: hechos ? Math.round(sum('sinPistas') / hechos * 100) : null
  };
}
async function estadisticas(url) {
  const colegioId = Number(url.searchParams.get('colegio')) || null;
  const f = filtroDe(url);
  const conSim = url.searchParams.get('simulados') === '1';
  const colegios = await db.listarColegios();
  const nombreCol = new Map(colegios.map(c => [c.id, c.nombre]));
  let est = (await db.estudiantesConProgreso(colegioId, f)).filter(e => conSim || !e.simulado);
  est.forEach(e => { e._r = resumenEstudiante(e); });
  const docentes = (await db.listarDocentes()).filter(d => d.rol === 'docente' && (!colegioId || d.colegio_id === colegioId));
  const total = Object.assign(agregar(est), {
    colegios_con_estudiantes: new Set(est.map(e => e.colegio_id)).size,
    docentes: docentes.length,
    rutas: { exploradora: est.filter(e => e.ruta === 'exploradora').length, directa: est.filter(e => e.ruta === 'directa').length, sin_prueba: est.filter(e => !e.ruta).length },
    edades: { menor: est.filter(e => e.banda_edad === 'menor').length, mayor: est.filter(e => e.banda_edad !== 'menor').length }
  });
  const agrupar = (clave) => { const m = new Map(); est.forEach(e => { const k = clave(e); if (!m.has(k)) m.set(k, []); m.get(k).push(e); }); return m; };
  const porColegio = [...agrupar(e => e.colegio_id)].map(([id, g]) => Object.assign({ colegio_id: id, colegio: nombreCol.get(id) || '?', docentes: docentes.filter(d => d.colegio_id === id).length }, agregar(g)))
    .sort((a, b) => b.estudiantes - a.estudiantes || a.colegio.localeCompare(b.colegio, 'es'));
  const porGrado = [...agrupar(e => e.grado)].map(([g, l]) => Object.assign({ grado: g }, agregar(l))).sort((a, b) => a.grado - b.grado);
  const porCurso = colegioId ? [...agrupar(e => R.etiquetaGrado(e.grado, e.grupo))].map(([c, l]) => Object.assign({ curso: c, grado: l[0].grado, grupo: l[0].grupo }, agregar(l))).sort((a, b) => a.grado - b.grado || a.grupo.localeCompare(b.grupo)) : [];
  const porReto = LEVELS.map(l => {
    const filas = est.map(e => e.retos[l.id]).filter(Boolean);
    const sup = filas.filter(p => p.completado);
    return {
      reto: l.id, titulo: l.titulo, nivel: l.nivel, concepto: l.concepto,
      intentaron: filas.length, superaron: sup.length,
      pct_superaron: est.length ? Math.round(sup.length / est.length * 100) : 0,
      tiempo_promedio: sup.length ? Math.round(sup.reduce((a, p) => a + (Number(p.tiempo_completado_seg) || 0), 0) / sup.length) : null,
      intentos_promedio: filas.length ? Math.round(filas.reduce((a, p) => a + (Number(p.intentos) || 0), 0) / filas.length * 10) / 10 : 0,
      pistas_promedio: filas.length ? Math.round(filas.reduce((a, p) => a + (Number(p.pistas) || 0), 0) / filas.length * 10) / 10 : 0
    };
  });
  const niveles = [...new Set(LEVELS.map(l => l.nivel))].map(n => ({ nivel: n, estudiantes: est.filter(e => e._r.nivelMax === n).length }));
  return { filtro: Object.assign({ colegio: colegioId, simulados: conSim }, f), total, por_colegio: porColegio, por_grado: porGrado, por_curso: porCurso, por_reto: porReto, nivel_alcanzado: niveles, generado: new Date().toISOString() };
}

// ---------------- clasificación ----------------
async function clasificacion(colegioId, f, estId) {
  const porReto = {};
  LEVELS.forEach(l => { porReto[l.id] = []; });
  const fila = (x) => ({ seudonimo: x.seudonimo, grado: R.etiquetaGrado(x.grado, x.grupo), yo: estId != null && x.estudiante_id === estId });
  (await db.rankingReto(colegioId, f, 5)).forEach(x => {
    if (porReto[x.reto_id]) porReto[x.reto_id].push(Object.assign(fila(x), { posicion: Number(x.posicion), tiempo: Number(x.tiempo), puntaje: Number(x.puntaje) }));
  });
  const general = (await db.rankingGeneral(colegioId, f, 5, LEVELS.length)).map((x, i) => Object.assign(fila(x), {
    posicion: i + 1, tiempo_promedio: Number(x.tiempo_promedio), tiempo_total: Number(x.tiempo_total), puntaje_total: Number(x.puntaje_total) }));
  return { por_reto: porReto, general, filtro: f };
}

// ---------------- utilidades HTTP ----------------
function send(res, code, obj, headers) {
  res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, headers || {}));
  res.end(JSON.stringify(obj));
}
function body(req, max) {
  return new Promise((resolve, reject) => {
    let b = '';
    req.on('data', c => { b += c; if (b.length > (max || 20000)) { reject(new Error('demasiado grande')); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch (e) { reject(e); } });
  });
}
class ErrorUsuario extends Error { constructor(m, code) { super(m); this.code = code || 400; } }
const fallo = (m, code) => { throw new ErrorUsuario(m, code); };
function ip(req) { return (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress; }

async function exigirDocente(req) {
  const d = await sesionDocente(req);
  if (!d) fallo('Inicia sesión como docente.', 401);
  return d;
}
async function exigirEstudiante(req) {
  const e = await sesionEstudiante(req);
  if (!e) fallo('Inicia sesión con tu seudónimo y PIN.', 401);
  return e;
}
// El docente solo ve su colegio; el administrador elige cualquiera
async function colegioDelPanel(d, url, b) {
  if (d.rol !== 'admin') return db.colegio(d.colegio_id);
  const pedido = Number((b && b.colegio) || url.searchParams.get('colegio'));
  if (pedido) return db.colegio(pedido);
  // por defecto, el colegio con más estudiantes (o el primero de la lista)
  const lista = await db.listarColegios();
  if (!lista.length) return null;
  const mejor = lista.reduce((a, c) => (Number(c.n_estudiantes) + Number(c.n_docentes) > Number(a.n_estudiantes) + Number(a.n_docentes) ? c : a), lista[0]);
  return db.colegio(mejor.id);
}
const docenteVista = (d) => ({ usuario: d.usuario, nombre: d.nombre, rol: d.rol, colegio_id: d.colegio_id });

async function api(req, res, url) {
  const p = url.pathname;
  const m = req.method;
  const IP = ip(req);
  if (p === '/api/estado') return send(res, 200, { servidor: true, version: VERSION, ia: !!KEY, modelo: KEY ? MODEL : null, bd: db.tipo, retos: LEVELS.length });
  if (m !== 'GET' && req.headers['x-cf'] !== '1') return send(res, 403, { error: 'Origen no permitido.' });

  // ----- públicos -----
  if (p === '/api/colegios' && m === 'GET') {
    return send(res, 200, { colegios: (await db.listarColegios()).map(c => ({ id: c.id, nombre: c.nombre, municipio: c.municipio })) });
  }
  if (p === '/api/sesion' && m === 'GET') {
    const d = await sesionDocente(req), e = await sesionEstudiante(req);
    return send(res, 200, { docente: d ? docenteVista(d) : null, estudiante: e ? { seudonimo: e.seudonimo } : null });
  }

  // El estudiante escribe el código de su salón y ve a qué colegio y curso pertenece antes de registrarse
  let mr = /^\/api\/salones\/([A-Za-z0-9-]{4,16})$/.exec(p);
  if (mr && m === 'GET') {
    if (limited('salon:' + IP, 60, 15 * 60e3)) fallo('Demasiadas consultas. Espera unos minutos.', 429);
    const s = await db.salonPorCodigo(normalizarCodigoSalon(mr[1]));
    if (!s) fallo('No existe un salón con ese código. Revisa que esté bien escrito.', 404);
    const col = await db.colegio(s.colegio_id);
    const libres = Math.max(0, s.cupo - Number(s.registrados));
    return send(res, 200, { curso: R.etiquetaGrado(s.grado, s.grupo), colegio: { id: col.id, nombre: col.nombre }, cupos_libres: libres, lleno: libres === 0 });
  }

  // ----- estudiantes -----
  if (p === '/api/estudiantes/registro' && m === 'POST') {
    if (limited('reg:' + IP, 80, 3600e3)) fallo('Demasiados registros desde esta red. Espera un momento.', 429);
    const b = await body(req, 2000);
    const codigo = normalizarCodigoSalon(b.codigo_salon);
    if (!codigo) fallo('Escribe el código de tu salón. Te lo entrega tu docente.');
    const seudonimo = validarSeudonimo(b.seudonimo);
    const pin = validarPin(b.pin);
    const salon = await db.salonPorCodigo(codigo);
    if (!salon) {
      if (limited('salonmal:' + IP, 20, 15 * 60e3)) fallo('Demasiados códigos equivocados. Espera 15 minutos.', 429);
      fallo('No existe un salón con ese código. Revisa que esté bien escrito o pídeselo de nuevo a tu docente.', 404);
    }
    const h = hashSecreto(pin);
    // el colegio, el grado y el grupo salen del salón; el cupo se revisa al crear la cuenta
    const e = await db.crearEstudianteEnSalon(salon.id, { seudonimo, banda_edad: b.edad === 'menor' ? 'menor' : 'mayor', pin_sal: h.sal, pin_hash: h.hash });
    return send(res, 200, await perfilEstudiante(e), { 'Set-Cookie': cookie(req, 'cf_est', firmar({ t: 'e', id: e.id, exp: Date.now() + HORAS_ESTUDIANTE * 3600e3 }), HORAS_ESTUDIANTE * 3600) });
  }
  if (p === '/api/estudiantes/login' && m === 'POST') {
    const b = await body(req, 2000);
    const llave = 'est:' + Number(b.colegio_id) + ':' + String(b.seudonimo || '').toLowerCase();
    if (limited(llave, 8, 15 * 60e3) || limited('estip:' + IP, 300, 15 * 60e3)) fallo('Demasiados intentos. Espera 15 minutos o pide a tu docente que cambie tu PIN.', 429);
    const e = await db.estudiantePorSeudonimo(b.colegio_id, String(b.seudonimo || '').trim().replace(/\s+/g, '_'));
    const ok = e ? verificarSecreto(String(b.pin || ''), e.pin_sal, e.pin_hash) : (hashSecreto(String(b.pin || '')), false);
    if (!ok || e.simulado) fallo('Seudónimo o PIN incorrectos.', 401);
    return send(res, 200, await perfilEstudiante(e), { 'Set-Cookie': cookie(req, 'cf_est', firmar({ t: 'e', id: e.id, exp: Date.now() + HORAS_ESTUDIANTE * 3600e3 }), HORAS_ESTUDIANTE * 3600) });
  }
  if (p === '/api/estudiantes/salir' && m === 'POST') {
    const e = await sesionEstudiante(req); if (e) relojes.delete(e.id);
    return send(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, 'cf_est', '', 0) });
  }
  if (p === '/api/yo' && m === 'GET') {
    const e = await exigirEstudiante(req);
    return send(res, 200, await perfilEstudiante(e));
  }
  if (p === '/api/ubicacion' && m === 'POST') {
    const e = await exigirEstudiante(req);
    const b = await body(req, 500);
    if (!e.ruta) {
      const puntaje = Math.max(0, Math.min(3, Math.trunc(Number(b.puntaje) || 0)));
      await db.actualizarEstudiante(e.id, { ruta: puntaje >= 2 ? 'directa' : 'exploradora', puntaje_ubicacion: puntaje });
    }
    return send(res, 200, await perfilEstudiante(await db.estudiante(e.id)));
  }
  mr = /^\/api\/retos\/(\d-\d{1,2})\/(reloj|intento|pista)$/.exec(p);
  if (mr && m === 'POST') {
    const e = await exigirEstudiante(req);
    const nivel = LEVELS.find(l => l.id === mr[1]); if (!nivel) fallo('Reto no encontrado.', 404);
    if (!e.ruta) fallo('Primero responde la prueba de ubicación.', 409);
    const prog = await db.progreso(e.id);
    const hechos = completadosDe(prog);
    if (!R.desbloqueados(e.ruta, hechos).has(nivel.id)) fallo('Este reto todavía está bloqueado: supera primero el anterior.', 403);
    const accion = mr[2];
    let fila = filaProgreso(prog[nivel.id]);

    if (accion === 'reloj') {
      if (limited('reloj:' + e.id, 40, 60e3)) fallo('Demasiadas peticiones.', 429);
      const b = await body(req, 300);
      if (fila.completado) { relojes.delete(e.id); return send(res, 200, { tiempo: fila.tiempo_completado_seg, completado: true }); }
      if (b.accion === 'iniciar') {
        const prev = relojes.get(e.id);
        if (prev && prev.reto !== nivel.id) await acumular(e.id, prev.reto, true);
        if (!prev || prev.reto !== nivel.id) relojes.set(e.id, { reto: nivel.id, ultimo: Date.now() });
        else await acumular(e.id, nivel.id, false);
      } else if (b.accion === 'latido') {
        if (!relojes.has(e.id) || relojes.get(e.id).reto !== nivel.id) relojes.set(e.id, { reto: nivel.id, ultimo: Date.now() });
        else await acumular(e.id, nivel.id, false);
      } else if (b.accion === 'pausa') {
        await acumular(e.id, nivel.id, true);
      } else fallo('Acción de reloj no válida.');
      fila = filaProgreso((await db.progreso(e.id))[nivel.id]);
      return send(res, 200, { tiempo: fila.tiempo_seg, completado: false, puntaje_posible: R.puntajePosible(fila.tiempo_seg) });
    }

    if (accion === 'pista') {
      if (limited('pista:' + e.id, 60, 60e3)) fallo('Demasiadas peticiones.', 429);
      fila.pistas += 1;
      await db.guardarProgreso(e.id, nivel.id, fila);
      return send(res, 200, { progreso: vistaProgreso(fila) });
    }

    // intento: el servidor vuelve a ejecutar el programa en todos los mapas del reto
    if (limited('intento:' + e.id, 60, 60e3)) fallo('Demasiados intentos seguidos. Espera un momento.', 429);
    const b = await body(req, 30000);
    // El reto debe haberse abierto (cronómetro iniciado) antes de enviar una solución
    const r0 = relojes.get(e.id);
    if (!fila.completado && !(r0 && r0.reto === nivel.id) && !(fila.tiempo_seg > 0)) fallo('El cronómetro de este reto no está corriendo. Vuelve a abrir el reto.', 409);
    const t = await acumular(e.id, nivel.id, false);
    fila = filaProgreso((await db.progreso(e.id))[nivel.id] || fila);
    if (t != null) fila.tiempo_seg = t;
    const ev = evaluarPrograma(nivel, b);
    fila.intentos += 1;
    let nuevo = false;
    if (ev.ok) {
      const st = [true, ev.size <= nivel.eficiencia.max, !!nivel.experto.check(ev.code)];
      if (!fila.completado) {
        nuevo = true;
        fila.completado = true;
        fila.tiempo_completado_seg = fila.tiempo_seg;
        fila.sin_pistas = fila.pistas === 0;
        fila.completado_en = new Date().toISOString();
        relojes.delete(e.id);
      }
      fila.estrella_eficiencia = fila.estrella_eficiencia || st[1];
      fila.estrella_experto = fila.estrella_experto || st[2];
      fila.puntaje = R.puntaje(fila.tiempo_completado_seg, [true, fila.estrella_eficiencia, fila.estrella_experto]);
    }
    await db.guardarProgreso(e.id, nivel.id, fila);
    if (ev.ok) hechos.add(nivel.id);
    const sig = R.siguiente(e.ruta, hechos);
    return send(res, 200, { ok: ev.ok, nuevo, progreso: vistaProgreso(fila), desbloqueados: [...R.desbloqueados(e.ruta, hechos)], siguiente: sig ? sig.id : null });
  }
  if (p === '/api/ranking' && m === 'GET') {
    const e = await sesionEstudiante(req);
    if (e) {
      const alcance = url.searchParams.get('alcance');
      const f = alcance === 'grupo' ? { grado: e.grado, grupo: e.grupo } : alcance === 'grado' ? { grado: e.grado } : {};
      return send(res, 200, Object.assign(await clasificacion(e.colegio_id, f, e.id), { alcance: alcance || 'colegio' }));
    }
    const d = await exigirDocente(req);
    const col = await colegioDelPanel(d, url); if (!col) fallo('No hay colegios creados.', 404);
    return send(res, 200, Object.assign(await clasificacion(col.id, filtroDe(url), null), { colegio: { id: col.id, nombre: col.nombre } }));
  }
  if (p === '/api/tutor' && m === 'POST') {
    if (!KEY) return send(res, 503, { error: 'Tutor de IA no configurado.' });
    if (limited('tutor:' + IP, 20, 10 * 60e3)) return send(res, 429, { error: 'Límite de consultas alcanzado.' });
    const e = await sesionEstudiante(req);
    if (e && e.banda_edad === 'menor') return send(res, 403, { error: 'El modo conversación está disponible desde los 13 años; usa las pistas.' });
    const b = await body(req, 10000);
    try { return send(res, 200, { respuesta: await tutor(b, e ? e.ruta : b.ruta) }); } catch (err) { console.error('tutor:', err.message); return send(res, 502, { error: 'El tutor no respondió.' }); }
  }

  // ----- docentes -----
  if (p === '/api/docentes/registro' && m === 'POST') {
    if (limited('regdoc:' + IP, 30, 3600e3)) fallo('Demasiados intentos de registro. Espera una hora.', 429);
    const b = await body(req, 2000);
    const col = await db.colegio(b.colegio_id); if (!col) fallo('Elige tu colegio de la lista.');
    const cod = Buffer.from(String(b.codigo || '').trim()), esp = Buffer.from(CODIGO_DOCENTE);
    if (cod.length !== esp.length || !crypto.timingSafeEqual(cod, esp)) fallo('El código de acceso docente no es correcto.', 403);
    const usuario = validarUsuario(b.usuario), nombre = validarNombre(b.nombre), clave = validarClave(b.clave);
    const salones = validarSalones(b.salones);
    // se revisa antes de crear la cuenta, para no dejarla a medias si un salón ya existe
    const existentes = new Set((await db.listarSalones(col.id)).map(x => x.grado + '-' + x.grupo));
    const repetido = salones.find(x => existentes.has(x.grado + '-' + x.grupo));
    if (repetido) fallo(`El salón ${repetido.grado}-${repetido.grupo} ya fue creado en este colegio por otro docente. Quítalo de la lista.`);
    if (await db.docente(usuario)) fallo('Ese usuario ya existe. Elige otro.');
    const h = hashSecreto(clave);
    const d = await db.crearDocente({ usuario, nombre, rol: 'docente', colegio_id: col.id, clave_sal: h.sal, clave_hash: h.hash });
    const creados = [];
    for (const x of salones) creados.push(vistaSalon(await nuevoSalon(col.id, d.id, x), d));
    return send(res, 200, Object.assign(docenteVista(d), { salones: creados }), { 'Set-Cookie': cookie(req, 'cf_doc', firmar({ t: 'd', id: d.id, exp: Date.now() + HORAS_DOCENTE * 3600e3 }), HORAS_DOCENTE * 3600) });
  }
  if (p === '/api/login' && m === 'POST') {
    if (limited('login:' + IP, 10, 15 * 60e3)) fallo('Demasiados intentos. Espera 15 minutos.', 429);
    const b = await body(req, 2000);
    const d = await db.docente(String(b.usuario || '').trim());
    const ok = d ? verificarSecreto(String(b.clave || ''), d.clave_sal, d.clave_hash) : (hashSecreto(String(b.clave || '')), false);
    if (!ok) fallo('Usuario o contraseña incorrectos.', 401);
    return send(res, 200, docenteVista(d), { 'Set-Cookie': cookie(req, 'cf_doc', firmar({ t: 'd', id: d.id, exp: Date.now() + HORAS_DOCENTE * 3600e3 }), HORAS_DOCENTE * 3600) });
  }
  if (p === '/api/logout' && m === 'POST') return send(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, 'cf_doc', '', 0) });

  if (p === '/api/panel' && m === 'GET') {
    const d = await exigirDocente(req);
    const col = await colegioDelPanel(d, url);
    const colegios = d.rol === 'admin' ? (await db.listarColegios()).map(c => ({ id: c.id, nombre: c.nombre, municipio: c.municipio, n_estudiantes: Number(c.n_estudiantes) })) : null;
    if (!col) return send(res, 200, { docente: docenteVista(d), colegio: null, colegios: colegios || [], grupos: [], salones: [], estudiantes: [] });
    const f = filtroDe(url);
    const est = await db.estudiantesConProgreso(col.id, f);
    return send(res, 200, {
      docente: docenteVista(d), colegio: { id: col.id, nombre: col.nombre, municipio: col.municipio }, colegios, filtro: f,
      salones: (await db.listarSalones(col.id)).map(s => vistaSalon(s, d)),
      grupos: (await db.gruposDe(col.id)).map(g => ({ grado: g.grado, grupo: g.grupo, etiqueta: R.etiquetaGrado(g.grado, g.grupo), n: Number(g.n) })),
      estudiantes: est.map(e => {
        const retos = {}; Object.entries(e.retos).forEach(([id, x]) => { retos[id] = vistaProgreso(x); });
        return { id: e.id, seudonimo: e.seudonimo, grado: R.etiquetaGrado(e.grado, e.grupo), edad: e.banda_edad, ruta: e.ruta, simulado: !!e.simulado, retos };
      })
    });
  }
  if (p === '/api/panel/demo' && m === 'POST') {
    const d = await exigirDocente(req);
    const col = await colegioDelPanel(d, url, await body(req, 500)); if (!col) fallo('Primero crea un colegio.');
    return send(res, 200, { creados: await crearSimulados(col.id) });
  }
  if (p === '/api/panel/borrar-simulados' && m === 'POST') {
    const d = await exigirDocente(req);
    const col = await colegioDelPanel(d, url, await body(req, 500)); if (!col) fallo('No hay colegio.');
    await db.eliminarEstudiantes(col.id, true);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/panel/borrar' && m === 'POST') {
    const d = await exigirDocente(req);
    if (d.rol !== 'admin') fallo('Solo una cuenta de administrador puede borrar todos los datos de un colegio.', 403);
    const col = await colegioDelPanel(d, url, await body(req, 500)); if (!col) fallo('No hay colegio.');
    await db.eliminarEstudiantes(col.id, false);
    return send(res, 200, { ok: true });
  }
  // ----- salones del docente: código de registro y cupo -----
  if (p === '/api/panel/salones' && m === 'POST') {
    const d = await exigirDocente(req);
    const b = await body(req, 1000);
    const col = await colegioDelPanel(d, url, b); if (!col) fallo('Primero crea un colegio.');
    const x = Object.assign(validarGrado(b.grado, b.grupo), { cupo: validarCupo(b.cupo) });
    return send(res, 200, { salon: vistaSalon(await nuevoSalon(col.id, d.id, x), d) });
  }
  mr = /^\/api\/panel\/salones\/(\d+)\/(editar|codigo|borrar)$/.exec(p);
  if (mr && m === 'POST') {
    const d = await exigirDocente(req);
    const s = await salonEditable(d, Number(mr[1]));
    if (mr[2] === 'borrar') { await db.eliminarSalon(s.id); return send(res, 200, { ok: true }); }
    if (mr[2] === 'codigo') {
      // código nuevo: el anterior deja de servir (útil si se compartió por fuera del salón)
      for (let i = 0; i < 5; i++) {
        const nuevo = codigoSalon(s.grado, s.grupo);
        if (await db.salonPorCodigo(nuevo)) continue;
        await db.actualizarSalon(s.id, { codigo: nuevo });
        return send(res, 200, { codigo: mostrarCodigo(nuevo) });
      }
      fallo('Intenta de nuevo.');
    }
    const b = await body(req, 500);
    const cupo = validarCupo(b.cupo);
    const n = Number(s.registrados);
    if (cupo < n) fallo(`Ya hay ${n} estudiantes registrados en ${s.grado}-${s.grupo}; el cupo no puede ser menor. Si sobra alguno, elimínalo en la tabla de estudiantes.`);
    await db.actualizarSalon(s.id, { cupo });
    return send(res, 200, { ok: true });
  }
  mr = /^\/api\/panel\/estudiantes\/(\d+)\/(pin|borrar)$/.exec(p);
  if (mr && m === 'POST') {
    const d = await exigirDocente(req);
    const e = await db.estudiante(Number(mr[1]));
    if (!e || (d.rol !== 'admin' && e.colegio_id !== d.colegio_id)) fallo('Estudiante no encontrado en tu colegio.', 404);
    if (mr[2] === 'borrar') { await db.eliminarEstudiante(e.id); return send(res, 200, { ok: true }); }
    const b = await body(req, 500);
    const h = hashSecreto(validarPin(b.pin));
    await db.actualizarEstudiante(e.id, { pin_sal: h.sal, pin_hash: h.hash });
    return send(res, 200, { ok: true });
  }

  // ----- administración (solo admin) -----
  if (p.startsWith('/api/admin/')) {
    const d = await exigirDocente(req);
    if (d.rol !== 'admin') fallo('Solo el administrador puede gestionar colegios y cuentas.', 403);
    if (p === '/api/admin/colegios' && m === 'GET') return send(res, 200, { colegios: (await db.listarColegios()).map(c => ({ id: c.id, nombre: c.nombre, municipio: c.municipio, origen: c.origen, n_estudiantes: Number(c.n_estudiantes), n_docentes: Number(c.n_docentes) })) });
    if (p === '/api/admin/colegios' && m === 'POST') {
      const b = await body(req, 1000);
      const nombre = validarNombre(b.nombre);
      const municipio = String(b.municipio || 'Cúcuta').trim().slice(0, 80) || 'Cúcuta';
      return send(res, 200, { colegio: await db.crearColegio(nombre, municipio, codigoColegio()) });
    }
    mr = /^\/api\/admin\/colegios\/(\d+)\/(borrar)$/.exec(p);
    if (mr && m === 'POST') {
      const col = await db.colegio(Number(mr[1])); if (!col) fallo('Colegio no encontrado.', 404);
      await db.eliminarColegio(col.id);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/admin/docentes' && m === 'GET') {
      const est = await db.estudiantesConProgreso(null, {});
      return send(res, 200, { docentes: (await db.listarDocentes()).map(x => Object.assign(x, { estudiantes_colegio: x.colegio_id ? est.filter(e => e.colegio_id === x.colegio_id && !e.simulado).length : null })) });
    }
    if (p === '/api/admin/estadisticas' && m === 'GET') return send(res, 200, await estadisticas(url));
    if (p === '/api/admin/estudiantes' && m === 'GET') {
      const colegioId = Number(url.searchParams.get('colegio')) || null;
      const qn = String(url.searchParams.get('q') || '').trim().toLowerCase();
      const colegios = new Map((await db.listarColegios()).map(c => [c.id, c.nombre]));
      let est = await db.estudiantesConProgreso(colegioId, filtroDe(url));
      if (url.searchParams.get('simulados') !== '1') est = est.filter(e => !e.simulado);
      if (qn) est = est.filter(e => e.seudonimo.toLowerCase().includes(qn));
      const total = est.length;
      return send(res, 200, { total, estudiantes: est.slice(0, 2000).map(e => {
        const r = resumenEstudiante(e);
        return { id: e.id, seudonimo: e.seudonimo, colegio_id: e.colegio_id, colegio: colegios.get(e.colegio_id) || '?', grado: e.grado, grupo: e.grupo,
          curso: R.etiquetaGrado(e.grado, e.grupo), edad: e.banda_edad, ruta: e.ruta, simulado: !!e.simulado, creado: e.creado,
          retos: r.hechos, puntaje: r.puntos, tiempo: r.tiempo, pistas: r.pistas, intentos: r.intentos };
      }) });
    }
    mr = /^\/api\/admin\/estudiantes\/(\d+)\/(editar|reiniciar)$/.exec(p);
    if (mr && m === 'POST') {
      const e = await db.estudiante(Number(mr[1])); if (!e) fallo('Estudiante no encontrado.', 404);
      if (mr[2] === 'reiniciar') { await db.borrarProgreso(e.id); await db.actualizarEstudiante(e.id, { ruta: null, puntaje_ubicacion: null }); relojes.delete(e.id); return send(res, 200, { ok: true }); }
      const b = await body(req, 1000);
      const campos = {};
      if (b.seudonimo !== undefined) campos.seudonimo = validarSeudonimo(b.seudonimo);
      if (b.colegio_id !== undefined) { const c = await db.colegio(b.colegio_id); if (!c) fallo('Colegio no encontrado.'); campos.colegio_id = c.id; }
      if (b.grado !== undefined || b.grupo !== undefined) Object.assign(campos, validarGrado(b.grado !== undefined ? b.grado : e.grado, b.grupo !== undefined ? b.grupo : e.grupo));
      if (b.edad !== undefined) campos.banda_edad = b.edad === 'menor' ? 'menor' : 'mayor';
      if (b.ruta !== undefined) { if (!['exploradora', 'directa', null, ''].includes(b.ruta)) fallo('Ruta no válida.'); campos.ruta = b.ruta || null; }
      await db.actualizarEstudiante(e.id, campos);
      return send(res, 200, { ok: true });
    }
    mr = /^\/api\/admin\/docentes\/([a-z0-9._-]{3,32})\/(editar|clave)$/.exec(p);
    if (mr && m === 'POST') {
      const doc = await db.docente(mr[1]); if (!doc) fallo('Cuenta no encontrada.', 404);
      const b = await body(req, 1000);
      if (mr[2] === 'clave') { const h = hashSecreto(validarClave(b.clave)); await db.actualizarDocente(doc.id, { clave_sal: h.sal, clave_hash: h.hash }); return send(res, 200, { ok: true }); }
      const campos = {};
      if (b.nombre !== undefined) campos.nombre = validarNombre(b.nombre);
      if (b.colegio_id !== undefined) {
        if (doc.rol === 'admin') fallo('La cuenta de administrador no pertenece a un colegio.');
        const c = await db.colegio(b.colegio_id); if (!c) fallo('Colegio no encontrado.'); campos.colegio_id = c.id;
      }
      await db.actualizarDocente(doc.id, campos);
      return send(res, 200, { ok: true });
    }
    mr = /^\/api\/admin\/docentes\/([a-z0-9._-]{3,32})\/borrar$/.exec(p);
    if (mr && m === 'POST') {
      if (mr[1] === d.usuario) fallo('No puedes eliminar tu propia cuenta.');
      await db.eliminarDocente(mr[1]);
      return send(res, 200, { ok: true });
    }
  }
  return send(res, 404, { error: 'No encontrado.' });
}

function serveStatic(req, res, url) {
  let p;
  try { p = path.normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, ''); } catch (e) { res.writeHead(400); return res.end(); }
  if (!p) p = 'index.html';
  const file = path.join(ROOT, p);
  const rel = path.relative(ROOT, file);
  const blocked = !file.startsWith(ROOT + path.sep) || /(^|[\\/])(server\.js|datos|tests|servidor|db|docs|node_modules|\.git|\.env[^\\/]*|package(-lock)?\.json|render\.yaml)([\\/]|$)/.test(rel);
  if (blocked) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('No encontrado'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' });
    res.end(data);
  });
}

// La primera cuenta de administrador se crea desde variables de entorno
// (CF_ADMIN_USUARIO y CF_ADMIN_CLAVE; CF_ADMIN_NOMBRE es opcional), porque en la nube no hay consola.
// Cuenta de administrador inicial del proyecto: usuario «admin». Solo se guarda el hash de la
// contraseña (scrypt con sal), nunca el texto. Se crea si todavía no existe ningún administrador
// y no se definieron CF_ADMIN_USUARIO y CF_ADMIN_CLAVE. La contraseña se cambia desde
// Administración → Docentes → Contraseña.
const ADMIN_INICIAL = { usuario: 'admin', nombre: 'Danny Lizka Vargas Rico', sal: '7aca50eeaca3dddc1fcbf7ac8dfdfe51',
  hash: 'fb11f5f064b796ef19dd416c5e7e817a787337819de131b59ffed64d28e4722ccf785f557ef9b62f032d67fa9771cb75c49d2c585d78d88ab1da7e2255cbde47' };
// Deja la cuenta «admin» con la contraseña inicial (la crea si no existe). Se usa con
// CF_RESTABLECER_ADMIN=si en Render o con  node server.js restablecer-admin  en el computador.
async function restablecerAdmin() {
  const d = await db.docente(ADMIN_INICIAL.usuario);
  if (!d) await db.crearDocente({ usuario: ADMIN_INICIAL.usuario, nombre: ADMIN_INICIAL.nombre, rol: 'admin', colegio_id: null, clave_sal: ADMIN_INICIAL.sal, clave_hash: ADMIN_INICIAL.hash });
  else {
    if (d.rol !== 'admin') throw new Error('Existe una cuenta «admin» que no es de administrador; elimínala primero.');
    await db.actualizarDocente(d.id, { clave_sal: ADMIN_INICIAL.sal, clave_hash: ADMIN_INICIAL.hash });
  }
  console.log('Cuenta «admin» restablecida con la contraseña inicial.');
}
async function bootstrapFromEnv() {
  if (process.env.CF_RESTABLECER_ADMIN === 'si') { try { await restablecerAdmin(); } catch (e) { console.error(e.message); } }
  const u = process.env.CF_ADMIN_USUARIO, c = process.env.CF_ADMIN_CLAVE;
  if (!u || !c) {
    if (process.env.CF_SIN_ADMIN_INICIAL === 'si') return;
    try {
      const hay = (await db.listarDocentes()).some(d => d.rol === 'admin');
      if (hay || await db.docente(ADMIN_INICIAL.usuario)) return;
      await db.crearDocente({ usuario: ADMIN_INICIAL.usuario, nombre: ADMIN_INICIAL.nombre, rol: 'admin', colegio_id: null, clave_sal: ADMIN_INICIAL.sal, clave_hash: ADMIN_INICIAL.hash });
      console.log('Cuenta de administrador inicial «admin» creada.');
    } catch (e) { console.error('No se pudo crear la cuenta inicial:', e.message); }
    return;
  }
  try {
    if (await db.docente(u)) return;
    const h = hashSecreto(validarClave(c));
    await db.crearDocente({ usuario: validarUsuario(u), nombre: process.env.CF_ADMIN_NOMBRE || u, rol: 'admin', colegio_id: null, clave_sal: h.sal, clave_hash: h.hash });
    console.log(`Cuenta de administrador «${u}» creada desde las variables de entorno.`);
  } catch (e) { console.error('No se pudo crear la cuenta inicial:', e.message); }
}

async function start(port) {
  await abrirBD();
  SECRETO = SECRETO || secreto();
  await bootstrapFromEnv();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      try { await api(req, res, url); } catch (e) {
        if (e instanceof ErrorUsuario) send(res, e.code, { error: e.message });
        else if (e.usuario) send(res, e.estado || 400, { error: e.message });
        else { console.error('API', url.pathname, e.message); send(res, e instanceof SyntaxError ? 400 : 500, { error: e instanceof SyntaxError ? 'Petición no válida.' : 'Error interno del servidor. Intenta de nuevo.' }); }
      }
      return;
    }
    serveStatic(req, res, url);
  });
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
      console.error(`\nEl puerto ${port} ya está ocupado: probablemente hay otra copia del servidor abierta (por ejemplo, la versión anterior) u otro programa como Live Server.`);
      console.error('Cierra esa otra ventana o programa y vuelve a iniciar. También puedes usar otro puerto:  set PORT=8081  y luego  node server.js');
      process.exit(1);
    }
    throw e;
  });
  return new Promise(r => server.listen(port, () => r(server)));
}

// ---------------- línea de comandos ----------------
function askHidden(q) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = function (s) { if (s.includes(q)) rl.output.write(s); else rl.output.write('*'); };
    rl.question(q, (a) => { rl.close(); process.stdout.write('\n'); resolve(a); });
  });
}

async function main() {
  const [cmd, a1, a2, a3, a4] = process.argv.slice(2);
  const cli = ['crear-colegio', 'listar-colegios', 'crear-docente', 'listar-docentes', 'eliminar-docente', 'restablecer-admin'];
  if (cli.includes(cmd)) {
    try {
      await abrirBD();
      if (cmd === 'crear-colegio') {
        if (!a1) throw new Error('Uso: node server.js crear-colegio "<Nombre del colegio>" [Municipio]');
        const c = await db.crearColegio(validarNombre(a1), a2 || 'Cúcuta', codigoColegio());
        console.log(`Colegio creado: id ${c.id} · ${c.nombre} (${c.municipio})`);
      } else if (cmd === 'listar-colegios') {
        const l = await db.listarColegios();
        if (!l.length) console.log('No hay colegios. Crea uno con: node server.js crear-colegio "<Nombre>"');
        l.forEach(c => console.log(`${c.id}\t${c.nombre} (${c.municipio})\t${c.n_estudiantes} estudiantes · ${c.n_docentes} docentes`));
      } else if (cmd === 'crear-docente') {
        if (!a1) throw new Error('Uso: node server.js crear-docente <usuario> "<Nombre>" [docente|admin] [id_colegio]');
        const rol = a3 || 'docente';
        if (!['docente', 'admin'].includes(rol)) throw new Error('Rol no válido: use docente o admin.');
        if (rol === 'docente' && !(await db.colegio(a4))) throw new Error('Para un docente indica el id del colegio (míralo con: node server.js listar-colegios).');
        const pw = process.env.CF_CLAVE || await askHidden('Contraseña (mínimo 10 caracteres): ');
        const pw2 = process.env.CF_CLAVE || await askHidden('Repite la contraseña: ');
        if (pw !== pw2) throw new Error('Las contraseñas no coinciden.');
        const h = hashSecreto(validarClave(pw));
        await db.crearDocente({ usuario: validarUsuario(a1), nombre: a2 ? validarNombre(a2) : a1, rol, colegio_id: rol === 'admin' ? null : Number(a4), clave_sal: h.sal, clave_hash: h.hash });
        console.log(`Cuenta «${a1}» creada con rol ${rol}.`);
      } else if (cmd === 'listar-docentes') {
        const l = await db.listarDocentes();
        if (!l.length) console.log('No hay cuentas.');
        l.forEach(d => console.log(`${d.usuario}\t${d.rol}\t${d.nombre}\t${d.colegio || '(todos los colegios)'}`));
      } else if (cmd === 'restablecer-admin') {
        await restablecerAdmin();
      } else if (cmd === 'eliminar-docente') {
        await db.eliminarDocente(a1); console.log(`Cuenta «${a1}» eliminada.`);
      }
    } catch (e) { console.log(e.message); process.exitCode = 1; }
    if (db) await db.cerrar();
    return;
  }
  try { await start(PORT); } catch (e) {
    console.error('\nNo se pudo abrir la base de datos:', e.message);
    if (process.env.DATABASE_URL) console.error('Revisa la variable DATABASE_URL (cadena de conexión de Neon u otro PostgreSQL).');
    process.exit(1);
  }
  const n = await db.contarDocentes();
  console.log(`Código Frontera ${VERSION} en http://localhost:${PORT}`);
  console.log(`Base de datos: ${db.tipo}`);
  console.log(n ? `${n} cuenta(s) docente(s) o de administrador.` : 'Aún no hay cuentas: crea el administrador con  node server.js crear-docente admin "Administrador" admin');
  console.log(KEY ? `Tutor de IA activo (modelo ${MODEL}).` : 'Tutor de IA inactivo: solo pistas sin conexión.');
}

if (require.main === module) main();
module.exports = { start, abrirBD, hashSecreto, verificarSecreto, codigoColegio, bd: () => db, LEVELS };
