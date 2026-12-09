@echo off
REM Descarga la ultima version desde GitHub y la instala. Tus datos se conservan.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\actualizar.ps1"
