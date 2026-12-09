# Descarga la ultima version del codigo desde GitHub y la copia sobre esta carpeta.
# Conserva tus datos (datos, tools, .env, .modo). Despues vuelve a arrancar la app.
. "$PSScriptRoot\comun.ps1"
. "$PSScriptRoot\portable.ps1"
$Repo = "https://github.com/gozoalmamarcianito-design/ai-creative-studio./archive/refs/heads/main.zip"

Write-Host "=== Actualizar AI Creative Studio ===" -ForegroundColor Magenta
$tmp = Join-Path $env:TEMP ("acs-update-" + (Aleatorio 4))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
$zip = Join-Path $tmp "main.zip"
Write-Host "Descargando la ultima version..."
& curl.exe -L --fail --retry 3 -o $zip $Repo
if ($LASTEXITCODE -ne 0) { Fallo "No se pudo descargar la actualizacion. Si el repositorio es privado, descarga el ZIP a mano desde GitHub." }
& tar.exe -xf $zip -C $tmp
$src = Get-ChildItem $tmp -Directory | Select-Object -First 1
if (-not $src -or -not (Test-Path (Join-Path $src.FullName "package.json"))) { Fallo "El archivo descargado no es valido." }

Write-Host "Deteniendo la aplicacion..."
if ((Modo-Actual) -eq "docker") { docker @Compose stop *> $null } else { Detener-Portable }

Write-Host "Copiando archivos nuevos (tus datos se conservan)..."
& robocopy.exe $src.FullName $Root /E /NFL /NDL /NJH /NJS /NP /XD node_modules .next tools datos /XF .env .modo | Out-Null
if ($LASTEXITCODE -ge 8) { Fallo "No se pudieron copiar los archivos (codigo $LASTEXITCODE)." }
Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue

Write-Host "Actualizado. Arrancando..." -ForegroundColor Green
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "iniciar.ps1")
