@echo off
REM Apaga AI Creative Studio. Tus imagenes y datos se conservan.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\detener.ps1"
