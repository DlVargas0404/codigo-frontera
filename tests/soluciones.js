// Soluciones de referencia de los 9 retos (en Python y, para el nivel 0, también en bloques)
const A = { type: 'avanzar' }, GI = { type: 'girar_izquierda' }, GD = { type: 'girar_derecha' };
const rep = (n, body) => ({ type: 'repetir', n, body });

module.exports.PYTHON = {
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

module.exports.BLOQUES = {
  '0-1': [rep(5, [A])],
  '0-2': [rep(3, [A]), GD, rep(2, [A])],
  '0-3': [rep(3, [A, GI, A, GD])],
  '0-4': [rep(7, [A, { type: 'si_bateria', body: [{ type: 'recoger' }] }])],
  '0-5': [{ type: 'mientras_no_meta', body: [{ type: 'si_libre', body: [A], els: [GD] }] }]
};

// Cuerpo de la petición de intento para un reto
module.exports.intento = (nivel, id) => nivel.modo === 'bloques' ? { bloques: module.exports.BLOQUES[id] } : { codigo: module.exports.PYTHON[id] };
