# Apaga AI Creative Studio. Los datos se conservan.
. "$PSScriptRoot\comun.ps1"
. "$PSScriptRoot\portable.ps1"
if ((Modo-Actual) -eq "docker") { docker @Compose stop } else { Detener-Portable }
Write-Host ""
Write-Host "AI Creative Studio se ha detenido. Tus datos se conservan." -ForegroundColor Green
Pausa "Pulsa Enter para cerrar"
