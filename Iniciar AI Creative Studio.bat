@echo off
REM Instala (la primera vez) y abre AI Creative Studio en http://localhost:3000
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\iniciar.ps1"
