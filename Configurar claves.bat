@echo off
REM Abre la configuracion para anadir claves de IA y reinicia la aplicacion.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\configurar.ps1"
