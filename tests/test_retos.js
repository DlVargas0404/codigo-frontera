// Pruebas automáticas: cada reto tiene una solución de referencia que debe funcionar en todos sus mapas.
// Uso: node tests/test_retos.js
global.window = global;
require('../js/levels.js');
require('../js/interpreter.js');
const { run, countLines } = window.CFInterpreter;

const SOL = {
  '0-1': 'for i in range(5):\n    avanzar()\n',
  '0-2': 'for i in range(3):\n    avanzar()\ngirar_derecha()\nfor j in range(2):\n    avanzar()\n',
  '0-3': 'for i in range(3):\n    avanzar()\n    girar_izquierda()\n    avanzar()\n    girar_derecha()\n',
  '0-4': 'for i in range(7):\n    avanzar()\n    if hay_bateria():\n        recoger()\n',
  '0-5': 'while not en_meta():\n    if camino_libre():\n        avanzar()\n    else:\n        girar_derecha()\n',
  '1-1': 'for i in range(6):\n    avanzar()\n',
  '1-2': 'for escalon in range(5):\n    avanzar()\n    girar_izquierda()\n    avanzar()\n    girar_derecha()\n',
  '1-3': 'while not en_meta():\n    if camino_libre():\n        avanzar()\n    else:\n        girar_izquierda()\n',
  '1-4': 'def puesto():\n    avanzar()\n    recoger()\n    girar_izquierda()\n    avanzar()\n    girar_derecha()\n\nfor i in range(3):\n    puesto()\navanzar()\n'
};
let fail = 0;
for (const l of window.CF_LEVELS) {
  const code = SOL[l.id];
  const res = l.maps.map(m => run(code, m));
  const ok = res.every(r => r.success);
  if (!ok) { fail++; console.log('FALLA', l.id, res.map(r => r.error ? r.error.message : JSON.stringify(r.final))); }
  else console.log('ok  ', l.id, l.titulo, '· líneas', countLines(code), '· experto', !!l.experto.check(code));
  // la tercera pista de los retos de código debe ser una solución válida
  if (l.modo === 'codigo') {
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
