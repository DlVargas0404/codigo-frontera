/*
 * Reglas compartidas entre el navegador y el servidor:
 *  - orden de los retos y desbloqueo de la ruta
 *  - puntaje según el tiempo
 *  - formato de grados (6-01, 6-A, ... 11-B)
 */
(function (global) {
  'use strict';

  const PUNTAJE_MAX = 1000;      // puntaje si se resuelve de inmediato
  const PUNTOS_POR_SEGUNDO = 2;  // cada segundo que pasa resta 2 puntos (a los 7,5 min se llega al mínimo)
  const PUNTAJE_MIN = 100;       // nadie que termine obtiene menos de 100
  const BONO_ESTRELLA = 50;      // estrella de eficiencia y estrella experta

  function orden() { return global.CF_LEVELS.map(l => l.id); }

  // Puntaje base que se puede obtener a los t segundos
  function puntajePosible(seg) {
    return Math.max(PUNTAJE_MIN, Math.round(PUNTAJE_MAX - PUNTOS_POR_SEGUNDO * Math.max(0, seg)));
  }
  function puntaje(seg, estrellas) {
    const extra = (estrellas && estrellas[1] ? BONO_ESTRELLA : 0) + (estrellas && estrellas[2] ? BONO_ESTRELLA : 0);
    return puntajePosible(seg) + extra;
  }

  /*
   * Retos disponibles para un estudiante:
   *  - ruta exploradora: empieza en 0-1 y cada reto se abre al superar el anterior
   *  - ruta directa: empieza en 1-1; los retos del nivel 0 quedan abiertos como repaso
   */
  function desbloqueados(ruta, completados) {
    const done = completados instanceof Set ? completados : new Set(completados || []);
    const levels = global.CF_LEVELS;
    const abiertos = new Set();
    if (!ruta) return abiertos;
    const secuencia = ruta === 'directa' ? levels.filter(l => l.nivel >= 1) : levels;
    if (ruta === 'directa') levels.filter(l => l.nivel === 0).forEach(l => abiertos.add(l.id));
    for (let i = 0; i < secuencia.length; i++) {
      abiertos.add(secuencia[i].id);
      if (!done.has(secuencia[i].id)) break;
    }
    return abiertos;
  }

  function siguiente(ruta, completados) {
    const ab = desbloqueados(ruta, completados);
    const done = completados instanceof Set ? completados : new Set(completados || []);
    return global.CF_LEVELS.find(l => ab.has(l.id) && !done.has(l.id) && (ruta !== 'directa' || l.nivel >= 1)) || null;
  }

  // Grados de 6 a 11; el grupo puede ser numérico (01, 02) o una letra (A, B)
  const GRADOS = [6, 7, 8, 9, 10, 11];
  function normalizarGrupo(g) {
    g = String(g || '').trim().toUpperCase();
    if (/^\d{1,2}$/.test(g)) return g.padStart(2, '0');
    if (/^[A-Z]$/.test(g)) return g;
    return null;
  }
  function etiquetaGrado(grado, grupo) { return `${grado}-${grupo}`; }

  function formatoTiempo(seg) {
    seg = Math.max(0, Math.round(seg || 0));
    const m = Math.floor(seg / 60), s = seg % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  global.CFReglas = {
    PUNTAJE_MAX, PUNTOS_POR_SEGUNDO, PUNTAJE_MIN, BONO_ESTRELLA, GRADOS,
    orden, puntajePosible, puntaje, desbloqueados, siguiente, normalizarGrupo, etiquetaGrado, formatoTiempo
  };
})(typeof window !== 'undefined' ? window : globalThis);
