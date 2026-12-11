// Pruebas automáticas: cada reto tiene una solución de referencia que debe funcionar en todos sus mapas.
// Uso: node tests/test_retos.js
global.window = global;
require('../js/levels.js');
require('../js/interpreter.js');
const { run, countLines } = window.CFInterpreter;

const SOL = require('./soluciones.js').PYTHON;
let fail = 0;
for (const l of window.CF_LEVELS) {
  const code = SOL[l.id];
  const res = l.maps.map(m => run(code, m));
  const ok = res.every(r => r.success) && (!l.requisito || l.requisito.check(code));
  if (!ok) { fail++; console.log('FALLA', l.id, res.map(r => r.error ? r.error.message : JSON.stringify(r.final) + ' salida ' + JSON.stringify(r.output))); }
  else console.log('ok  ', l.id, l.titulo, '· líneas', countLines(code), '· experto', !!l.experto.check(code));
  // el código inicial que se le da al estudiante no debe resolver el reto por sí solo
  if (l.starter) {
    let resuelve = false;
    try { resuelve = l.maps.every(m => run(l.starter, m).success) && (!l.requisito || l.requisito.check(l.starter)); } catch (e) { resuelve = false; }
    if (resuelve) { fail++; console.log('FALLA código inicial ya resuelve', l.id); }
  }
  // con datos distintos en cada mapa, un programa con números fijos no sirve
  if (l.maps.length > 1 && l.maps[0].datos) {
    const fijo = 'avanzar(' + (run(code, l.maps[0]).frames.filter(f => f.act === 'avanzar').length) + ')\n';
    if (l.maps.every(m => run(fijo, m).success)) { fail++; console.log('FALLA números fijos resuelven', l.id); }
  }
  // atajos prohibidos por el requisito (por ejemplo, while con sensores) no cuentan
  if (l.requisito && l.requisito.check('while not en_meta():\n    avanzar()\n')) { fail++; console.log('FALLA el atajo con while pasa el requisito', l.id); }
  // la tercera pista de los retos del nivel 1 debe ser una solución válida
  if (l.modo === 'codigo' && l.nivel === 1) {
    const p3 = l.pistas[2];
    const r3 = l.maps.map(m => run(p3, m));
    if (!r3.every(r => r.success)) { fail++; console.log('FALLA pista 3', l.id); }
  }
}
// mensajes de error en español
const m = window.CF_LEVELS[5].maps[0];
const cases = [
  ['for i in range(6)\n    avanzar()', 'Falta «:»'],
  ['for i in range(6):\navanzar()', 'sangría'],
  ['avansar()', '¿Quisiste decir «avanzar()»?'],
  ['avanzar', 'paréntesis'],
  ['while True:\n    girar_derecha()', 'ciclo infinito'],
  ['for i in range(9):\n    avanzar()', 'chocar'],
  ['if x = 3:\n    pass', '«==»'],
];
for (const [code, expect] of cases) {
  let msg = '';
  try { const r = run(code, m); msg = r.error ? r.error.message : 'sin error'; } catch (e) { msg = e.message; }
  const ok = msg.includes(expect);
  if (!ok) fail++;
  console.log(ok ? 'ok  ' : 'FALLA', JSON.stringify(code.split('\n')[0]), '→', msg);
}
console.log(fail ? `\n${fail} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
process.exit(fail ? 1 : 0);
