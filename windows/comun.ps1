# Funciones compartidas por los scripts de Windows. Solo texto ASCII (PowerShell 5.1).
$ErrorActionPreference = "Continue"   # los fallos se comprueban con $LASTEXITCODE
$ProgressPreference = "SilentlyContinue"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Url = "http://localhost:3000"
$ModoFile = Join-Path $Root ".modo"
$Compose = @("compose", "-f", "docker-compose.local.yml")

function Pausa($msg) { Write-Host ""; Read-Host $msg | Out-Null }
function Fallo($msg) {
  Write-Host ""
  Write-Host "ERROR: $msg" -ForegroundColor Red
  Write-Host "Si no sabes resolverlo, haz una captura de esta ventana y enviasela a quien te ayuda."
  Pausa "Pulsa Enter para cerrar"
  exit 1
}
function Aleatorio($bytes) {
  $b = New-Object byte[] $bytes
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  return ([System.BitConverter]::ToString($b) -replace "-", "").ToLower()
}
function Guardar-Texto($path, $lines) {
  # UTF-8 sin BOM (Docker y Node no esperan BOM)
  [System.IO.File]::WriteAllText($path, (($lines -join "`n") + "`n"), (New-Object System.Text.UTF8Encoding($false)))
}
function Modo-Actual {
  if (Test-Path $ModoFile) { return (Get-Content $ModoFile -Raw).Trim() }
  return ""
}
function Docker-Disponible { return [bool](Get-Command docker -ErrorAction SilentlyContinue) }

# Pide los datos de la cuenta y crea .env. $extra: lineas propias de cada modo.
function Crear-Env($extra) {
  Write-Host ""
  Write-Host "Primera vez: crea tu cuenta." -ForegroundColor Cyan
  do { $email = (Read-Host "Tu correo (para iniciar sesion)").Trim() } until ($email -match '^[^@\s"$#]+@[^@\s"$#]+\.[^@\s"$#]+$')
  while ($true) {
    $sec = Read-Host "Contrasena (minimo 10 caracteres, sin los simbolos  `"  `$  #)" -AsSecureString
    $pass = [System.Net.NetworkCredential]::new("", $sec).Password
    if ($pass.Length -lt 10) { Write-Host "Demasiado corta." -ForegroundColor Yellow; continue }
    if ($pass.Contains('"') -or $pass.Contains('$') -or $pass.Contains('#')) { Write-Host "No uses los simbolos  `"  `$  #" -ForegroundColor Yellow; continue }
    break
  }
  Write-Host ""
  Write-Host "Claves de IA: se anaden despues con 'Configurar claves.bat' (Cloudflare es gratis)."
  $openai = (Read-Host "Clave de OpenAI si ya tienes una (si no, pulsa Enter)").Trim()
  $lines = @(
    "# Configuracion de AI Creative Studio (uso local). No compartas este archivo.",
    "APP_URL=$Url",
    "APP_SECRET=$(Aleatorio 32)",
    "SEED_ADMIN_EMAIL=$email",
    "SEED_ADMIN_PASSWORD=`"$pass`""
  ) + $extra + @(
    "",
    "# --- Claves de IA: pega cada clave despues del signo = y guarda ---",
    "# Cloudflare Workers AI (GRATIS con cupo diario): Account ID y API Token",
    "CLOUDFLARE_ACCOUNT_ID=",
    "CLOUDFLARE_API_TOKEN=",
    "OPENAI_API_KEY=$openai",
    "STABILITY_API_KEY=",
    "REPLICATE_API_TOKEN=",
    "LUMA_API_KEY=",
    "ANTHROPIC_API_KEY="
  )
  Guardar-Texto (Join-Path $Root ".env") $lines
  Write-Host "Configuracion guardada en .env" -ForegroundColor Green
}

function Esperar-App {
  Write-Host "Esperando a que la aplicacion responda..."
  for ($i = 0; $i -lt 90; $i++) {
    try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "$Url/api/health"; if ($r.StatusCode -eq 200) { return $true } } catch {}
    Start-Sleep -Seconds 2
  }
  return $false
}

# Anade a .env las variables nuevas que falten (instalaciones antiguas).
function Completar-Env {
  $f = Join-Path $Root ".env"
  if (-not (Test-Path $f)) { return }
  $txt = Get-Content $f -Raw
  $faltan = @()
  if ($txt -notmatch '(?m)^CLOUDFLARE_ACCOUNT_ID=') {
    $faltan += @("", "# Cloudflare Workers AI (GRATIS con cupo diario): Account ID y API Token", "CLOUDFLARE_ACCOUNT_ID=", "CLOUDFLARE_API_TOKEN=")
  }
  if ($faltan.Count) {
    $nuevo = $txt.TrimEnd() + "`n" + ($faltan -join "`n") + "`n"
    [System.IO.File]::WriteAllText($f, $nuevo, (New-Object System.Text.UTF8Encoding($false)))
  }
}
