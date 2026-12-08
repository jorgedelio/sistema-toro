# Sistema Toro

ERP + CRM + reportería en español de **Toro Content Factory**: clientes, proyectos, finanzas con lógica fiscal de Guatemala, pipeline de ventas, cotizaciones, producción, pautas y agentes de IA. Producción: **https://dash.torocontentfactory.com**.

**Stack:** React 18 + Vite + Tailwind · Node.js 20 + Express · PostgreSQL + Prisma · Claude API · Resend · Cloudflare R2

La arquitectura es multiempresa (permisos y reportes por empresa, consolidado en GTQ); hoy hay una sola empresa, Toro Content Factory, en GTQ.

## Requisitos

- Node.js ≥ 20 y PostgreSQL ≥ 14 (en macOS: `brew install node postgresql@16 && brew services start postgresql@16`)

## Puesta en marcha local

```bash
# 1. Base de datos
createdb sistema_toro

# 2. Variables de entorno
cp .env.example server/.env     # completar DATABASE_URL, JWT_SECRET, SEED_ADMIN_PASSWORD y (opcional) el resto

# 3. Dependencias
npm install
npm run build --workspace=server   # prisma generate (por si npm bloqueó los scripts de instalación)

# 4. Migraciones (base nueva: el primer comando va UNA sola vez, ver "Migraciones" abajo)
cd server
npx prisma migrate resolve --applied 20260617170628_pauta_quitar_precios_con_iva
npx prisma migrate deploy
cd ..

# 5. Datos iniciales y arranque (API en :4000, web en :5173)
npm run db:seed
npm run dev
```

**Usuario inicial:** `hola@torocontentfactory.com` con la contraseña que pusiste en `SEED_ADMIN_PASSWORD` (cámbiala luego en Configuración → Usuarios).

El seed crea la empresa "Toro Content Factory" (GTQ, datos fiscales vacíos para completar en Empresas), la configuración base (tipo de cambio Q7.80, umbral de caja Q25,000) y el admin. Es idempotente: correrlo de nuevo no duplica ni pisa nada. Sin `SEED_ADMIN_PASSWORD` falla con un mensaje claro.

```bash
npm test          # tests del server (lógica fiscal, automatizaciones, permisos, MCP)
npm run build     # prisma generate + build de producción del frontend (client/dist)
```

### Migraciones

- **No usar `prisma migrate dev`** (ni `npm run db:migrate`, que lo invoca): tiene un bug de ordenamiento en este repo. Las migraciones nuevas se escriben a mano; el patrón está en `CLAUDE.md`.
- **No modificar ni borrar migraciones existentes.**
- **Base nueva:** la migración heredada `20260617170628_pauta_quitar_precios_con_iva` borra una columna que todavía no existe (la crea una migración posterior), así que `migrate deploy` falla en una base vacía. Antes del **primer** `migrate deploy` hay que marcarla como aplicada:
  ```bash
  npx prisma migrate resolve --applied 20260617170628_pauta_quitar_precios_con_iva
  ```
  La migración `20260801120000_toro_base` termina de limpiar esa columna. Si el primer deploy ya falló por esto, el mismo comando lo destraba: córrelo y vuelve a desplegar.

## Módulos

| Módulo | Dónde |
|---|---|
| **1 — Núcleo ERP** | Empresas, Clientes (ficha con historial y valor acumulado), Proyectos (plan de pagos por cuotas), Facturas (calendario, vencidas), Costos (directos/fijos), Equipo |
| **2 — Producción** | Kanban de etapas, calendario de entregas, capacidad operativa, plantillas de N unidades |
| **3 — Reportería** | Dashboard (KPIs + alertas), trayectoria mensual recurrente vs. proyecto, flujo de caja, utilidad por proyecto, IVA/ISR por período |
| **4 — Agentes IA** | Asistente de cotizaciones, BI conversacional, prospección de clientes dormidos (requiere `ANTHROPIC_API_KEY`) |
| **5 — CRM** | Contactos, pipeline kanban con automatizaciones, constructor de cotizaciones, plantillas de PDF, conversión a proyecto |
| **6 — Marketing** | Pautas, campañas y gráficas (con export a PDF) |
| **Sistema** | Configuración (usuarios, logos, notificaciones, automatizaciones, backups, API keys MCP), Papelera, bitácora de actividad |

## Lógica fiscal (Guatemala)

El precio de venta **incluye IVA**:
`Base = Precio ÷ 1.12` · `IVA = Precio × 12 ÷ 112` · `ISR = Base × 5%` · `Utilidad = Precio − costos directos − IVA − ISR`

Implementada una sola vez en `server/src/services/fiscal.js` (espejo en `client/src/utils/fiscal.js`), con tests en `server/src/tests/fiscal.test.js`. Zona horaria de referencia: UTC-6.

## Roles y permisos

- **Administrador**: todo, incluida configuración y usuarios. Nunca restringible.
- **Editor**: opera todos los módulos, sin administración.
- **Lector**: solo consulta (la API bloquea cualquier escritura).

Encima de los roles hay **permisos granulares por usuario** (detrás del flag `PERMISOS_GRANULARES_ENABLED`, apagado por defecto): acceso recortado por empresa (row-level), restricción de visibilidad financiera (los montos no salen del server) y capacidades por objeto según una matriz en código. Se administran en Configuración → Usuarios. Detalle técnico en `CLAUDE.md`.

## Despliegue en producción

Infraestructura: **Railway** (PostgreSQL + API), **Cloudflare Pages** (frontend), **Cloudflare R2** (archivos y backups), **Resend** (correo). Todo con cuentas y recursos propios de Toro.

### 1. Correo (Resend)

1. Agregar el dominio `torocontentfactory.com` en Resend y crear en el DNS los registros que indica (SPF/DKIM). Esperar a que quede verificado.
2. Crear una API key → `RESEND_API_KEY`.
3. Todo sale de `Sistema Toro <hola@torocontentfactory.com>` (valor por defecto de `SMTP_FROM` y `SMTP_FROM_ADMIN`).

### 2. Archivos y backups (Cloudflare R2)

1. Crear el bucket `sistema-toro`.
2. Crear un token de API de R2 con lectura/escritura sobre ese bucket → `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.
3. `R2_BUCKET_NAME=sistema-toro` (el código no tiene valor por defecto). `R2_PUBLIC_URL` es opcional (dominio público del bucket).

### 3. Base de datos y API (Railway)

1. Crear un proyecto con un servicio **PostgreSQL** y un servicio desde este repositorio (raíz del repo, Node 20).
   - Build: `npm run build --workspace=server` (prisma generate)
   - Start: `npm start --workspace=server` (corre `prisma migrate deploy` y luego el API)
2. Variables del servicio API:

   | Variable | Valor |
   |---|---|
   | `DATABASE_URL` | referencia a la base de Railway |
   | `JWT_SECRET` | cadena larga y aleatoria (`openssl rand -hex 48`) |
   | `DASHBOARD_URL` | `https://dash.torocontentfactory.com` |
   | `RESEND_API_KEY` | de Resend |
   | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | de R2 |
   | `ANTHROPIC_API_KEY` | opcional (módulo de IA) |
   | `RAILWAY_TOKEN`, `RAILWAY_PROJECT_ID` | opcional (verificación de backups) |
   | `PERMISOS_GRANULARES_ENABLED`, `AUTOMATIZACIONES_BARRIDO_EMAIL_ENABLED` | `false` (encender con `true` tras validar) |

   `PORT` lo inyecta Railway. Los orígenes CORS de producción ya están en el código; `CORS_ORIGINS` solo hace falta para orígenes adicionales.
3. **Antes del primer deploy**, desde tu máquina y apuntando a la base nueva con su URL pública de conexión de Railway (una variable definida en la línea de comandos tiene prioridad sobre `server/.env`):
   ```bash
   cd server
   DATABASE_URL="<url-publica-de-railway>" npx prisma migrate resolve --applied 20260617170628_pauta_quitar_precios_con_iva
   ```
4. Desplegar. El `start` aplica las migraciones.
5. Sembrar una sola vez, también contra la base de producción (desde `server/`):
   ```bash
   DATABASE_URL="<url-publica-de-railway>" SEED_ADMIN_PASSWORD="…" npm run db:seed
   ```
   `SEED_ADMIN_PASSWORD` no se deja configurada en Railway.
6. Dar un dominio público al servicio API (el de Railway o uno propio); su URL + `/api` es la que usa el frontend. Comprobar con `GET <api>/api/salud` → `{"ok":true}`.

### 4. Frontend (Cloudflare Pages)

1. Crear el proyecto `sistema-toro` conectado a este repositorio (queda en `https://sistema-toro.pages.dev`).
   - Build: `npm run build --workspace=client`
   - Output: `client/dist`
   - Variables: `VITE_API_URL=https://<dominio-del-api>/api` y `NODE_VERSION=20`
2. Agregar el dominio personalizado `dash.torocontentfactory.com`.
3. Las rutas del SPA (`/proyectos/5`, etc.) funcionan sin configuración extra: Pages sirve `index.html` cuando no hay un `404.html`.

La URL del backend **solo** sale de `VITE_API_URL`; no hay ninguna escrita en el código.

### 5. Primeros pasos en el sistema

1. Entrar con `hola@torocontentfactory.com` y cambiar la contraseña.
2. Empresas → completar NIT, régimen y dirección de Toro Content Factory.
3. Configuración → subir los logos (versión clara y oscura), revisar tipo de cambio, umbral de caja y correo de notificaciones, y enviar un correo de prueba.
4. Usuarios y, si hace falta, API keys del MCP (`POST /mcp`, token `mcp_…` visible una sola vez).

HTTPS es obligatorio en producción (el token JWT viaja en cabeceras). El backup nocturno a R2 corre a las 02:00 GT desde el propio API.

## Supuestos y decisiones de diseño

1. **Tipo de cambio único y global** (configurable, default Q7.80/USD). Los consolidados convierten USD→GTQ con el valor vigente; no se guarda histórico por transacción.
2. **Recurrentes**: el "valor" de un proyecto recurrente es su mensualidad. Las cuotas mensuales se autogeneran (mes actual + 2) y los reportes proyectan el recurrente hasta diciembre o su fecha de fin.
3. **Caja disponible** = pagos recibidos − IVA/ISR de lo cobrado − costos acumulados (mensuales × meses transcurridos, anuales × años). No hay conexión bancaria. **Meses de colchón** = caja ÷ costos fijos mensuales equivalentes.
4. **Overhead por proyecto** = costos fijos del año prorrateados según el peso del ingreso del proyecto en el ingreso total del año.
5. **Impuestos por período** con criterio de lo percibido (cuotas pagadas por fecha de pago), régimen opcional simplificado con ISR 5 %.
6. **KPIs comerciales**: propuestas = cotizaciones no-borrador del año; reuniones = oportunidades que pasaron de "Contacto establecido"; conversión = ganadas ÷ (ganadas + perdidas).
7. **Proyecto autogenerado al ganar**: si hay cotización vinculada se acepta y usa su total; el plan de pagos por defecto es 50 % a 7 días y 50 % a 37 días (editable); fecha de fin por defecto a 90 días si no hay estimada. Los recurrentes nacen sin fecha de fin.
8. **Facturas** son registro interno (sin integración FEL/SAT); el número de factura es un campo libre al registrar el pago.
9. **PDF**: pdfkit con **Inter embebida** (TTF en `server/assets/fonts`, licencia SIL OFL). La interfaz usa Poppins.
10. **IA**: modelo `claude-sonnet-4-6`; el BI consulta la base solo mediante herramientas predefinidas (nunca SQL libre). Sin API key, el resto del sistema funciona normal.
11. **Lógica heredada "Guatecosas"** (ingreso "Variable" por comisión de Pautas): se conserva en `reportes.js` y queda inerte mientras no exista una empresa con ese nombre.
