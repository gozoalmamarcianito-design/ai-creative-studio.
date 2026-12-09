# Abre .env en el Bloc de notas y reinicia la aplicacion para aplicar las claves.
. "$PSScriptRoot\comun.ps1"
. "$PSScriptRoot\portable.ps1"
if (-not (Test-Path ".env")) { Fallo "Primero abre 'Iniciar AI Creative Studio.bat' una vez." }
Completar-Env
Write-Host "Pega cada clave despues del signo = , guarda (Ctrl+G o Ctrl+S) y cierra el Bloc de notas."
Start-Process notepad.exe -ArgumentList ".env" -Wait
Write-Host "Aplicando cambios..."
if ((Modo-Actual) -eq "docker") {
  docker @Compose up -d
} else {
  Procesos-App | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 1
  Iniciar-Portable
}
if (Esperar-App) { Write-Host "Listo: $Url" -ForegroundColor Green } else { Write-Host "La aplicacion no responde; vuelve a abrir 'Iniciar AI Creative Studio.bat'." -ForegroundColor Yellow }
Pausa "Pulsa Enter para cerrar"
