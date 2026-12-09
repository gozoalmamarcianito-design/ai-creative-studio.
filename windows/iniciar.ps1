# AI Creative Studio - instalador y arranque para Windows ("Iniciar AI Creative Studio.bat").
# Usa Docker Desktop si esta instalado; si no, el modo portatil (sin Docker ni permisos de administrador).
. "$PSScriptRoot\comun.ps1"
. "$PSScriptRoot\portable.ps1"

function Iniciar-Docker {
  docker info *> $null
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Iniciando Docker Desktop (puede tardar un minuto)..."
    $dd = Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"
    if (Test-Path $dd) { Start-Process $dd }
    for ($i = 0; $i -lt 90; $i++) {
      Start-Sleep -Seconds 2
      docker info *> $null
      if ($LASTEXITCODE -eq 0) { break }
    }
    if ($LASTEXITCODE -ne 0) { Fallo "Docker Desktop no responde. Abrelo a mano, espera a que diga 'Engine running' y vuelve a abrir este archivo." }
  }
  if (-not (Test-Path ".env")) { Crear-Env @("POSTGRES_PASSWORD=$(Aleatorio 16)") }
  Write-Host ""
  Write-Host "Preparando la aplicacion. La PRIMERA vez tarda 5-15 minutos; las siguientes, segundos." -ForegroundColor Cyan
  docker @Compose up -d --build
  if ($LASTEXITCODE -ne 0) {
    docker @Compose logs --tail 40 migrate
    Fallo "No se pudo arrancar con Docker."
  }
}

Write-Host "=== AI Creative Studio ===" -ForegroundColor Magenta
$modo = Modo-Actual
if (-not $modo) {
  $modo = if (Docker-Disponible) { "docker" } else { "portable" }
  Guardar-Texto $ModoFile @($modo)
}
Completar-Env
if ($modo -eq "docker") { Iniciar-Docker } else { Iniciar-Portable }

if (-not (Esperar-App)) {
  if ($modo -eq "docker") { docker @Compose logs --tail 40 app } else { Get-Content (Join-Path $Datos "app.log") -Tail 40 -ErrorAction SilentlyContinue }
  Fallo "La aplicacion no responde en $Url."
}
Start-Process $Url
Write-Host ""
Write-Host "Listo: $Url" -ForegroundColor Green
Write-Host "Sigue funcionando aunque cierres esta ventana. Para apagarla usa 'Detener AI Creative Studio.bat'."
Pausa "Pulsa Enter para cerrar esta ventana"
