#!/bin/sh
cd "$(dirname "$0")"
if node server.js listar-docentes | grep -q "No hay cuentas"; then
  echo "Todavía no hay cuentas. Vamos a crear la del administrador (crea los colegios)."
  printf "Usuario: "; read u; printf "Nombre completo: "; read n
  node server.js crear-docente "$u" "$n" admin
fi
node server.js
