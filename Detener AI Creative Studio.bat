@echo off
REM Apaga AI Creative Studio. Tus imagenes y datos se conservan.
cd /d "%~dp0"
docker compose -f docker-compose.local.yml stop
echo.
echo AI Creative Studio se ha detenido. Tus datos se conservan.
pause
