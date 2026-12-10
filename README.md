# AI Creative Studio

Plataforma web para crear contenido visual con inteligencia artificial: generación de imágenes, editor de fotos con IA, diseñador de flyers, creación de videos, estilos artísticos, galería y proyectos, con cuentas de usuario, roles y panel de administración.

Todas las funciones de IA llaman a **APIs reales** (OpenAI, Stability AI, Replicate, Luma, Anthropic). No hay resultados simulados: si falta la clave de un proveedor, la interfaz lo indica y muestra qué variable configurar.

---

## Índice

1. [Funcionalidades](#funcionalidades)
2. [Tecnologías y arquitectura](#tecnologías-y-arquitectura)
3. [Instalación local](#instalación-local) · [Uso personal en Windows](#uso-personal-en-windows-doble-clic)
4. [Claves API](#claves-api)
5. [Ejecución y scripts](#ejecución-y-scripts)
6. [Pruebas](#pruebas)
7. [Despliegue](#despliegue)
8. [Seguridad](#seguridad)
9. [Copias de seguridad](#copias-de-seguridad)
10. [Estructura del proyecto](#estructura-del-proyecto)
11. [Añadir un proveedor de IA](#añadir-un-proveedor-de-ia)
12. [Estado y limitaciones conocidas](#estado-y-limitaciones-conocidas)

---

## Funcionalidades

| Módulo | Qué hace | Proveedores |
|---|---|---|
| **Generador de imágenes** | Texto → imagen, 1–20 imágenes por pedido (en tandas de 4), 7 formatos, prompt negativo, semilla, calidad, más de 530 estilos con buscador (tatuajes, anime, manga, videojuegos, dibujos animados, cómic, fotografía, pintura, 3D, diseño y flyers, cultural, etc.), también disponibles en flyers, videos por escenas y «cambiar estilo» del editor, hasta 20 imágenes de referencia (la IA de visión las analiza y suma sus ideas al prompt; también en fondos de flyers y video por escenas), mejora del prompt con IA | OpenAI `gpt-image-1`, Stability `stable-image-core`, Replicate `flux-schnell`, Cloudflare `flux-1-schnell` (gratis con cupo diario) |
| **Editor de imágenes** | Ajustes (brillo, contraste, saturación, tono, desenfoque, filtros), rotar/voltear, recorte con proporciones, redimensionar, capas de texto, deshacer/rehacer. Con IA: quitar fondo, inpainting con pincel, borrar objetos, buscar y reemplazar, cambiar estilo, escalar 2×, variaciones, análisis de la imagen | Stability, OpenAI, procesamiento local (escalado Lanczos), Anthropic/OpenAI para análisis |
| **Flyers** | 6 plantillas editables, 4 tamaños (post, story, carta, horizontal), colores, tipografías, logotipo, fondo generado con IA, textos redactados con IA, guardado automático, exportación PNG/PDF o a la galería | Anthropic/OpenAI (textos), cualquier proveedor de imagen (fondo) |
| **Videos** | Presentación animada de hasta 60 imágenes (transiciones, efecto Ken Burns, título) renderizada con ffmpeg; texto → video e imagen → video con IA; **video por escenas gratis** (genera de 2 a 8 escenas con el proveedor de imágenes, p. ej. Cloudflare, y las anima con zoom y transiciones, 5–30 s; no es video generado fotograma a fotograma) | Local (ffmpeg), Replicate `minimax/video-01`, Luma `ray-2`, «Video por escenas» (Cloudflare u otro proveedor de imágenes + ffmpeg) |
| **Estilos** | Biblioteca de estilos aplicables a cualquier generación; editores y administradores pueden crear/editar estilos | — |
| **Galería y proyectos** | Historial privado por usuario, búsqueda, filtros, favoritos, descarga en PNG/JPG/WEBP, análisis con IA, organización en proyectos | — |
| **Cuentas** | Registro, acceso, cierre de sesión, recuperación de contraseña por correo, perfil, cambio de contraseña, eliminación de cuenta, uso diario | — |
| **Administración** | Estadísticas, gestión de usuarios (rol, estado, cuota), proveedores (activar/desactivar, predeterminados), límites de uso, registro de auditoría y de generaciones | — |

**Roles:** `Administrador` (todo), `Editor` (estudio + gestión de estilos), `Usuario` (estudio).

## Tecnologías y arquitectura

- **Next.js 15** (App Router) + **React 19** + **TypeScript** — frontend y API en un solo proyecto.
- **Tailwind CSS 4** + **lucide-react** — interfaz.
- **PostgreSQL** (local o **Supabase**) con **Prisma** — usuarios, sesiones, archivos, trabajos, ajustes, auditoría y límites de uso.
- **sharp** (imágenes), **ffmpeg** (video), **pdf-lib** (PDF), **nodemailer** (correo), SDK oficial **@anthropic-ai/sdk**.
- Almacenamiento **local** o **compatible con S3** (AWS S3, Supabase Storage, Cloudflare R2, MinIO).

```
Navegador ──► Next.js (páginas + /api/*)
                 │  middleware: protección de rutas, CSRF
                 │  route(): validación zod, sesión, permisos, límites, errores seguros
                 ├── server/ai/registry ──► providers/{openai,stability,replicate,luma,anthropic,local}
                 ├── server/jobs/queue (PostgreSQL, FOR UPDATE SKIP LOCKED)
                 │        └── worker (embebido o proceso aparte) → reintentos con espera exponencial
                 ├── server/storage (local | S3)
                 └── PostgreSQL
```

- Las tareas largas (imágenes, ediciones con IA, videos) se encolan como **trabajos**; el navegador consulta su estado. Un trabajo fallido por error temporal (límite del proveedor, timeout, 5xx) se reintenta hasta 3 veces; los trabajos atascados por un reinicio se recuperan.
- Cada proveedor es un adaptador con la misma interfaz (`ImageProvider`, `ImageEditProvider`, `VideoProvider`, `TextProvider`). El registro elige el proveedor configurado, respetando los predeterminados y desactivados del panel de administración.

## Instalación local

### Requisitos

- Node.js **20.18+** (probado con 22)
- PostgreSQL **14+** (o un proyecto de Supabase)
- **ffmpeg** en el `PATH` (para los videos)
- Fuentes DejaVu (para exportar flyers en el servidor): `apt install fonts-dejavu-core` · en macOS ya hay fuentes equivalentes

### Pasos

```bash
npm install
```

```bash
cp .env.example .env
```

Edita `.env` y como mínimo define `DATABASE_URL`, `APP_SECRET` (genera uno con `openssl rand -hex 32`) y `SEED_ADMIN_PASSWORD`. Después crea la base de datos y el administrador:

```bash
npx prisma migrate deploy
```

```bash
npm run db:seed
```

```bash
npm run dev
```

Abre <http://localhost:3000> e inicia sesión con `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.

> Con PostgreSQL local, por ejemplo: `createuser -P studio` y `createdb -O studio ai_studio`.
> Con Supabase, usa la cadena de conexión de *Project Settings → Database* (la conexión directa, puerto 5432, para las migraciones).

## Claves API

Las claves **sólo** se leen en el servidor desde variables de entorno. Nunca se envían al navegador, no se guardan en la base de datos y se eliminan de los registros. Basta con configurar los proveedores que vayas a usar; el panel *Administración → Servicios y límites* muestra cuáles están activos.

| Variable | Proveedor | Dónde obtenerla | Habilita |
|---|---|---|---|
| `OPENAI_API_KEY` | OpenAI | <https://platform.openai.com/api-keys> | Imágenes, edición (inpainting, variaciones), textos |
| `STABILITY_API_KEY` | Stability AI | <https://platform.stability.ai/account/keys> | Imágenes, quitar fondo, inpainting, borrar, buscar/reemplazar, restyle, escalado |
| `REPLICATE_API_TOKEN` | Replicate | <https://replicate.com/account/api-tokens> | Imágenes (FLUX), videos (texto/imagen → video) |
| `LUMA_API_KEY` | Luma AI | <https://lumalabs.ai/dream-machine/api/keys> | Videos (texto/imagen → video) |
| `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN` | Cloudflare Workers AI (**cupo gratis diario**) | <https://dash.cloudflare.com/profile/api-tokens> (plantilla «Workers AI») | Imágenes (FLUX schnell), relleno con IA (inpainting), textos (Llama) y análisis de imágenes |
| `ANTHROPIC_API_KEY` | Anthropic | <https://platform.claude.com/settings/keys> | Mejora de prompts, análisis de imágenes, textos de flyers |

Sin ninguna clave siguen funcionando: cuentas, galería, editor manual, escalado local, flyers (sin IA), presentaciones en video y administración.

Notas:
- **OpenAI `gpt-image-1`** puede requerir verificar la organización en la consola de OpenAI.
- **Luma imagen → video** descarga la imagen desde una URL firmada de la app, así que `APP_URL` debe ser accesible públicamente.
- **Correo**: configura `SMTP_*` para la recuperación de contraseñas. En desarrollo, sin SMTP, el enlace se imprime en la consola del servidor; en producción sin SMTP no se envía el correo y se registra un error (la respuesta al usuario no cambia, para no revelar qué correos existen).
- Los modelos se pueden cambiar con `OPENAI_IMAGE_MODEL`, `OPENAI_TEXT_MODEL`, `REPLICATE_IMAGE_MODEL`, `REPLICATE_VIDEO_MODEL`, `LUMA_VIDEO_MODEL` y `ANTHROPIC_MODEL`.

## Uso personal en Windows (doble clic)

Para usar la aplicación sólo en tu ordenador, sin servidor:

1. En GitHub pulsa **Code → Download ZIP** y descomprímelo en una ruta corta, por ejemplo `C:\AICreativeStudio`.
2. Abre **`Iniciar AI Creative Studio.bat`**. La primera vez te pide un correo y una contraseña para tu cuenta y, opcionalmente, la clave de OpenAI; después prepara todo (5–20 minutos, según la conexión) y abre <http://localhost:3000>.
3. Las siguientes veces, el mismo archivo la arranca en segundos.

El instalador funciona de dos formas:
- **Con Docker Desktop**, si está instalado.
- **Sin Docker (modo portátil)**, si no lo está: descarga Node.js, PostgreSQL y ffmpeg dentro de la carpeta `tools` (unos 600 MB) y guarda tus datos en `datos`. No instala nada en Windows ni pide permisos de administrador. Las descargas de Node.js y ffmpeg se comprueban con su suma SHA-256. Si PostgreSQL pide *Microsoft Visual C++ Redistributable*, el instalador abre su descarga.

Otros archivos:
- **`Configurar claves.bat`**: abre la configuración en el Bloc de notas para añadir o cambiar claves de IA, y reinicia la aplicación.
- **`Detener AI Creative Studio.bat`**: la apaga. Tus imágenes y datos se conservan.
- **`Actualizar AI Creative Studio.bat`**: descarga la última versión desde GitHub, la instala conservando tus datos y vuelve a arrancar (recompila si el código cambió).

**IA gratis con Cloudflare Workers AI:** crea una cuenta gratuita en <https://dash.cloudflare.com/sign-up>, copia tu *Account ID* (aparece en la página de Workers AI del panel) y crea un token en <https://dash.cloudflare.com/profile/api-tokens> con la plantilla «Workers AI». Pégalos con `Configurar claves.bat` en `CLOUDFLARE_ACCOUNT_ID=` y `CLOUDFLARE_API_TOKEN=`. FLUX schnell genera imágenes cuadradas; para otros formatos se recorta el centro.

La aplicación sólo es accesible desde ese ordenador (`127.0.0.1`). Si Windows muestra «Windows protegió su PC», pulsa *Más información → Ejecutar de todas formas* (aparece con cualquier archivo descargado de internet). Para copias de seguridad en modo portátil, apaga la aplicación y copia la carpeta `datos` y el archivo `.env`.

## Ejecución y scripts

| Comando | Descripción |
|---|---|
| `npm run dev` | Servidor de desarrollo (el worker de trabajos arranca embebido) |
| `npm run build` / `npm start` | Compilación y servidor de producción |
| `npm run worker` | Worker en proceso aparte (con `WORKER_MODE=external`) |
| `npm run db:migrate` | Crear una migración nueva (desarrollo) |
| `npm run db:deploy` | Aplicar migraciones (producción) |
| `npm run db:seed` | Crear el administrador y los estilos (idempotente) |
| `npm run typecheck` / `npm run lint` | Comprobaciones estáticas |
| `npm test` | Pruebas unitarias |
| `npm run test:e2e` | Pruebas end-to-end en navegador |
| `npm run backup` | Copia de seguridad de la base de datos y los archivos |
| `npm run mock:ai` | Servidor simulado de proveedores (sólo para pruebas) |

## Pruebas

**Unitarias** (`npm test`, Vitest): validación de archivos por firma binaria, re-codificación de imágenes, redacción de datos sensibles en registros, roles y permisos, política de contraseñas, URLs firmadas, renderizado y ajuste de texto de flyers, argumentos de ffmpeg, espera exponencial, y los **adaptadores de proveedores** (formato de peticiones, autenticación, sondeo, errores de política de contenido) contra un servidor HTTP simulado.

**End-to-end** (`npm run test:e2e`, Playwright) sobre la compilación de producción, con una base de datos de pruebas y el servidor simulado de IA:

```bash
createdb -O studio ai_studio_test
```

```bash
npm run build && npm run test:e2e
```

La base de datos de pruebas se configura con `E2E_DATABASE_URL` (por defecto `postgresql://studio:studio_dev_pw@localhost:5432/ai_studio_test`; su nombre debe contener `test`). Cubre: registro, acceso, cierre de sesión, contraseñas débiles, protección de rutas, CSRF, acceso denegado al panel para usuarios normales, subida y rechazo de archivos falsos, generación y descarga (PNG/JPG), errores de política de contenido, mejora de prompts, editor (rotar, deshacer/rehacer, guardar, quitar fondo con IA, análisis), flyers (plantilla, PNG, PDF, galería), presentaciones en video, texto → video, proyectos, perfil, aislamiento de archivos entre usuarios, administración y diseño móvil.

> El servidor simulado (`tests/mock-ai-server.ts`) sólo se usa en pruebas, apuntando las variables `*_BASE_URL` a él. La aplicación nunca lo usa por sí misma.

## Despliegue

### Opción A — Docker Compose (recomendada, VPS)

Incluye PostgreSQL, migraciones automáticas, la aplicación y **Caddy** como proxy inverso con HTTPS automático.

```bash
cp .env.example .env
```

En `.env` define `APP_URL=https://tu-dominio`, `SITE_ADDRESS=tu-dominio`, `APP_SECRET`, `POSTGRES_PASSWORD`, `SEED_ADMIN_*`, `SMTP_*` y las claves de IA. Después:

```bash
docker compose up -d --build
```

Los datos persisten en los volúmenes `pgdata` (base de datos) y `storage` (archivos). La imagen incluye ffmpeg y fuentes, se ejecuta como usuario sin privilegios y tiene *healthcheck* (`/api/health`).

Si Docker Hub limita las descargas, puedes usar otro registro para la imagen base: `docker compose build --build-arg NODE_IMAGE=mirror.gcr.io/library/node:22-bookworm-slim`.

### Opción B — VPS sin Docker

```bash
npm ci && npm run build && npm run db:deploy && npm run db:seed
```

```bash
NODE_ENV=production npm start
```

Ejecútalo con systemd o pm2 detrás de nginx/Caddy con HTTPS. En nginx, reenvía la IP real con `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` y aumenta `client_max_body_size` (p. ej. `120m`).

### Opción C — Vercel + Supabase

Es posible, con estas condiciones:
- **Base de datos**: Supabase. Usa la cadena con *connection pooling* (puerto 6543, `?pgbouncer=true`) en `DATABASE_URL` y aplica las migraciones con la conexión directa.
- **Archivos**: `STORAGE_DRIVER=s3` con Supabase Storage (endpoint S3 de *Storage → Settings*) o R2/S3. El disco de Vercel no es persistente.
- **Worker**: las funciones serverless no mantienen procesos en segundo plano, así que el worker embebido no sirve. Usa `WORKER_MODE=external` y ejecuta `npm run worker` en un servidor aparte (VPS, Railway, Fly.io) con las mismas variables de entorno.
- **ffmpeg**: las presentaciones en video se renderizan en el worker, que debe tener ffmpeg instalado.

### Lista de comprobación de producción

- `APP_SECRET` aleatorio y largo; `APP_URL` con `https://`.
- SMTP configurado.
- La app detrás de un proxy inverso que fije la IP real del cliente (ver [Seguridad](#seguridad)).
- Copias de seguridad programadas (`npm run backup` en cron) o versionado del bucket S3.
- Cuotas y límites revisados en *Administración → Servicios y límites*.

## Seguridad

- **Credenciales**: claves sólo en variables de entorno del servidor (`src/server/env.ts`, validadas con zod); nunca llegan al cliente ni a la base de datos.
- **Contraseñas**: bcrypt (coste 12), política mínima (10 caracteres, mayúsculas, minúsculas y números), comparación en tiempo constante incluso si el usuario no existe.
- **Sesiones**: token aleatorio de 256 bits en cookie `httpOnly`, `SameSite=Lax`, `Secure` en producción; en la base de datos sólo se guarda su hash SHA-256. Revocación al cambiar la contraseña o al suspender la cuenta.
- **CSRF**: el middleware rechaza peticiones de modificación de otro origen.
- **Autorización**: permisos por rol en servidor (`requirePermission`), cada archivo, proyecto, flyer y trabajo se consulta filtrando por su propietario; los IDs ajenos responden 404. Protección contra dejar el sistema sin administradores.
- **Archivos**: tipo detectado por firma binaria (no por extensión ni por la cabecera del cliente), límite de tamaño y de megapíxeles, re-codificación con sharp (elimina metadatos y contenido incrustado), SVG no admitido. Los archivos se sirven con `Content-Security-Policy: sandbox` y `nosniff`; las rutas de almacenamiento están protegidas contra *path traversal*.
- **Límites de uso**: cuotas diarias por rol (o por usuario), generaciones por minuto, límites de intentos de acceso por IP y por cuenta, de registros, de recuperaciones y de subidas.
- **IP del cliente**: los límites por IP usan `X-Forwarded-For` según `TRUSTED_PROXY_HOPS`. En producción la app debe estar detrás de un proxy (Caddy en `docker-compose.yml`, o nginx) que fije esa cabecera; expuesta directamente a Internet, un cliente podría falsearla y eludir los límites por IP (los límites por cuenta y por usuario siguen aplicándose).
- **Registros**: el logger elimina claves, tokens, cookies y contraseñas y enmascara correos. Los errores internos devuelven mensajes genéricos al cliente.
- **Cabeceras**: `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- **Enlaces de archivos para proveedores**: URLs firmadas con HMAC y caducidad.

## Copias de seguridad

```bash
npm run backup
```

Crea `backups/<fecha>/` con `db.dump` (pg_dump) y `storage.tar.gz` (si el almacenamiento es local) y sus sumas SHA-256; conserva las últimas 7 copias (`BACKUP_KEEP`). Requiere `pg_dump` de la misma versión mayor que el servidor. Para restaurar:

```bash
pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" backups/<fecha>/db.dump
```

```bash
tar -xzf backups/<fecha>/storage.tar.gz -C ./storage
```

Con Docker Compose:

```bash
docker compose exec -T db pg_dump -U studio -Fc ai_studio > backup.dump
```

## Estructura del proyecto

```
prisma/                 esquema, migraciones y seed
src/
  app/                  páginas (App Router) y API (app/api/**/route.ts)
    (auth)/             acceso, registro, recuperación
    studio/             estudio: generar, editor, flyers, videos, estilos, galería, proyectos, perfil, admin
  components/           UI reutilizable y vistas por módulo (ui, layout, studio, editor, flyer, admin)
  lib/                  código compartido cliente/servidor (roles, constantes, flyers, cliente API, hooks)
  server/               sólo servidor
    ai/                 registro de proveedores, adaptadores, errores, prompts
    auth/               contraseñas y sesiones
    files/              validación de archivos y procesamiento multimedia
    jobs/               cola, worker y manejadores
    storage/            almacenamiento local / S3
  middleware.ts         protección de rutas y CSRF
  instrumentation.ts    arranque del worker embebido
scripts/                worker externo y copias de seguridad
tests/                  unitarias (Vitest), e2e (Playwright) y servidor simulado de IA
deploy/Caddyfile        proxy HTTPS para docker-compose
```

## Añadir un proveedor de IA

1. Crea `src/server/ai/providers/<nombre>.ts` exportando un `ProviderDefinition` con las capacidades que soporte (`image`, `imageEdit`, `video`, `text`). Usa `providerFetch` para obtener timeouts y traducción de errores HTTP a `AIError` (los errores con `retryable: true` se reintentan automáticamente).
2. Regístralo en `PROVIDERS` y, si procede, en `PREFERRED_ORDER` de `src/server/ai/registry.ts`.
3. Añade sus variables a `src/server/env.ts` y `.env.example`.

La interfaz, el panel de administración y la cola de trabajos lo detectan automáticamente.

## Estado y limitaciones conocidas

**Verificado**:
- Compilación de producción, comprobación de tipos y lint sin errores.
- 25 pruebas unitarias y 19 pruebas end-to-end en navegador (escritorio y móvil) superadas.
- Imagen Docker construida y ejecutada: migraciones, seed, worker, presentaciones en video con ffmpeg y exportación de flyers con fuentes dentro del contenedor.
- Copia de seguridad y restauración de la base de datos.

**No verificado con servicios reales**: los adaptadores de OpenAI, Stability, Replicate, Anthropic y Cloudflare (sus formatos se tomaron de los tipos oficiales de `@cloudflare/workers-types`) se han probado contra un servidor que reproduce sus formatos de petición y respuesta, no contra las APIs reales (no había claves disponibles durante el desarrollo). Luma no tiene prueba automatizada. Antes de usarlo en producción, haz una generación de prueba con cada proveedor que configures. Si algún proveedor cambia su API, el error aparecerá en *Administración → Registros*.

**Limitaciones**:
- Los videos con IA dependen de la duración y de los formatos que admita cada modelo; Luma imagen → video necesita una `APP_URL` pública.
- Las imágenes subidas admiten hasta 40 megapíxeles. El editor manual trabaja en el navegador, así que las imágenes muy grandes pueden ir lentas en equipos modestos.
- La cola de trabajos usa PostgreSQL. Es suficiente para un despliegue mediano; para un volumen muy alto conviene ejecutar varios workers externos.
