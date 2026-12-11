/*
 * Tutor inteligente.
 *  - Modo guiado (sin conexión, menores de 13 años): pistas de un banco revisado, en tres niveles,
 *    y diagnóstico automático del error. Nunca entrega la solución completa antes del tercer nivel.
 *  - Modo conversación (13 años o más): pregunta libre al tutor de IA a través del servidor del proyecto
 *    (server.js). El servidor quita datos personales y limita al tutor al reto en curso.
 */
(function (global) {
  'use strict';

  function dist(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

  // Diagnóstico después de ejecutar: explica qué pasó sin dar la respuesta
  function diagnose(level, results, ctx) {
    const tech = ctx.ruta === 'directa';
    const msgs = [];
    const failed = results.findIndex(r => !r.success);
    if (failed === -1) return null;
    const r = results[failed];
    const where = results.length > 1 ? ` (mapa ${failed + 1})` : '';
    if (r.error) {
      const e = r.error;
      if (e.kind === 'choque') {
        msgs.push(`${e.message}${where}`);
        msgs.push(tech ? 'Revisa la orientación del dron antes de esa instrucción: ¿falta o sobra un giro?' : 'Mira hacia dónde apunta el dron justo antes de chocar. ¿Le faltó un giro?');
      } else if (e.kind === 'ejecucion' && /ciclo infinito/.test(e.message)) {
        msgs.push(e.message);
      } else {
        msgs.push((e.line ? `Línea ${e.line}: ` : '') + e.message);
        if (e.kind === 'indentacion') msgs.push('En Python, las líneas que están dentro de un for, while, if o def llevan 4 espacios al inicio.');
      }
      return { tipo: 'error', msgs, line: e.line };
    }
    const f = r.final;
    if (f.missing === 0 && f.x === f.goal.x && f.y === f.goal.y && r.salidaOk === false) {
      msgs.push(`El dron llegó${where}, pero lo que imprimió el programa no es lo esperado.`);
      msgs.push('Se esperaba: ' + (r.salidaEsperada || []).join(' / ') + '. Tu programa imprimió: ' + (r.output.length ? r.output.join(' / ') : '(nada)') + '.');
      return { tipo: 'salida', msgs };
    }
    if (f.missing > 0) {
      msgs.push(`El programa terminó${where}, pero quedan ${f.missing} batería(s) sin recoger.`);
      msgs.push(tech ? 'Comprueba con hay_bateria() en cada casilla antes de llamar a recoger().' : 'El dron debe estar encima de la batería y usar «recoger».');
    } else {
      const d = dist(f, f.goal);
      msgs.push(`El programa terminó${where}, pero el dron quedó a ${d} casilla(s) de la plataforma.`);
      if (results.length > 1 && results.some(x => x.success)) msgs.push('Funciona en un mapa y en el otro no: el programa depende de contar casillas. Usa el sensor.');
      else msgs.push(tech ? 'Sigue el programa línea por línea y compara la posición final con la meta.' : 'Cuenta otra vez las casillas: ¿faltan pasos o sobran?');
    }
    return { tipo: 'incompleto', msgs };
  }

  async function ask(question, ctx) {
    const payload = {
      pregunta: String(question).slice(0, 500),
      reto_id: ctx.level.id,
      reto: { titulo: ctx.level.titulo, concepto: ctx.level.concepto, objetivo: ctx.level.objetivo, modo: ctx.level.modo },
      codigo: String(ctx.code || '').slice(0, 2000),
      ultimo_error: ctx.lastError || null,
      ruta: ctx.ruta
    };
    const res = await fetch(new URL('api/tutor', CF_BASE()), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CF': '1' }, credentials: 'same-origin', body: JSON.stringify(payload) });
    if (!res.ok) throw new Error('El tutor no está disponible en este momento.');
    const data = await res.json();
    return data.respuesta;
  }

  async function available() {
    if (location.protocol === 'file:') return false;
    try { const r = await fetch(new URL('api/estado', CF_BASE())); if (!r.ok) return false; const d = await r.json(); return !!d.ia; } catch (e) { return false; }
  }

  // La API vive junto al juego: funciona en la raíz del dominio o en una subcarpeta
  function CF_BASE() { return new URL('./', location.href).href; }
  global.CFTutor = { diagnose, ask, available };
})(window);
