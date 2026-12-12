/*
 * Almacenamiento local en un archivo JSON (datos/bd.json).
 * Se usa cuando NO hay DATABASE_URL: permite usar el juego en un computador del colegio
 * sin instalar nada más que Node.js. Tiene la misma interfaz que almacen_pg.js.
 */
'use strict';
const fs = require('fs');
const path = require('path');

function crear(dir) {
  const FILE = path.join(dir, 'bd.json');
  let D;
  const vacio = () => ({ seq: { colegios: 0, docentes: 0, estudiantes: 0, salones: 0 }, colegios: [], docentes: [], estudiantes: [], salones: [], progreso: {}, retos: [] });
  function cargar() { try { D = Object.assign(vacio(), JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch (e) { D = vacio(); } D.seq.salones = D.seq.salones || 0; }
  function guardar() {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(D), { mode: 0o600 });
    fs.renameSync(tmp, FILE);
  }
  const ahora = () => new Date().toISOString();
  const copia = (o) => o ? JSON.parse(JSON.stringify(o)) : null;
  const clave = (e, r) => e + ':' + r;
  const cumple = (e, f) => (!f || !f.grado || e.grado === Number(f.grado)) && (!f || !f.grupo || e.grupo === String(f.grupo));

  // estudiantes reales (no simulados) de un salón
  const enSalon = (s) => D.estudiantes.filter(e => e.colegio_id === s.colegio_id && e.grado === s.grado && e.grupo === s.grupo && !e.simulado).length;
  const salonLleno = (s) => Object.assign(new Error(`El salón ${s.grado}-${s.grupo} ya tiene sus ${s.cupo} estudiantes registrados. Si eres parte de ese salón, pídele a tu docente que revise el cupo.`), { usuario: true, estado: 409 });

  function progresoDe(id) {
    const out = {};
    for (const [k, v] of Object.entries(D.progreso)) { const [e, r] = k.split(':'); if (Number(e) === id) out[r] = Object.assign({ reto_id: r, estudiante_id: id }, v); }
    return out;
  }
  function borrarProgresoDe(ids) {
    const set = new Set(ids);
    for (const k of Object.keys(D.progreso)) if (set.has(Number(k.split(':')[0]))) delete D.progreso[k];
  }

  return {
    tipo: 'archivo local (datos/bd.json)',
    async init() { cargar(); },
    async cerrar() {},
    async sincronizarRetos(levels) { D.retos = levels.map((l, i) => ({ id: l.id, orden: i + 1, nivel: l.nivel, titulo: l.titulo, concepto: l.concepto, modo: l.modo })); guardar(); },

    async sembrarColegios(lista, municipio, generarCodigo) {
      if (D.colegios.some(c => c.origen === 'catalogo')) return 0;
      const existe = new Set(D.colegios.map(c => (c.nombre + '|' + c.municipio).toLowerCase()));
      const usados = new Set(D.colegios.map(c => c.codigo_docente));
      let n = 0;
      lista.forEach(x => {
        if (existe.has((x.nombre + '|' + municipio).toLowerCase())) return;
        let cod; do { cod = generarCodigo(); } while (usados.has(cod));
        usados.add(cod);
        D.colegios.push({ id: ++D.seq.colegios, nombre: x.nombre, municipio, codigo_docente: cod, origen: 'catalogo', creado: ahora() }); n++;
      });
      guardar(); return n;
    },

    // ---------- colegios ----------
    async listarColegios() {
      return D.colegios.map(c => Object.assign(copia(c), {
        n_estudiantes: D.estudiantes.filter(e => e.colegio_id === c.id && !e.simulado).length,
        n_docentes: D.docentes.filter(d => d.colegio_id === c.id).length
      })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    },
    async colegio(id) { return copia(D.colegios.find(c => c.id === Number(id))); },
    async colegioPorCodigo(codigo) { return copia(D.colegios.find(c => c.codigo_docente === String(codigo || '').toUpperCase())); },
    async crearColegio(nombre, municipio, codigo) {
      if (D.colegios.some(c => c.nombre.toLowerCase() === nombre.toLowerCase() && c.municipio.toLowerCase() === municipio.toLowerCase())) throw Object.assign(new Error('Ya existe un colegio con ese nombre en ese municipio.'), { usuario: true });
      const c = { id: ++D.seq.colegios, nombre, municipio, codigo_docente: codigo, origen: 'manual', creado: ahora() };
      D.colegios.push(c); guardar(); return copia(c);
    },
    async cambiarCodigo(id, codigo) { const c = D.colegios.find(x => x.id === id); if (c) { c.codigo_docente = codigo; guardar(); } return copia(c); },
    async eliminarColegio(id) {
      const ids = D.estudiantes.filter(e => e.colegio_id === id).map(e => e.id);
      borrarProgresoDe(ids);
      D.estudiantes = D.estudiantes.filter(e => e.colegio_id !== id);
      D.docentes = D.docentes.filter(d => d.colegio_id !== id);
      D.salones = D.salones.filter(s => s.colegio_id !== id);
      D.colegios = D.colegios.filter(c => c.id !== id);
      guardar();
    },

    // ---------- docentes ----------
    async docente(usuario) { return copia(D.docentes.find(d => d.usuario === String(usuario || '').toLowerCase())); },
    async docentePorId(id) { return copia(D.docentes.find(d => d.id === Number(id))); },
    async crearDocente(d) {
      if (D.docentes.some(x => x.usuario === d.usuario)) throw Object.assign(new Error('Ese usuario ya existe. Elige otro.'), { usuario: true });
      const n = Object.assign({ id: ++D.seq.docentes, creado: ahora() }, d, { colegio_id: d.colegio_id || null });
      D.docentes.push(n); guardar(); return copia(n);
    },
    async listarDocentes() {
      return D.docentes.map(d => ({ id: d.id, usuario: d.usuario, nombre: d.nombre, rol: d.rol, colegio_id: d.colegio_id, creado: d.creado,
        colegio: (D.colegios.find(c => c.id === d.colegio_id) || {}).nombre || null }));
    },
    async eliminarDocente(usuario) {
      const d = D.docentes.find(x => x.usuario === String(usuario).toLowerCase());
      if (d) D.salones.forEach(s => { if (s.docente_id === d.id) s.docente_id = null; });
      D.docentes = D.docentes.filter(x => x !== d); guardar();
    },

    // ---------- salones (código de registro y cupo) ----------
    async listarSalones(colegioId) {
      return D.salones.filter(s => colegioId == null || s.colegio_id === Number(colegioId)).map(s => Object.assign(copia(s), {
        registrados: enSalon(s), docente: (D.docentes.find(d => d.id === s.docente_id) || {}).nombre || null
      })).sort((a, b) => a.grado - b.grado || a.grupo.localeCompare(b.grupo));
    },
    async salon(id) { const s = D.salones.find(x => x.id === Number(id)); return s ? Object.assign(copia(s), { registrados: enSalon(s) }) : null; },
    async salonPorCodigo(codigo) { const s = D.salones.find(x => x.codigo === codigo); return s ? Object.assign(copia(s), { registrados: enSalon(s) }) : null; },
    async crearSalon(s) {
      if (D.salones.some(x => x.colegio_id === s.colegio_id && x.grado === s.grado && x.grupo === s.grupo)) throw Object.assign(new Error(`El salón ${s.grado}-${s.grupo} ya existe en este colegio.`), { usuario: true });
      if (D.salones.some(x => x.codigo === s.codigo)) throw Object.assign(new Error('Intenta de nuevo.'), { usuario: true });
      const n = Object.assign({ id: ++D.seq.salones, creado: ahora() }, s);
      D.salones.push(n); guardar(); return copia(n);
    },
    async actualizarSalon(id, campos) {
      const s = D.salones.find(x => x.id === id); if (!s) return null;
      ['cupo', 'codigo'].forEach(k => { if (k in campos) s[k] = campos[k]; });
      guardar(); return copia(s);
    },
    async eliminarSalon(id) { D.salones = D.salones.filter(s => s.id !== id); guardar(); },
    // Revisa el cupo y crea la cuenta en un solo paso (Node atiende una petición a la vez sobre este archivo)
    async crearEstudianteEnSalon(salonId, e) {
      const s = D.salones.find(x => x.id === salonId);
      if (!s) throw Object.assign(new Error('Ese código de salón ya no existe. Pídele el código nuevo a tu docente.'), { usuario: true });
      if (enSalon(s) >= s.cupo) throw salonLleno(s);
      return this.crearEstudiante(Object.assign({}, e, { colegio_id: s.colegio_id, grado: s.grado, grupo: s.grupo }));
    },
    async contarDocentes() { return D.docentes.length; },

    // ---------- estudiantes ----------
    async estudiante(id) { return copia(D.estudiantes.find(e => e.id === Number(id))); },
    async estudiantePorSeudonimo(colegioId, s) { return copia(D.estudiantes.find(e => e.colegio_id === Number(colegioId) && e.seudonimo.toLowerCase() === String(s).toLowerCase())); },
    async crearEstudiante(e) {
      if (D.estudiantes.some(x => x.colegio_id === e.colegio_id && x.seudonimo.toLowerCase() === e.seudonimo.toLowerCase())) throw Object.assign(new Error('Ese seudónimo ya está en uso en tu colegio. Elige otro.'), { usuario: true });
      const n = Object.assign({ id: ++D.seq.estudiantes, ruta: null, puntaje_ubicacion: null, simulado: false, creado: ahora() }, e);
      D.estudiantes.push(n); guardar(); return copia(n);
    },
    async actualizarEstudiante(id, campos) {
      const e = D.estudiantes.find(x => x.id === id); if (!e) return;
      const col = 'colegio_id' in campos ? campos.colegio_id : e.colegio_id, s = 'seudonimo' in campos ? campos.seudonimo : e.seudonimo;
      if (D.estudiantes.some(x => x.id !== id && x.colegio_id === col && x.seudonimo.toLowerCase() === s.toLowerCase())) throw Object.assign(new Error('Ese seudónimo ya está en uso en ese colegio.'), { usuario: true });
      ['ruta', 'puntaje_ubicacion', 'pin_sal', 'pin_hash', 'seudonimo', 'colegio_id', 'grado', 'grupo', 'banda_edad'].forEach(k => { if (k in campos) e[k] = campos[k]; });
      guardar();
    },
    async borrarProgreso(id) { borrarProgresoDe([id]); guardar(); },
    async actualizarDocente(id, campos) {
      const d = D.docentes.find(x => x.id === id); if (!d) return;
      ['nombre', 'colegio_id', 'clave_sal', 'clave_hash'].forEach(k => { if (k in campos) d[k] = campos[k]; });
      guardar();
    },
    async eliminarEstudiante(id) { borrarProgresoDe([id]); D.estudiantes = D.estudiantes.filter(e => e.id !== id); guardar(); },
    async eliminarEstudiantes(colegioId, soloSimulados) {
      const borrar = D.estudiantes.filter(e => e.colegio_id === colegioId && (!soloSimulados || e.simulado)).map(e => e.id);
      borrarProgresoDe(borrar);
      const set = new Set(borrar);
      D.estudiantes = D.estudiantes.filter(e => !set.has(e.id)); guardar();
    },

    // ---------- progreso ----------
    async progreso(id) { return progresoDe(Number(id)); },
    async guardarProgreso(estId, retoId, r) {
      const v = Object.assign({}, r); delete v.reto_id; delete v.estudiante_id;
      D.progreso[clave(estId, retoId)] = Object.assign(v, { actualizado: ahora() }); guardar();
    },
    async sumarTiempo(estId, retoId, seg) {
      const k = clave(estId, retoId);
      const p = D.progreso[k] || (D.progreso[k] = { intentos: 0, pistas: 0, tiempo_seg: 0, completado: false, estrella_eficiencia: false, estrella_experto: false, sin_pistas: null });
      p.tiempo_seg += Math.max(0, Math.round(seg)); p.actualizado = ahora(); guardar();
      return p.tiempo_seg;
    },

    // ---------- consultas del panel y clasificación ----------
    async estudiantesConProgreso(colegioId, f) {
      return D.estudiantes.filter(e => (colegioId == null || e.colegio_id === Number(colegioId)) && cumple(e, f))
        .sort((a, b) => a.grado - b.grado || a.grupo.localeCompare(b.grupo) || a.seudonimo.localeCompare(b.seudonimo))
        .map(e => ({ id: e.id, colegio_id: e.colegio_id, seudonimo: e.seudonimo, grado: e.grado, grupo: e.grupo, banda_edad: e.banda_edad, ruta: e.ruta, simulado: e.simulado, creado: e.creado, retos: progresoDe(e.id) }));
    },
    async gruposDe(colegioId) {
      const m = new Map();
      D.estudiantes.filter(e => e.colegio_id === colegioId).forEach(e => { const k = e.grado + '-' + e.grupo; m.set(k, { grado: e.grado, grupo: e.grupo, n: ((m.get(k) || {}).n || 0) + 1 }); });
      return [...m.values()].sort((a, b) => a.grado - b.grado || a.grupo.localeCompare(b.grupo));
    },
    async rankingReto(colegioId, f, limite) {
      const lista = await this.estudiantesConProgreso(colegioId, f);
      const out = [];
      D.retos.forEach(r => {
        lista.filter(e => e.retos[r.id] && e.retos[r.id].completado)
          .map(e => ({ reto_id: r.id, estudiante_id: e.id, seudonimo: e.seudonimo, grado: e.grado, grupo: e.grupo, tiempo: e.retos[r.id].tiempo_completado_seg, puntaje: e.retos[r.id].puntaje, en: e.retos[r.id].completado_en }))
          .sort((a, b) => a.tiempo - b.tiempo || String(a.en).localeCompare(String(b.en)))
          .slice(0, limite)
          .forEach((x, i) => { delete x.en; out.push(Object.assign(x, { posicion: i + 1 })); });
      });
      return out;
    },
    async rankingGeneral(colegioId, f, limite, totalRetos) {
      const lista = await this.estudiantesConProgreso(colegioId, f);
      return lista.map(e => {
        const hechos = Object.values(e.retos).filter(p => p.completado);
        if (hechos.length < totalRetos) return null;
        const total = hechos.reduce((a, p) => a + p.tiempo_completado_seg, 0);
        return { estudiante_id: e.id, seudonimo: e.seudonimo, grado: e.grado, grupo: e.grupo, tiempo_total: total,
          tiempo_promedio: Math.round(total / hechos.length), puntaje_total: hechos.reduce((a, p) => a + p.puntaje, 0),
          terminado: hechos.map(p => p.completado_en).sort().pop() };
      }).filter(Boolean).sort((a, b) => a.tiempo_promedio - b.tiempo_promedio || String(a.terminado).localeCompare(String(b.terminado))).slice(0, limite);
    }
  };
}

module.exports = { crear };
