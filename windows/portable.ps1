# Modo portatil (sin Docker): Node.js, PostgreSQL y ffmpeg se descargan dentro de
# la carpeta "tools" y los datos se guardan en "datos". No instala nada en Windows
# ni necesita permisos de administrador.
$Tools = Join-Path $Root "tools"
$Datos = Join-Path $Root "datos"
$PgData = Join-Path $Datos "postgres"
$PgPort = 5433
$PgUrls = @(
  "https://get.enterprisedb.com/postgresql/postgresql-16.6-1-windows-x64-binaries.zip",
  "https://get.enterprisedb.com/postgresql/postgresql-16.4-1-windows-x64-binaries.zip",
  "https://get.enterprisedb.com/postgresql/postgresql-16.3-1-windows-x64-binaries.zip"
)
$FfmpegZip = "ffmpeg-master-latest-win64-gpl.zip"
$FfmpegBase = "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest"

function Usar-Herramientas {
  $env:Path = "$Tools\node;$Tools\pgsql\bin;$Tools\ffmpeg\bin;" + $env:Path
}

function Descargar($url, $dest) {
  & curl.exe -L --fail --retry 3 -o $dest $url
  return ($LASTEXITCODE -eq 0 -and (Test-Path $dest))
}

function Hash-Ok($file, $sumsText, $name) {
  $line = ($sumsText -split "`n") | Where-Object { $_ -match ([regex]::Escape($name) + '\s*$') } | Select-Object -First 1
  if (-not $line) { return $false }
  $esperado = ($line -split '\s+')[0].ToLower()
  return ((Get-FileHash -Algorithm SHA256 $file).Hash.ToLower() -eq $esperado)
}

function Instalar-Herramientas {
  New-Item -ItemType Directory -Force -Path $Tools | Out-Null
  $tmp = Join-Path $Tools "_descargas"
  New-Item -ItemType Directory -Force -Path $tmp | Out-Null

  if (-not (Test-Path "$Tools\node\node.exe")) {
    Write-Host "Descargando Node.js..." -ForegroundColor Cyan
    $sums = (& curl.exe -sL --fail "https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt") -join "`n"
    $name = (($sums -split "`n") | Where-Object { $_ -match 'node-v[\d.]+-win-x64\.zip$' } | Select-Object -First 1) -split '\s+' | Select-Object -Last 1
    if (-not $name) { Fallo "No se pudo consultar la version de Node.js. Revisa tu conexion a internet." }
    $zip = Join-Path $tmp $name
    if (-not (Descargar "https://nodejs.org/dist/latest-v22.x/$name" $zip)) { Fallo "No se pudo descargar Node.js." }
    if (-not (Hash-Ok $zip $sums $name)) { Fallo "La descarga de Node.js esta danada (suma SHA-256 incorrecta). Vuelve a intentarlo." }
    & tar.exe -xf $zip -C $Tools
    Rename-Item (Join-Path $Tools ($name -replace '\.zip$', '')) "node"
  }

  if (-not (Test-Path "$Tools\pgsql\bin\initdb.exe")) {
    Write-Host "Descargando PostgreSQL (unos 300 MB)..." -ForegroundColor Cyan
    $zip = Join-Path $tmp "postgresql.zip"
    $ok = $false
    foreach ($u in $PgUrls) { if (Descargar $u $zip) { $ok = $true; break } }
    if (-not $ok) { Fallo "No se pudo descargar PostgreSQL." }
    & tar.exe -xf $zip -C $Tools --exclude "pgsql/pgAdmin 4" --exclude "pgsql/doc" --exclude "pgsql/StackBuilder" --exclude "pgsql/symbols"
    if (-not (Test-Path "$Tools\pgsql\bin\initdb.exe")) { Fallo "No se pudo descomprimir PostgreSQL." }
  }

  if (-not (Test-Path "$Tools\ffmpeg\bin\ffmpeg.exe")) {
    Write-Host "Descargando ffmpeg (para los videos)..." -ForegroundColor Cyan
    $zip = Join-Path $tmp $FfmpegZip
    if (-not (Descargar "$FfmpegBase/$FfmpegZip" $zip)) { Fallo "No se pudo descargar ffmpeg." }
    $sums = (& curl.exe -sL --fail "$FfmpegBase/checksums.sha256") -join "`n"
    if ($sums -and -not (Hash-Ok $zip $sums $FfmpegZip)) { Fallo "La descarga de ffmpeg esta danada (suma SHA-256 incorrecta). Vuelve a intentarlo." }
    & tar.exe -xf $zip -C $Tools
    Rename-Item (Join-Path $Tools ($FfmpegZip -replace '\.zip$', '')) "ffmpeg"
  }
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}

function Pg-Arrancar {
  $env:PGPASSWORD = $script:PgPass
  & pg_ctl.exe -D $PgData status *> $null
  if ($LASTEXITCODE -ne 0) {
    # En una ventana oculta aparte, para que PostgreSQL siga en marcha al cerrar esta ventana.
    $pgArgs = "-D `"$PgData`" -l `"$(Join-Path $Datos 'postgres.log')`" -o `"-p $PgPort -c listen_addresses=127.0.0.1 -c timezone=UTC`" -w start"
    $p = Start-Process -FilePath "$Tools\pgsql\bin\pg_ctl.exe" -ArgumentList $pgArgs -WindowStyle Hidden -PassThru
    # WaitForExit espera solo a pg_ctl (Start-Process -Wait esperaria tambien a PostgreSQL)
    [void]$p.WaitForExit(120000)
    & pg_ctl.exe -D $PgData status *> $null
    if ($LASTEXITCODE -ne 0) { Fallo "PostgreSQL no arranco. Mira el archivo datos\postgres.log" }
  }
}

function Iniciar-Portable {
  Write-Host "Modo sin Docker." -ForegroundColor Cyan
  Instalar-Herramientas
  Usar-Herramientas
  & initdb.exe --version *> $null
  if ($LASTEXITCODE -ne 0) {
    Write-Host "PostgreSQL necesita 'Microsoft Visual C++ Redistributable'. Se abrira la descarga: instalalo y vuelve a abrir este archivo." -ForegroundColor Yellow
    Start-Process "https://aka.ms/vs/17/release/vc_redist.x64.exe"
    Pausa "Pulsa Enter para cerrar"; exit 1
  }
  New-Item -ItemType Directory -Force -Path $Datos | Out-Null

  # Configuracion y base de datos (primera vez)
  if (-not (Test-Path ".env")) {
    $script:PgPass = Aleatorio 16
    Crear-Env @(
      "DATABASE_URL=postgresql://studio:$($script:PgPass)@127.0.0.1:$PgPort/ai_studio",
      "STORAGE_DIR=./datos/archivos",
      "NEXT_TELEMETRY_DISABLED=1"
    )
  }
  $dbLine = Get-Content ".env" | Where-Object { $_ -like "DATABASE_URL=*" } | Select-Object -First 1
  if ($dbLine -notmatch 'studio:([0-9a-f]+)@') { Fallo "DATABASE_URL no es valido en .env" }
  $script:PgPass = $Matches[1]

  if (-not (Test-Path (Join-Path $PgData "PG_VERSION"))) {
    Write-Host "Creando la base de datos..." -ForegroundColor Cyan
    $pw = Join-Path $Datos "pw.tmp"
    Guardar-Texto $pw @($script:PgPass)
    & initdb.exe -D $PgData -U studio --pwfile=$pw -A scram-sha-256 -E UTF8 --no-locale | Out-Null
    $code = $LASTEXITCODE
    Remove-Item $pw -Force
    if ($code -ne 0) { Fallo "No se pudo crear la base de datos (initdb)." }
  }
  Pg-Arrancar
  $existe = & psql.exe -h 127.0.0.1 -p $PgPort -U studio -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='ai_studio'"
  if ("$existe".Trim() -ne "1") {
    & createdb.exe -h 127.0.0.1 -p $PgPort -U studio ai_studio
    if ($LASTEXITCODE -ne 0) { Fallo "No se pudo crear la base de datos ai_studio." }
  }

  # Dependencias y compilacion: npm ci si cambia package-lock.json; compilar si cambia el codigo
  $hashLock = (Get-FileHash -Algorithm SHA256 "package-lock.json").Hash
  $firma = Firma-Codigo
  $marca = Join-Path $Datos "compilado.txt"
  $previo = if (Test-Path $marca) { @(Get-Content $marca) } else { @("", "") }
  $necesitaDeps = (-not (Test-Path "node_modules\next\package.json")) -or (-not (Test-Path "node_modules\.prisma\client")) -or ($previo[0] -ne $hashLock)
  $necesitaBuild = $necesitaDeps -or (-not (Test-Path ".next\BUILD_ID")) -or ($previo.Count -lt 2) -or ($previo[1] -ne $firma)
  if ($necesitaBuild) {
    Parar-App
    if ($necesitaDeps) {
      Write-Host "Instalando dependencias. La PRIMERA vez tarda varios minutos..." -ForegroundColor Cyan
      & npm.cmd ci --no-audit --no-fund
      if ($LASTEXITCODE -ne 0) {
        # Suele ser un archivo bloqueado un momento (antivirus o un proceso que tardo en cerrar): reintentar.
        Write-Host "Reintentando en 10 segundos..." -ForegroundColor Yellow
        Parar-App
        Start-Sleep -Seconds 10
        & npm.cmd ci --no-audit --no-fund
      }
      if ($LASTEXITCODE -ne 0) { Mostrar-Node; Fallo "Fallo 'npm ci': un archivo de node_modules esta bloqueado. Reinicia el ordenador y vuelve a abrir este archivo." }
    }
    Write-Host "Compilando la aplicacion (2-5 minutos)..." -ForegroundColor Cyan
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { Fallo "Fallo la compilacion." }
    Guardar-Texto $marca @($hashLock, $firma)
  }

  & npx.cmd prisma migrate deploy
  if ($LASTEXITCODE -ne 0) { Fallo "No se pudieron aplicar las migraciones de la base de datos." }
  & npx.cmd prisma db seed
  if ($LASTEXITCODE -ne 0) { Fallo "No se pudo crear la cuenta inicial." }

  # Arrancar el servidor en segundo plano, sin ventana (sigue funcionando al cerrar esta ventana)
  $vivo = $false
  try { $vivo = ((Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "$Url/api/health").StatusCode -eq 200) } catch {}
  if (-not $vivo) {
    $env:NODE_ENV = "production"
    $cmd = "/c `"`"$Tools\node\node.exe`" node_modules\next\dist\bin\next start -p 3000 -H 127.0.0.1 > datos\app.log 2>&1`""
    Start-Process -FilePath "cmd.exe" -ArgumentList $cmd -WorkingDirectory $Root -WindowStyle Hidden
  }
}

# Huella del codigo fuente: si cambia (al actualizar), se vuelve a compilar.
function Firma-Codigo {
  $files = @(Get-ChildItem -Path "src", "prisma", "public" -Recurse -File) + @(Get-Item "package.json", "next.config.ts") | Sort-Object FullName
  $sb = New-Object System.Text.StringBuilder
  foreach ($f in $files) { [void]$sb.Append($f.FullName.Substring($Root.Length)).Append(":").Append((Get-FileHash -Algorithm SHA256 $f.FullName).Hash).Append(";") }
  $sha = [System.Security.Cryptography.SHA256]::Create()
  return ([System.BitConverter]::ToString($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($sb.ToString()))) -replace "-", "")
}

# Ids de los procesos node.exe de esta app (servidor y restos que bloqueen node_modules).
# Usa dos metodos (Get-Process y CIM) porque en algunos equipos uno de ellos no da la ruta.
function Procesos-App {
  $raiz = $Root.TrimEnd('\')
  $ids = @()
  Get-Process -Name node -ErrorAction SilentlyContinue | ForEach-Object {
    if ($_.Path -and $_.Path.StartsWith($raiz, [System.StringComparison]::OrdinalIgnoreCase)) { $ids += $_.Id }
  }
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | ForEach-Object {
    $enRaiz = ($_.ExecutablePath -and $_.ExecutablePath.StartsWith($raiz, [System.StringComparison]::OrdinalIgnoreCase)) -or
              ($_.CommandLine -and $_.CommandLine.IndexOf($raiz, [System.StringComparison]::OrdinalIgnoreCase) -ge 0)
    if ($enRaiz) { $ids += [int]$_.ProcessId }
  }
  return @($ids | Select-Object -Unique)
}

function Parar-App {
  foreach ($id in (Procesos-App)) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 2
}

# Para el diagnostico: lista todos los node.exe que siguen abiertos.
function Mostrar-Node {
  $p = @(Get-Process -Name node -ErrorAction SilentlyContinue)
  if ($p.Count) {
    Write-Host "Procesos node.exe abiertos:" -ForegroundColor Yellow
    $p | ForEach-Object { Write-Host ("  PID {0}  {1}" -f $_.Id, $_.Path) }
  } else { Write-Host "No hay procesos node.exe abiertos (el bloqueo lo tiene otro programa, p. ej. el antivirus)." -ForegroundColor Yellow }
}

function Detener-Portable {
  Usar-Herramientas
  Parar-App
  if (Test-Path (Join-Path $PgData "PG_VERSION")) { & pg_ctl.exe -D $PgData -m fast stop *> $null }
}
