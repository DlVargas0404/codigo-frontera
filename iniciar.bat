@echo off
chcp 65001 >nul
title Codigo Frontera - servidor
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Necesitas Node.js 18 o superior. Descargalo de https://nodejs.org e instalalo.
  pause
  exit /b 1
)
node server.js listar-docentes | findstr /c:"No hay cuentas" >nul
if not errorlevel 1 (
  echo.
  echo Todavia no hay cuentas. Vamos a crear la del administrador.
  call "%~dp0crear_docente.bat"
)
echo.
echo Abriendo http://localhost:8080 ...  (deja esta ventana abierta mientras uses el juego)
start "" http://localhost:8080
node server.js
pause
