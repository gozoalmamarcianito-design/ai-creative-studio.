# AI Creative Studio - instalador y arranque para Windows.
# Lo ejecuta "Iniciar AI Creative Studio.bat". No cambia nada fuera de esta carpeta y de Docker.
# "Continue": en Windows PowerShell 5.1 los mensajes de progreso de docker (stderr)
# se tratarian como errores con "Stop". Los fallos se comprueban con $LASTEXITCODE.
$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Compose = @("compose", "-f", "docker-compose.local.yml")
$Url = "http://localhost:3000"

function Pausa($msg) { Write-Host ""; Read-Host $msg | Out-Null }
function Fallo($msg) { Write-Host ""; Write-Host "ERROR: $msg" -ForegroundColor Red; Pausa "Pulsa Enter para cerrar"; exit 1 }

Write-Host "=== AI Creative Studio ===" -ForegroundColor Magenta

# 1. Docker Desktop instalado y en marcha
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Host "Docker Desktop no esta instalado." -ForegroundColor Yellow
  Write-Host "Se abrira la pagina de descarga. Instalalo, reinicia el ordenador y vuelve a abrir este archivo."
  Start-Process "https://www.docker.com/products/docker-desktop/"
  Pausa "Pulsa Enter para cerrar"; exit 1
}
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
  docker info *> $null
  if ($LASTEXITCODE -ne 0) { Fallo "Docker Desktop no responde. Abrelo a mano, espera a que diga 'Engine running' y vuelve a abrir este archivo." }
}

# 2. Configuracion inicial (solo la primera vez)
function Aleatorio($bytes) {
  $b = New-Object byte[] $bytes
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  return ([System.BitConverter]::ToString($b) -replace "-", "").ToLower()
}
if (-not (Test-Path ".env")) {
  Write-Host ""
  Write-Host "Primera vez: crea tu cuenta de administrador." -ForegroundColor Cyan
  do { $email = (Read-Host "Tu correo (para iniciar sesion)").Trim() } until ($email -match "^[^@\s]+@[^@\s]+\.[^@\s]+$")
  do {
    $sec = Read-Host "Contrasena (minimo 10 caracteres)" -AsSecureString
    $pass = [System.Net.NetworkCredential]::new("", $sec).Password
    if ($pass.Length -lt 10) { Write-Host "Demasiado corta." -ForegroundColor Yellow }
  } until ($pass.Length -ge 10)
  if ($pass.Contains('"') -or $pass.Contains('$') -or $pass.Contains('#')) { Fallo 'Por compatibilidad, la contrasena no puede contener los caracteres " $ #. Vuelve a abrir este archivo.' }
  Write-Host ""
  Write-Host "Claves de IA (opcionales; Enter para omitir). Puedes anadirlas despues con 'Configurar claves.bat'."
  $openai = (Read-Host "Clave de OpenAI (sk-...)").Trim()
  $lines = @(
    "# Configuracion de AI Creative Studio (uso local). No compartas este archivo.",
    "APP_URL=$Url",
    "APP_SECRET=$(Aleatorio 32)",
    "POSTGRES_PASSWORD=$(Aleatorio 16)",
    "SEED_ADMIN_EMAIL=$email",
    "SEED_ADMIN_PASSWORD=`"$pass`"",
    "",
    "# --- Claves de IA: pega cada clave despues del signo = y guarda ---",
    "OPENAI_API_KEY=$openai",
    "STABILITY_API_KEY=",
    "REPLICATE_API_TOKEN=",
    "LUMA_API_KEY=",
    "ANTHROPIC_API_KEY="
  )
  # UTF-8 sin BOM (Docker no entiende el BOM)
  [System.IO.File]::WriteAllText((Join-Path $Root ".env"), (($lines -join "`n") + "`n"), (New-Object System.Text.UTF8Encoding($false)))
  Write-Host "Configuracion guardada en .env" -ForegroundColor Green
}

# 3. Construir y arrancar
Write-Host ""
Write-Host "Preparando la aplicacion. La PRIMERA vez tarda 5-15 minutos; las siguientes, segundos." -ForegroundColor Cyan
docker @Compose up -d --build
if ($LASTEXITCODE -ne 0) {
  docker @Compose logs --tail 40 migrate
  Fallo "No se pudo arrancar. Haz una captura de esta ventana y enviasela a quien te ayuda."
}

# 4. Esperar a que responda y abrir el navegador
Write-Host "Esperando a que la aplicacion responda..."
$ok = $false
for ($i = 0; $i -lt 60; $i++) {
  try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "$Url/api/health"; if ($r.StatusCode -eq 200) { $ok = $true; break } } catch {}
  Start-Sleep -Seconds 2
}
if (-not $ok) {
  docker @Compose logs --tail 40 app
  Fallo "La aplicacion no responde en $Url."
}
Start-Process $Url
Write-Host ""
Write-Host "Listo: $Url" -ForegroundColor Green
Write-Host "Sigue funcionando aunque cierres esta ventana. Para apagarla usa 'Detener AI Creative Studio.bat'."
Pausa "Pulsa Enter para cerrar esta ventana"
