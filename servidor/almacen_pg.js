/*
 * Almacenamiento en PostgreSQL (se usa cuando existe la variable DATABASE_URL).
 * Funciona con Neon, Supabase, Render Postgres o un PostgreSQL local.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const CAMPOS_PROGRESO = ['intentos', 'pistas', 'tiempo_seg', 'completado', 'tiempo_completado_seg', 'puntaje',
  'estrella_eficiencia', 'estrella_experto', 'sin_pistas', 'completado_en'];

// Neon entrega la URL con sslmode y channel_binding; se convierten a opciones del controlador pg
function opcionesConexion(url) {
  const u = new URL(url);
  const modo = u.searchParams.get('sslmode');
  ['sslmode', 'channel_binding', 'uselibpqcompat'].forEach(k => u.searchParams.delete(k));
  // Bases en internet (Neon, Supabase, URL externa de Render) exigen SSL; las internas o locales no
  const remota = u.hostname.includes('.') && !/^(localhost|127\.|\d+\.\d+\.\d+\.\d+$)/.test(u.hostname);
  const usarSSL = process.env.PGSSL === 'si' || (process.env.PGSSL !== 'no' && modo !== 'disable' && (!!modo || remota));
  const ssl = usarSSL ? { rejectUnauthorized: process.env.PGSSL_VERIFICAR !== 'no' } : false;
  return { connectionString: u.toString(), ssl, max: Number(process.env.PG_CONEXIONES || 5), idleTimeoutMillis: 30000, connectionTimeoutMillis: 15000 };
}

function crear(url) {
  let pg;
  try { pg = require('pg'); } catch (e) {
    throw new Error('Falta el paquete «pg». Ejecuta  npm install  en la carpeta del proyecto (Render lo hace solo).');
  }
  // COUNT y SUM devuelven bigint: se convierten a número de JavaScript
  pg.types.setTypeParser(20, v => Number(v));
  pg.types.setTypeParser(1700, v => Number(v));
  const pool = new pg.Pool(opcionesConexion(url));
  pool.on('error', e => console.error('PostgreSQL:', e.message));
  const q = (sql, params) => pool.query(sql, params);
  const one = async (sql, params) => (await q(sql, params)).rows[0] || null;
  const all = async (sql, params) => (await q(sql, params)).rows;

  const INSERTAR_ESTUDIANTE = `INSERT INTO estudiantes (colegio_id, seudonimo, grado, grupo, banda_edad, pin_sal, pin_hash, simulado, ruta, puntaje_ubicacion)
                               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`;
  const valoresEstudiante = (e) => [e.colegio_id, e.seudonimo, e.grado, e.grupo, e.banda_edad, e.pin_sal, e.pin_hash, !!e.simulado, e.ruta || null, e.puntaje_ubicacion == null ? null : e.puntaje_ubicacion];
  const seudonimoUsado = () => Object.assign(new Error('Ese seudónimo ya está en uso en tu colegio. Elige otro.'), { usuario: true });
  const EN_SALON = `(SELECT COUNT(*) FROM estudiantes e WHERE e.colegio_id = s.colegio_id AND e.grado = s.grado AND e.grupo = s.grupo AND NOT e.simulado)`;

  function filtroSQL(f, params, alias) {
    let w = '';
    if (f && f.grado) { params.push(Number(f.grado)); w += ` AND ${alias}.grado = $${params.length}`; }
    if (f && f.grupo) { params.push(String(f.grupo)); w += ` AND ${alias}.grupo = $${params.length}`; }
    return w;
  }

  return {
    tipo: 'PostgreSQL',
    async init() {
      await q(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
    },
    async cerrar() { await pool.end(); },
    async sincronizarRetos(levels) {
      for (let i = 0; i < levels.length; i++) {
        const l = levels[i];
        await q(`INSERT INTO retos (id, orden, nivel, titulo, concepto, modo) VALUES ($1,$2,$3,$4,$5,$6)
                 ON CONFLICT (id) DO UPDATE SET orden = EXCLUDED.orden, nivel = EXCLUDED.nivel, titulo = EXCLUDED.titulo,
                 concepto = EXCLUDED.concepto, modo = EXCLUDED.modo`, [l.id, i + 1, l.nivel, l.titulo, l.concepto, l.modo]);
      }
    },

    // Carga el catálogo de colegios una sola vez (si se borra uno, no vuelve a aparecer)
    async sembrarColegios(lista, municipio, generarCodigo) {
      const ya = (await one("SELECT COUNT(*) AS n FROM colegios WHERE origen = 'catalogo'")).n;
      if (ya > 0) return 0;
      const nombres = lista.map(c => c.nombre), codigos = lista.map(() => generarCodigo());
      const r = await q(`INSERT INTO colegios (nombre, municipio, codigo_docente, origen)
                         SELECT n, $3, c, 'catalogo' FROM unnest($1::text[], $2::text[]) AS t(n, c)
                         ON CONFLICT DO NOTHING`, [nombres, codigos, municipio]);
      return r.rowCount;
    },

    // ---------- colegios ----------
    listarColegios: () => all(`SELECT c.*, (SELECT COUNT(*) FROM estudiantes e WHERE e.colegio_id = c.id AND NOT e.simulado) AS n_estudiantes,
                                      (SELECT COUNT(*) FROM docentes d WHERE d.colegio_id = c.id) AS n_docentes
                               FROM colegios c ORDER BY c.nombre`),
    colegio: (id) => one('SELECT * FROM colegios WHERE id = $1', [Number(id) || 0]),
    colegioPorCodigo: (codigo) => one('SELECT * FROM colegios WHERE codigo_docente = $1', [String(codigo || '').toUpperCase()]),
    async crearColegio(nombre, municipio, codigo) {
      try {
        return await one('INSERT INTO colegios (nombre, municipio, codigo_docente) VALUES ($1,$2,$3) RETURNING *', [nombre, municipio, codigo]);
      } catch (e) { if (e.code === '23505') throw Object.assign(new Error('Ya existe un colegio con ese nombre en ese municipio.'), { usuario: true }); throw e; }
    },
    cambiarCodigo: (id, codigo) => one('UPDATE colegios SET codigo_docente = $2 WHERE id = $1 RETURNING *', [id, codigo]),
    eliminarColegio: (id) => q('DELETE FROM colegios WHERE id = $1', [id]),

    // ---------- docentes ----------
    docente: (usuario) => one('SELECT * FROM docentes WHERE usuario = $1', [String(usuario || '').toLowerCase()]),
    docentePorId: (id) => one('SELECT * FROM docentes WHERE id = $1', [Number(id) || 0]),
    async crearDocente(d) {
      try {
        return await one(`INSERT INTO docentes (usuario, nombre, rol, colegio_id, clave_sal, clave_hash) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
          [d.usuario, d.nombre, d.rol, d.colegio_id || null, d.clave_sal, d.clave_hash]);
      } catch (e) { if (e.code === '23505') throw Object.assign(new Error('Ese usuario ya existe. Elige otro.'), { usuario: true }); throw e; }
    },
    listarDocentes: () => all(`SELECT d.id, d.usuario, d.nombre, d.rol, d.colegio_id, d.creado, c.nombre AS colegio
                               FROM docentes d LEFT JOIN colegios c ON c.id = d.colegio_id ORDER BY d.rol, c.nombre, d.usuario`),
    eliminarDocente: (usuario) => q('DELETE FROM docentes WHERE usuario = $1', [String(usuario).toLowerCase()]),

    // ---------- salones (código de registro y cupo) ----------
    listarSalones: (colegioId) => all(`SELECT s.*, d.nombre AS docente, ${EN_SALON} AS registrados
                                       FROM salones s LEFT JOIN docentes d ON d.id = s.docente_id
                                       WHERE ($1::int IS NULL OR s.colegio_id = $1) ORDER BY s.grado, s.grupo`, [colegioId == null ? null : Number(colegioId)]),
    salon: (id) => one(`SELECT s.*, ${EN_SALON} AS registrados FROM salones s WHERE s.id = $1`, [Number(id) || 0]),
    salonPorCodigo: (codigo) => one(`SELECT s.*, ${EN_SALON} AS registrados FROM salones s WHERE s.codigo = $1`, [String(codigo || '')]),
    async crearSalon(s) {
      try {
        return await one('INSERT INTO salones (colegio_id, docente_id, grado, grupo, codigo, cupo) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
          [s.colegio_id, s.docente_id || null, s.grado, s.grupo, s.codigo, s.cupo]);
      } catch (e) {
        if (e.code === '23505') throw Object.assign(new Error(/codigo/.test(e.constraint || '') ? 'Intenta de nuevo.' : `El salón ${s.grado}-${s.grupo} ya existe en este colegio.`), { usuario: true });
        throw e;
      }
    },
    async actualizarSalon(id, campos) {
      const ks = Object.keys(campos).filter(k => ['cupo', 'codigo'].includes(k));
      if (!ks.length) return this.salon(id);
      return one(`UPDATE salones SET ${ks.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1 RETURNING *`, [id, ...ks.map(k => campos[k])]);
    },
    eliminarSalon: (id) => q('DELETE FROM salones WHERE id = $1', [id]),
    // Revisa el cupo y crea la cuenta dentro de una transacción: el salón queda bloqueado
    // mientras tanto, así dos registros al mismo tiempo no pueden pasarse del cupo.
    async crearEstudianteEnSalon(salonId, e) {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const s = (await c.query('SELECT * FROM salones WHERE id = $1 FOR UPDATE', [salonId])).rows[0];
        if (!s) throw Object.assign(new Error('Ese código de salón ya no existe. Pídele el código nuevo a tu docente.'), { usuario: true });
        const n = (await c.query('SELECT COUNT(*) AS n FROM estudiantes WHERE colegio_id = $1 AND grado = $2 AND grupo = $3 AND NOT simulado', [s.colegio_id, s.grado, s.grupo])).rows[0].n;
        if (n >= s.cupo) throw Object.assign(new Error(`El salón ${s.grado}-${s.grupo} ya tiene sus ${s.cupo} estudiantes registrados. Si eres parte de ese salón, pídele a tu docente que revise el cupo.`), { usuario: true, estado: 409 });
        const nuevo = (await c.query(INSERTAR_ESTUDIANTE, valoresEstudiante(Object.assign({}, e, { colegio_id: s.colegio_id, grado: s.grado, grupo: s.grupo })))).rows[0];
        await c.query('COMMIT');
        return nuevo;
      } catch (err) {
        await c.query('ROLLBACK').catch(() => {});
        if (err.code === '23505') throw seudonimoUsado();
        throw err;
      } finally { c.release(); }
    },
    async contarDocentes() { return (await one('SELECT COUNT(*) AS n FROM docentes')).n; },

    // ---------- estudiantes ----------
    estudiante: (id) => one('SELECT * FROM estudiantes WHERE id = $1', [Number(id) || 0]),
    estudiantePorSeudonimo: (colegioId, seudonimo) => one('SELECT * FROM estudiantes WHERE colegio_id = $1 AND lower(seudonimo) = lower($2)', [Number(colegioId) || 0, seudonimo]),
    async crearEstudiante(e) {
      try { return await one(INSERTAR_ESTUDIANTE, valoresEstudiante(e)); }
      catch (err) { if (err.code === '23505') throw seudonimoUsado(); throw err; }
    },
    async actualizarEstudiante(id, campos) {
      const permitidos = ['ruta', 'puntaje_ubicacion', 'pin_sal', 'pin_hash', 'seudonimo', 'colegio_id', 'grado', 'grupo', 'banda_edad'];
      const ks = Object.keys(campos).filter(k => permitidos.includes(k));
      if (!ks.length) return;
      try {
        await q(`UPDATE estudiantes SET ${ks.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1`, [id, ...ks.map(k => campos[k])]);
      } catch (e) { if (e.code === '23505') throw Object.assign(new Error('Ese seudónimo ya está en uso en ese colegio.'), { usuario: true }); throw e; }
    },
    borrarProgreso: (id) => q('DELETE FROM progreso WHERE estudiante_id = $1', [id]),
    async actualizarDocente(id, campos) {
      const permitidos = ['nombre', 'colegio_id', 'clave_sal', 'clave_hash'];
      const ks = Object.keys(campos).filter(k => permitidos.includes(k));
      if (!ks.length) return;
      await q(`UPDATE docentes SET ${ks.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1`, [id, ...ks.map(k => campos[k])]);
    },
    eliminarEstudiante: (id) => q('DELETE FROM estudiantes WHERE id = $1', [id]),
    eliminarEstudiantes: (colegioId, soloSimulados) => q(`DELETE FROM estudiantes WHERE colegio_id = $1 ${soloSimulados ? 'AND simulado' : ''}`, [colegioId]),

    // ---------- progreso ----------
    async progreso(estudianteId) {
      const rows = await all('SELECT * FROM progreso WHERE estudiante_id = $1', [estudianteId]);
      const out = {}; rows.forEach(r => { out[r.reto_id] = r; }); return out;
    },
    async guardarProgreso(estudianteId, retoId, r) {
      // r llega completo y normalizado desde el servidor (ver filaProgreso en server.js)
      const vals = CAMPOS_PROGRESO.map(k => r[k] === undefined ? null : r[k]);
      await q(`INSERT INTO progreso (estudiante_id, reto_id, ${CAMPOS_PROGRESO.join(', ')}, actualizado)
               VALUES ($1, $2, ${CAMPOS_PROGRESO.map((k, i) => `$${i + 3}`).join(', ')}, now())
               ON CONFLICT (estudiante_id, reto_id) DO UPDATE SET ${CAMPOS_PROGRESO.map(k => `${k} = EXCLUDED.${k}`).join(', ')}, actualizado = now()`,
        [estudianteId, retoId, ...vals]);
    },
    async sumarTiempo(estudianteId, retoId, seg) {
      const r = await one(`INSERT INTO progreso (estudiante_id, reto_id, tiempo_seg) VALUES ($1, $2, $3)
                           ON CONFLICT (estudiante_id, reto_id) DO UPDATE SET tiempo_seg = progreso.tiempo_seg + EXCLUDED.tiempo_seg, actualizado = now()
                           RETURNING tiempo_seg`, [estudianteId, retoId, Math.max(0, Math.round(seg))]);
      return r.tiempo_seg;
    },

    // ---------- consultas del panel y clasificación ----------
    // colegioId null = todos los colegios (vista del administrador)
    async estudiantesConProgreso(colegioId, f) {
      const params = [colegioId == null ? null : Number(colegioId)];
      const est = await all(`SELECT e.id, e.colegio_id, e.seudonimo, e.grado, e.grupo, e.banda_edad, e.ruta, e.simulado, e.creado
                             FROM estudiantes e WHERE ($1::int IS NULL OR e.colegio_id = $1) ${filtroSQL(f, params, 'e')}
                             ORDER BY e.grado, e.grupo, lower(e.seudonimo)`, params);
      if (!est.length) return [];
      const prog = await all('SELECT * FROM progreso WHERE estudiante_id = ANY($1)', [est.map(e => e.id)]);
      const por = new Map(est.map(e => [e.id, Object.assign(e, { retos: {} })]));
      prog.forEach(p => { por.get(p.estudiante_id).retos[p.reto_id] = p; });
      return est;
    },
    gruposDe: (colegioId) => all(`SELECT grado, grupo, COUNT(*) AS n FROM estudiantes WHERE colegio_id = $1 GROUP BY grado, grupo ORDER BY grado, grupo`, [colegioId]),
    async rankingReto(colegioId, f, limite) {
      const params = [colegioId];
      const w = filtroSQL(f, params, 'e');
      params.push(limite);
      // Las 5 mejores marcas de cada reto (menor tiempo; a igual tiempo, quien lo logró primero)
      return all(`SELECT * FROM (
                    SELECT p.reto_id, e.id AS estudiante_id, e.seudonimo, e.grado, e.grupo, p.tiempo_completado_seg AS tiempo, p.puntaje,
                           ROW_NUMBER() OVER (PARTITION BY p.reto_id ORDER BY p.tiempo_completado_seg, p.completado_en) AS posicion
                    FROM progreso p JOIN estudiantes e ON e.id = p.estudiante_id
                    WHERE p.completado AND e.colegio_id = $1 ${w}) t
                  WHERE posicion <= $${params.length} ORDER BY reto_id, posicion`, params);
    },
    async rankingGeneral(colegioId, f, limite, totalRetos) {
      const params = [colegioId];
      const w = filtroSQL(f, params, 'e');
      params.push(totalRetos, limite);
      return all(`SELECT e.id AS estudiante_id, e.seudonimo, e.grado, e.grupo,
                         SUM(p.tiempo_completado_seg) AS tiempo_total, ROUND(AVG(p.tiempo_completado_seg)) AS tiempo_promedio,
                         SUM(p.puntaje) AS puntaje_total, MAX(p.completado_en) AS terminado
                  FROM estudiantes e JOIN progreso p ON p.estudiante_id = e.id AND p.completado
                  WHERE e.colegio_id = $1 ${w}
                  GROUP BY e.id HAVING COUNT(*) >= $${params.length - 1}
                  ORDER BY tiempo_promedio, terminado LIMIT $${params.length}`, params);
    }
  };
}

module.exports = { crear, opcionesConexion };
