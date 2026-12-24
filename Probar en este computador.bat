@echo off
rem Abre Cuaderno en este computador. Cierra esta ventana para apagarlo.
cd /d "%~dp0"
start "" http://localhost:8734
node herramientas\servidor.mjs
pause
