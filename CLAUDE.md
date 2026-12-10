# CLAUDE.md — Sistema Toro

Guía para agentes (y humanos sin contexto) que trabajan en este repo. Documenta lo que ES, no lo que debería ser. Para diseño de UI leer también [client/DESIGN.md](client/DESIGN.md) y [client/PRODUCT.md](client/PRODUCT.md); para setup y despliegue, [README.md](README.md).

## Project Overview

ERP + CRM + reportería **en español** de **Toro Content Factory** (una empresa, GTQ), servido en `https://dash.torocontentfactory.com`. Nació como clon de un sistema multiempresa; hoy la **empresa es única e implícita**: el modelo `Empresa`, las columnas `empresaId` y `UsuarioEmpresa` se conservan, pero ni la UI ni la API exponen empresas (ver principio 11). Un admin + pocos colaboradores con accesos distintos. Todo el código, comentarios, commits y UI están en español.

**Stack:** monorepo npm workspaces — `client/` React 18 + Vite + Tailwind 3.4 + TanStack Query + recharts + dnd-kit · `server/` Node 20 ESM + Express + Prisma + PostgreSQL · Claude API (`claude-sonnet-4-6`) para IA · Resend (email) · Cloudflare R2 (archivos/backups). Producción: API + Postgres en Railway, frontend estático en Cloudflare Pages.

## Key Commands

```bash
npm run dev                 # API :4000 + web :5173 (ambos workspaces)
npm run dev:server          # solo API (node --watch)
npm test                    # suite completa del server (vitest, único workspace con tests)
npx vitest run src/tests/fiscal.test.js   # UN archivo (correr desde server/)
npm run build               # prisma generate + build del frontend
SEED_ADMIN_PASSWORD=… npm run db:seed     # empresa Toro + config + admin hola@torocontentfactory.com
npm run cuotas:normalizar   # (server/) realinea vencimientos a medianoche GT (mantenimiento)
npm run fijos:convertir     # (server/) D11: plan para pasar Costo FIJO MENSUAL a GastoFijo; escribe solo con -- --aplicar
npm run importar:backoffice -- --origen <exportación>   # (server/) Fase 6: simulacro de la importación del TORO Backoffice; escribe solo con --aplicar (Node ≥ 22.5)
```

El seed es idempotente (upsert sin update: no duplica ni pisa ediciones) y **falla si no existe `SEED_ADMIN_PASSWORD`**. No hay contraseñas en el código.

### Migraciones — SIEMPRE el patrón manual

`prisma migrate dev` tiene un bug de ordenamiento conocido en este repo. **No usarlo** (ojo: el script `npm run db:migrate` lo invoca; no correrlo). El patrón:

1. Editar `server/prisma/schema.prisma` + `npx prisma validate`.
2. Crear carpeta `server/prisma/migrations/<timestamp-ALTO>_<nombre>/migration.sql` a mano — el timestamp debe ser **mayor que la última migración existente** (`ls prisma/migrations | sort | tail`).
3. `npx prisma migrate deploy` (aplica) + `npx prisma generate` (regenera el cliente).

**Nunca modificar ni borrar una migración existente.** Una base vacía se arma con `npx prisma migrate deploy` a secas, sin pasos manuales.

Desorden heredado y su arreglo: `20260617170628_pauta_quitar_precios_con_iva` borra `Pauta.preciosConIva`, columna que crea una migración posterior (`…224633_pauta_precios_con_iva`); en una base vacía ese DROP fallaba (P3018/42703). Lo resuelven dos migraciones sin tocar las heredadas:
- `20260617170627_pauta_precios_con_iva_bootstrap` — **única excepción a la regla del timestamp alto**, a propósito: crea la columna (`ADD COLUMN IF NOT EXISTS`) justo antes del DROP heredado. No imitar este patrón para migraciones nuevas.
- `20260802120000_pauta_quitar_precios_con_iva_final` — `DROP COLUMN IF EXISTS`: en bases que ya estaban al día, Prisma aplica la de bootstrap fuera de orden y re-crea la columna; esta la quita.

Si una base quedó con el primer deploy fallido en `…170628` (P3009), se destraba con `npx prisma migrate resolve --rolled-back 20260617170628_pauta_quitar_precios_con_iva` y otro `migrate deploy`. El comentario de `20260801120000_toro_base` todavía menciona el `migrate resolve --applied` manual: quedó obsoleto, pero la migración no se edita.

`20260801120000_toro_base` fija los defaults de marca Toro (y también borra `preciosConIva` con `IF EXISTS`). En producción `migrate deploy` corre solo (script `start`). Los seeds/backfills de datos van DENTRO del SQL de la migración cuando deben acompañar al schema (ver `20260716120000_automatizaciones`: seeds de reglas + backfill de flags).

## Architecture Overview

### Estructura

```
server/src/
  index.js            # Express, CORS, montaje de rutas, arranque (scheduler + cuotas)
  db.js               # PrismaClient EXTENDIDO: soft delete + row-level (leer antes de tocar queries)
  middleware/          # auth (JWT), errores (ah() wrapper + manejarErrores)
  routes/              # un router por recurso REST (plural, español): clientes.js, cuotas.js…
  services/            # lógica de dominio: fiscal, reportes, recurrentes, pdf, email, emailTemplate, log, claude
  automatizaciones/    # motor de reglas: registry, motor, eventos, scheduler, acciones/, reglas/
  permisos/            # 3 capas: matriz (código), resolver, middleware, campos, empresas, contexto (ALS)
  mcp/                 # servidor MCP de solo lectura: transporte JSON-RPC, auth, registry, tools/
client/src/
  pages/               # una página por módulo (Dashboard, Clientes, Proyectos, Facturas…)
  components/          # ui/Basicos.jsx (Tabla, Modal, Campo, Badge…), kanban/Tablero.jsx (COMPARTIDO
                       #   por Ventas, Contactos y Producción), charts/ (tokens+tooltips de gráficas)
  context/             # Auth, Tema, Toast
  theme/modulos.js     # nombre e ícono (navegación) por ruta; sin colores
  api/client.js        # axios con token; baseURL = VITE_API_URL || '/api'
  utils/               # fiscal.js (espejo del server), formato.js (dinero, fechas), estadosContacto.js
```

### Key Development Principles

1. **Soft delete universal.** Los modelos en `MODELOS_SOFT_DELETE` (db.js) llevan `eliminado/fechaEliminacion/eliminadoPor`. La extensión de Prisma inyecta `eliminado: false` en las lecturas top-level **salvo que la query defina `eliminado` explícitamente** (así la Papelera pide `eliminado: true`). ⚠️ Bug recurrente histórico: queries nuevas que olvidan el filtro en contextos donde la extensión no llega (includes anidados, `findUnique`). En código nuevo de módulos sensibles se escribe `eliminado: false` explícito además de la extensión. **Excepción deliberada:** `AutomatizacionEjecucion` es un ledger inmutable append-only SIN soft delete (una fila soft-borrada rompería la idempotencia y su `@@unique`); `MapeoImportacion` tampoco lo tiene (es un índice). Para leer también la papelera, `eliminado: {}` (la extensión no agrega el filtro y `{}` no filtra).
2. **Fiscalidad Guatemala, una sola vez.** El precio incluye IVA: `Base = Precio/1.12`, `IVA = Precio×12/112`, `ISR = Base×5%` (régimen opcional simplificado). Vive en `server/src/services/fiscal.js` (espejo `client/src/utils/fiscal.js`, tests en `src/tests/fiscal.test.js`). **Nunca recalcular impuestos fuera de ahí.** Dinero = `Decimal(14,2)` en DB, jamás float. Consolidados en GTQ vía `aGTQ(monto, moneda, tipoCambio)` con el tipo de cambio de `Configuracion`.
3. **Timezone UTC-6 (Guatemala, sin DST).** El server corre en UTC (Railway). Toda aritmética de calendario (vencimientos, "termina en 30 días", último día del mes) usa los helpers de `automatizaciones/types.js`: `ahoraGT()`, `ultimoDiaMesGT()`, `claveDiaGT/MesGT/SemanaGT`, `diasHasta/diasDesde`, `aReal()`. Convención: una "fecha GT" es un Date cuyos campos UTC representan la hora de pared de Guatemala. Los vencimientos de cuotas recurrentes se guardan como medianoche GT (06:00Z), pero los capturados a mano (`fecha('YYYY-MM-DD')`) quedan a medianoche UTC: el día de un vencimiento es su **fecha UTC** (así lo leen `fechaDia` en el cliente y `services/mensajes.js`); «hoy» sí es el día GT. No pasar un vencimiento por `aGT` para sacar su día: lo corre uno atrás.
4. **Patrón registry (dos usos).** Automatizaciones: `Map<AccionTipo, handler>` + `Map<reglaKey, Regla>`; agregar una automatización = un archivo en `reglas/` + registrarla en `reglas/index.js` (y su acción si es nueva); cada regla declara `nombre`, `descripcion` y `grupo` para la pantalla Automatizaciones. Las reglas financieras del Backoffice no tienen cron propio: las corre el orquestador `ciclo-financiero` en el orden de `ORDEN_CICLO`. MCP: mismo patrón en `mcp/registry.js`; una consulta nueva = una tool declarativa `{name, description, inputSchema, objeto, execute}` en `mcp/tools/`. Nada de if/switch dispersos.
5. **Reglas en código, estado en DB.** La lógica (condiciones de automatizaciones, matriz de permisos) vive en código versionable. La DB solo guarda estado runtime: `Automatizacion` (activa/config por regla), `UsuarioEmpresa` (asignaciones), `Usuario.restriccionFinanciera`. Default-active: sin fila = regla activa.
6. **Permisos en 3 capas** (detrás de `PERMISOS_GRANULARES_ENABLED`): object-level (matriz rol×objeto en `permisos/matriz.js`), field-level (blacklist financiera `limpiarFinanciero()` — es **estática**: campo financiero nuevo ⇒ agregarlo al Set), row-level (scope de empresas vía AsyncLocalStorage + extensión Prisma; **hoy inerte**: todo usuario está asignado a la empresa única, así que el resolver devuelve `empresaIds: null`). El middleware resuelve permisos UNA vez por request → `req.permisos`; todo check lee de ahí. **ADMIN bypassa todo, hard-coded, antes de tocar la DB** (anti-lockout — no romper jamás). Fail-closed en todo lo demás. El MCP pasa por las mismas capas. Aparte, y **siempre activas** (con o sin el flag): las **capacidades de acción** del TORO Backoffice (`permisos/capacidades.js`: crear, clientes, cobrar, pagar, ciclo, aprobar, config) por rol — ADMIN todas; CONTABILIDAD crear/cobrar/pagar/ciclo; EJECUTIVO crear/clientes; EDITOR crear/clientes/cobrar; LECTOR ninguna. Endpoints con dinero las exigen con `requiereCapacidad`/`exigirCapacidad`; el cliente las recibe en la sesión (`useAuth().puede`).
7. **Idempotencia por ledger.** Los efectos one-shot de automatizaciones dedupean contra `AutomatizacionEjecucion` (`@@unique [reglaKey, entidadId, periodo]`); `periodo` es una clave semántica que define cada regla. El ledger se escribe DESPUÉS de que el efecto resuelve; FAILED permite reintento; nunca pisar un SUCCESS.
8. **Eventos de dominio.** Los flujos existentes emiten `emitirEvento('cuota.pagada' | 'proyecto.creado' | 'cotizacion.enviada', payload)` fire-and-forget (nunca lanzan). Encadenar automatizaciones = eventos, no grafos de pasos.
9. **Gates de deploy.** Flags de env con default OFF para cambios de comportamiento riesgosos: `PERMISOS_GRANULARES_ENABLED` (permisos granulares), `AUTOMATIZACIONES_BARRIDO_EMAIL_ENABLED` (emails de barrido masivo; los transaccionales 1-a-1 NO se gatean), `FINANZAS_CICLO_ENABLED` (ciclo financiero automático de las 6:00 GT; el manual corre siempre. Además decide quién genera las cuotas de los recurrentes: apagado, `services/recurrentes.js` pregenera el año; encendido, la regla `fee-recurrente` genera mes a mes con `Proyecto.proximoCobro` —y retira a la papelera las futuras pregeneradas sin cobros— y `proyecto-terminado-cxc` crea el saldo al terminar un proyecto; ambas, también en la corrida manual, solo con el flag). Se encienden con `true` o `1`. Revertir = flipear el flag. Cambios nuevos de este estilo siguen el mismo patrón.
10. **Enforcement en backend.** El frontend oculta (UX); el server impone (validaciones, strip de campos, scoping). Un curl directo debe recibir el mismo rechazo que la UI. Rechazos explícitos con mensaje, nunca ignorar en silencio.
11. **Empresa única implícita.** Toda creación toma su empresa de `idEmpresaUnica()` (`services/empresa.js`, con caché; `invalidarEmpresaUnica()` tras editarla) y el server **ignora** cualquier `empresaId` que mande el cliente; el MCP rechaza `empresaId` como argumento desconocido. No hay CRUD de empresas (`/api/empresas` no existe). Los datos fiscales de Toro (nombre, NIT, régimen, dirección; moneda GTQ fija) viven en esa fila y se editan en Configuración → Datos de Toro (`GET/PUT /api/config/toro`, escritura Admin); los PDF los leen de ahí (`opciones.emisor`). Usuarios nuevos o reactivados reciben su `UsuarioEmpresa` automáticamente (`asegurarAsignacion` en `routes/config.js`). Al arrancar, el server avisa en el log si hay más de una empresa activa. La lógica heredada "Guatecosas" (ingreso "Variable") fue eliminada: el ingreso es Recurrente + Proyecto. USD se conserva como moneda de captura y se consolida a GTQ con el `tipoCambio` de `Configuracion` (también en el cliente: nada de 7.8 fijo).

### Naming Conventions

- **Todo en español**: variables, funciones, rutas, comentarios, mensajes de error, commits. Los términos de Prisma/librerías quedan en inglés (`findMany`, `where`).
- Modelos Prisma en PascalCase singular (`CuotaPago`, `UsuarioEmpresa`); columnas camelCase; enums en MAYÚSCULAS (`ADMIN`, `PENDIENTE`, `RECURRENTE`).
- Rutas REST: `/api/<recurso-plural>` (`/api/cuotas`); un archivo por recurso en `routes/`.
- Archivos de reglas/acciones/tools en kebab-case (`recordatorio-cotizacion.js`); componentes React en PascalCase (`KpiCard.jsx`); páginas = nombre del módulo.
- "Cuentas por cobrar" (antes "Facturas"; ruta `/facturas`) en la UI = modelo `CuotaPago` (las cuotas del plan de pagos SON las cuentas; no existe un modelo Factura). Cobros totales o parciales = `CobroCuota` (anular = soft delete); la lógica vive en `services/cuentasCobrar.js`.
- "Cuentas por pagar" en la UI (ruta `/costos`) = modelo `Costo` con `estadoPago` (POR_APROBAR → APROBADA | RECHAZADA; APROBADA con factura → PAGADA; lógica en `services/cuentasPagar.js`). Solo «Registrar gasto» crea POR_APROBAR; lo demás (costos directos, asignaciones de producción) nace PAGADA. Un gasto RECHAZADA no cuenta como costo en reportes. Los `GastoFijo` (`/gastos-fijos`, `services/gastosFijos.js`) generan cada mes su cuenta APROBADA (regla `gastos-fijos`, única por `[gastoFijoId, mes]`); en reportes un fijo activo cuenta como costo FIJO MENSUAL desde `desde` y sus cuentas generadas no se suman aparte (`costosConFijos`). Aprobar = capacidad `aprobar`; anotar factura y pagar = `pagar`.
- Tesorería (`/bancos`, `services/tesoreria.js`): `CuentaBancaria` (la `principal` da los datos de depósito de la imagen de cobro; su `numero` solo sale con `cobrar`/`config`) y `MovimientoBancario`, que ajusta el saldo de su cuenta y concilia la regla `conciliacion` (a7: cobra/paga lo que coincide, sugiere con varias candidatas, alerta si sale dinero de un gasto por aprobar o sin factura). Las alertas `persistente` no las borra la campana: se quedan hasta resolverse. El flujo de 8 semanas (`cargarFlujo`) parte del saldo capturado de los bancos; sin él no se proyecta (regla `flujo-caja`, a8).
- Inicio y reportes del Backoffice (Fase 5): `/` es el Inicio «dossier» (`services/dossier.js`: frase, cifras, clientes con saldo y entregas de producción; los montos solo llegan a quien tiene `cobrar` y no tiene restricción financiera; pendientes y agenda salen de `/api/pendientes`, con la lista compartida `components/pendientes/Pendientes.jsx`). El Dashboard vive en `/tablero`, embebido bajo los indicadores de hoy. Presupuesto (`/presupuesto`), Calendario fiscal (`/calendario-fiscal`; el ISR va sin monto hasta confirmar el régimen, D4) e Ingresos por cliente (`/ingresos`) cuelgan del objeto `reporte`, como el Tablero, y tienen su tool de MCP. Todo con `fiscal.js` (`netoFee`, `ivaContenido`) y en GTQ.
- Importación del Backoffice (Fase 6, `services/importacion/` + `scripts/importar-backoffice.js`): lee `toro.db` en solo lectura (fuera del repo, igual que el reporte), traduce cada tabla y escribe en UNA transacción; el simulacro (default) hace todo, verifica contra el Backoffice (manifiesto, saldo por cliente al centavo, por cobrar, vencido, cobrado del mes, por pagar, ingreso mensual) y deshace. Idempotente con `MapeoImportacion` (origen → destino + huella): re-importar solo toca lo que cambió en el Backoffice; lo que ya existía se vincula (cliente por NIT o nombre, proveedor y fijo por nombre, la cuenta del mes de un fee, la cuenta bancaria principal) y `--vincular tabla:id=N` lo fuerza. Los fees importados NO se pregeneran (`recurrentes.js`): sus cuentas llegan con el re-import (D18) y, tras el corte, las genera `fee-recurrente`. Usuarios: solo se reportan (invitación a mano).
- Estados derivados no se almacenan: `VENCIDA` = `PENDIENTE` con vencimiento pasado (se deriva al leer, en server y client por igual).
- `cobrado` y `saldo` de una cuenta tampoco se almacenan: salen de sus `CobroCuota` activos. Al saldarse se sigue escribiendo `estado = PAGADA` + `fechaPago` (reportes, reglas y MCP leen eso); «marcar pagada» = cobrar el saldo, «deshacer pago» = anular los cobros.

### Comments

En español, explican **por qué** y limitaciones — no narran el código. Decisiones no obvias llevan su comentario en el punto exacto (ver `db.js`, `motor.js` como referencia de estilo). Deuda deliberada se marca con `TODO(contexto):`.

### State Management (client)

TanStack Query con `retry: 1` y `refetchOnWindowFocus: false` (main.jsx). Contexts: `AuthContext` (usuario/rol/esAdmin), `TemaContext` (claro/oscuro persistente), `ToastContext`. No hay selector de empresa ni filtro global. Filtros de páginas persisten con `usePersistedState` (localStorage).

### Marca y estilos (client)

Sistema visual **"Toro Glass"** (ver DESIGN.md): tokens `--tg-*` y todas las clases de vidrio en `client/src/theme/toro-glass.css` (único lugar; `index.css` lo importa), expuestos en Tailwind como `tg.*`; la escala `neutral` es alias de `--n-*` por tema. Acción primaria = vino (claro) / crema (oscuro); naranja = acento de gráficas y piezas grandes (texto pequeño naranja → `--tg-accent-text`); **íconos de módulo neutros** (monocromáticos en `.tg-chip-icono`; ya no hay color por módulo). Sidebar = `SidebarSpotlight` (vidrio + luz que sigue al puntero + marcador de gota; sin WebGL, 0 cuadros en reposo) y carga inicial = `PantallaCarga` (GlassIconReveal de la web de Toro). **Toda capa flotante (menú, popover, combobox, modal, cajón, toast, tooltip) va en `<Portal>`/`Flotante` de `components/ui/Capas.jsx`** con la escala `--tg-z-*` (barra, sidebar y escenario tienen backdrop-filter y atrapan lo que viva adentro). Blur solo en superficies grandes; export html2canvas con `.tg-exportando` y sin `color-mix()`. Poppins 400/500/600 (+700 solo en cifras). Todo texto nuevo debe pasar AA en ambos temas contra el peor fondo — ver DESIGN.md.

## Development Workflow

### Before Making Changes

- Cambios de UI: leer antes `client/DESIGN.md` (tokens, Named Rules, anti-patterns) y `client/PRODUCT.md`. Reusar `.boton`, `.campo`, `.tarjeta`, `Tabla`, `Modal`, `Badge`, `KpiCard`, `EstadoDropdown` antes de inventar.
- `Tablero.jsx` (kanban) es compartido por **tres** páginas (Ventas, Contactos, Producción): cualquier cambio impacta a las tres.
- Verificación con datos de prueba: **staging o una base local desechable, no producción** — sembrar/borrar en prod deja rastro permanente en `LogActividad`.
- Commits: uno por fase lógica, descriptivos, en español. **Nunca `git push`** — eso lo decide el dueño del repo.
- El backup nocturno, los emails y la limpieza de logs se agendan SOLO en `automatizaciones/scheduler.js` (node-cron, a partir del `cron` de cada regla). No agregar `cron.schedule` fuera de ahí.

### Testing Strategy

- Unit: vitest en `server/` (fiscal, automatizaciones, permisos, mcp — patrón `__tests__/` junto al módulo, con `fakeDb`/deps inyectables; cero emails/DB reales). El client no tiene tests.
- Verificación real: levantar server de prueba en un puerto alterno (`PORT=4999 CORS_ORIGINS=http://localhost:5174 node src/index.js`) contra una base desechable + client con `VITE_API_URL=http://localhost:4999/api`; curl con login real; UI por browser preview. Siempre restaurar el estado (borrar usuarios/datos/bases de prueba).
- Antes de commitear: `npm test` (server) y `npm run build` (client) verdes.

### Code Style

ESM puro, **sin TypeScript** — tipos vía JSDoc donde aporta (ver `automatizaciones/types.js`). Handlers async envueltos en `ah()` (middleware/errores.js); los errores con `e.status` llegan al cliente con ese código. Efectos externos inyectables (`deps`) para testear sin mocks pesados.

## Important Files

| Archivo | Por qué importa |
|---|---|
| `server/src/db.js` | Extensión Prisma: soft delete + row-level. Leerlo antes de tocar cualquier query |
| `server/src/services/fiscal.js` | LA fuente de la lógica fiscal GT |
| `server/src/services/empresa.js` | Empresa única: `empresaUnica()` / `idEmpresaUnica()` (caché) para creaciones y PDF |
| `server/src/automatizaciones/types.js` | Helpers de timezone GT + contratos del motor |
| `server/src/permisos/matriz.js` | Quién puede qué; objeto nuevo/endurecimiento se declara acá |
| `server/src/permisos/campos.js` | Blacklist financiera ESTÁTICA (campo sensible nuevo → agregarlo) |
| `server/src/permisos/capacidades.js` | Qué puede HACER cada rol con el dinero (cobrar, pagar, aprobar…); aplica siempre |
| `server/src/automatizaciones/reglas/index.js` | Registro de las reglas activas |
| `server/src/mcp/tools/index.js` | Registro de tools del MCP |
| `server/src/services/email.js` · `emailTemplate.js` | Remitentes (Resend) y plantilla HTML de marca de los correos |
| `server/src/index.js` | Orígenes CORS permitidos |
| `server/prisma/seed.js` | Seed idempotente (requiere `SEED_ADMIN_PASSWORD`) |
| `client/tailwind.config.js` · `client/src/index.css` | Paleta Toro, alias `tg.*` y `neutral` → tokens, tipografía |
| `client/src/theme/modulos.js` | Nombre e ícono de navegación por módulo |
| `client/src/components/kanban/Tablero.jsx` | Kanban compartido ×3 páginas |
| `client/src/components/charts/index.jsx` | Tokens/tooltips/series de gráficas (hex por tema; los consumen Dashboard y Gráficas) |
| `client/src/theme/toro-glass.css` | Tokens `--tg-*` y clases de vidrio (Toro Glass) — único lugar |
| `server/prisma/schema.prisma` | Fuente de verdad del modelo; migraciones SOLO con el patrón manual |

## Env vars y flags

Server (`.env.example`): `DATABASE_URL`, `JWT_SECRET` (obligatorias) · `SEED_ADMIN_PASSWORD` (solo para el seed) · `ANTHROPIC_API_KEY` (IA; sin ella el resto funciona) · `RESEND_API_KEY`, `SMTP_FROM`, `SMTP_FROM_ADMIN` (email; sin key solo loguea; ambos remitentes por defecto `Sistema Toro <hola@torocontentfactory.com>`) · `DASHBOARD_URL` (enlaces de los correos; por defecto `https://dash.torocontentfactory.com`) · `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` (sin default en código), `R2_PUBLIC_URL` (archivos/backups) · `CORS_ORIGINS` (orígenes extra; los de producción y `localhost:5173` están en `index.js`) · `RAILWAY_TOKEN`, `RAILWAY_PROJECT_ID` (opcional, verificación de backups) · **Flags default OFF:** `PERMISOS_GRANULARES_ENABLED`, `AUTOMATIZACIONES_BARRIDO_EMAIL_ENABLED`, `FINANZAS_CICLO_ENABLED`.

Client (`client/.env.example`): `VITE_API_URL` — URL pública del API con `/api`. Es la única fuente de la URL del backend; sin ella el frontend usa `/api` (proxy de Vite en desarrollo).

Las claves viven SOLO en las variables de Railway / Cloudflare Pages — nunca hardcodeadas.

## MCP (BI de solo lectura)

`POST /mcp` (JSON-RPC 2.0: initialize / tools/list / tools/call), fuera de la sesión de browser. Auth por API key: se emite en Configuración vía `POST /api/config/mcp-keys {usuarioId, nombre}` (admin-only; el token `mcp_…` se muestra UNA sola vez) y se usa con `Authorization: Bearer mcp_…`. Las tools pasan por las mismas 3 capas de permisos del usuario dueño de la key; las financieras cuelgan del objeto `bi` de la matriz (Admin-only por default). Solo lectura estructural: las tools reciben `dbLectura` (sin operaciones de escritura).

## Deuda y decisiones conocidas (no "arreglar" sin preguntar)

- `avisoVencidaEnviado` / `avisoSeguimiento` (schema): columnas congeladas, dedupe migrado al ledger. TODO drop futuro.
- Claves `cobro*` de `Configuracion` (banco, tipo, número, titular): congeladas desde la Fase 4; los datos de depósito viven en la cuenta bancaria principal y esas claves solo son respaldo si no hay principal. TODO drop futuro.
- Hitos de fin-proyecto: bell ≤30/≤60 días y email 7/30 conviven a propósito (paridad). TODO(v2) consolidar.
- Row-level inerte por empresa única. Si se reactivara el recorte por empresa, Nota/LogActividad quedarían NEGADOS a usuarios restringidos (polimórficos, TODO v2 del row-level).
- Campos personalizados: propuesta ARCHIVADA (no implementar sin decisión del dueño; diseño cerrado: columna JSON, fail-closed en `limpiarFinanciero`).
- Los PDF del servidor usan Inter (TTF embebida), no Poppins.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
