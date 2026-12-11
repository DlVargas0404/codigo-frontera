@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Se creara la cuenta de ADMINISTRADOR (crea colegios y entrega sus codigos).
echo Los docentes se registran luego desde el juego con el codigo de su colegio.
set /p CF_USUARIO=Usuario del administrador (sin espacios, ej. admin): 
set /p CF_NOMBRE=Nombre completo: 
node server.js crear-docente %CF_USUARIO% "%CF_NOMBRE%" admin
pause
