// Soluciones de referencia de todos los retos (en Python y, para el nivel 0, también en bloques)
const A = { type: 'avanzar' }, GI = { type: 'girar_izquierda' }, GD = { type: 'girar_derecha' };
const rep = (n, body) => ({ type: 'repetir', n, body });

module.exports.PYTHON = {
  '0-1': 'for i in range(4):\n    avanzar()\n',
  '0-2': 'for i in range(2):\n    avanzar()\ngirar_derecha()\nfor j in range(2):\n    avanzar()\n',
  '0-3': 'for i in range(3):\n    avanzar()\n    girar_izquierda()\n    avanzar()\n    girar_derecha()\n',
  '0-4': 'for i in range(5):\n    avanzar()\n    if hay_bateria():\n        recoger()\n',
  '0-5': 'while not en_meta():\n    if camino_libre():\n        avanzar()\n    else:\n        girar_derecha()\n',
  '1-1': 'for i in range(6):\n    avanzar()\n',
  '1-2': 'for escalon in range(5):\n    avanzar()\n    girar_izquierda()\n    avanzar()\n    girar_derecha()\n',
  '1-3': 'while not en_meta():\n    if camino_libre():\n        avanzar()\n    else:\n        girar_izquierda()\n',
  '1-4': 'def puesto():\n    avanzar()\n    recoger()\n    girar_izquierda()\n    avanzar()\n    girar_derecha()\n\nfor i in range(3):\n    puesto()\navanzar()\n',
  '2-1': 'for tramo in pasos:\n    avanzar(tramo)\n    girar_derecha()\n',
  '2-2': 'encontradas = []\npaso = 0\nwhile not en_meta():\n    avanzar()\n    paso += 1\n    if hay_bateria():\n        recoger()\n        encontradas.append(paso)\nprint(encontradas)\n',
  '2-3': 'total = 0\nfor producto in pedido:\n    total += precios[producto]\navanzar(total)\n',
  '3-1': 'def casillas(m):\n    return m // 10\n\nfor m in metros:\n    avanzar(casillas(m))\n    girar_derecha()\n',
  '3-2': 'class Robot:\n    def __init__(self, nombre):\n        self.nombre = nombre\n        self.baterias = 0\n\n    def recargar(self):\n        recoger()\n        self.baterias += 1\n\nchispa = Robot("Chispa")\nfor i in range(3):\n    avanzar()\n    chispa.recargar()\navanzar()\nprint(chispa.nombre, chispa.baterias)\n',
  '3-3': 'def subir(n):\n    if n == 0:\n        return\n    avanzar()\n    girar_izquierda()\n    avanzar()\n    girar_derecha()\n    subir(n - 1)\n\nsubir(escalones)\n',
  '4-1': 'mayor = cargas[0]\nfor c in cargas:\n    if c > mayor:\n        mayor = c\navanzar(mayor)\n',
  '4-2': 'posicion = 0\nfor i in range(len(barrios)):\n    if barrios[i] == destino:\n        posicion = i\navanzar(posicion + 1)\n',
  '4-3': 'n = len(paquetes)\nfor vuelta in range(n):\n    for j in range(n - 1):\n        if paquetes[j] > paquetes[j + 1]:\n            temp = paquetes[j]\n            paquetes[j] = paquetes[j + 1]\n            paquetes[j + 1] = temp\nprint(paquetes)\navanzar()\n',
  '4-4': 'mejor = ""\nmenor = 1000\nfor nombre in rutas:\n    if rutas[nombre] < menor:\n        menor = rutas[nombre]\n        mejor = nombre\nprint(mejor)\navanzar(menor)\n'
};

module.exports.BLOQUES = {
  '0-1': [rep(4, [A])],
  '0-2': [rep(2, [A]), GD, rep(2, [A])],
  '0-3': [rep(3, [A, GI, A, GD])],
  '0-4': [rep(5, [A, { type: 'si_bateria', body: [{ type: 'recoger' }] }])],
  '0-5': [{ type: 'mientras_no_meta', body: [{ type: 'si_libre', body: [A], els: [GD] }] }]
};

// Cuerpo de la petición de intento para un reto
module.exports.intento = (nivel, id) => nivel.modo === 'bloques' ? { bloques: module.exports.BLOQUES[id] } : { codigo: module.exports.PYTHON[id] };
