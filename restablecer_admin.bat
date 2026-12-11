@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Restableciendo la cuenta de administrador «admin» con la contraseña inicial...
node server.js restablecer-admin
pause
