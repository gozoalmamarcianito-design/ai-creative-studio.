@echo off
REM Abre la configuracion para anadir claves de IA. Despues vuelve a abrir "Iniciar AI Creative Studio.bat".
cd /d "%~dp0"
if not exist .env (
  echo Primero abre "Iniciar AI Creative Studio.bat" una vez.
  pause
  exit /b 1
)
echo Pega cada clave despues del signo = , guarda (Ctrl+G o Ctrl+S) y cierra el Bloc de notas.
notepad .env
echo Aplicando cambios...
docker compose -f docker-compose.local.yml up -d
echo Listo. Abre http://localhost:3000
pause
