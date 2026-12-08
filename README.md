# Sistema de Gestión Delio

ERP + CRM + Reportería en español para **Universo Podcast, Delio, Guatecosas y Casa Delio**: clientes, proyectos, finanzas con lógica fiscal de Guatemala, pipeline de ventas, cotizaciones, producción y agentes de IA.

**Stack:** React 18 + Vite + Tailwind · Node.js + Express · PostgreSQL + Prisma · Claude API

## Requisitos

- Node.js ≥ 20 y PostgreSQL ≥ 14 (en macOS: `brew install node postgresql@16 && brew services start postgresql@16`)

## Puesta en marcha local

```bash
# 1. Base de datos
createdb sistema_delio

# 2. Variables de entorno
cp .env.example server/.env   # editar DATABASE_URL, JWT_SECRET y (opcional) ANTHROPIC_API_KEY

# 3. Dependencias, migraciones y datos iniciales
npm install
npm run db:migrate
npm run db:seed

# 4. Arrancar (API en :4000, web en :5173)
npm run dev
```

**Usuario inicial:** `hola@delio.co` / `delio2026` (cámbiala en Configuración → Usuarios).

El seed crea las 4 empresas, la configuración (tipo de cambio Q7.80, umbral de caja Q25,000) y el usuario admin.

```bash
npm test          # tests de la lógica fiscal y servicios
npm run build     # build de producción del frontend (client/dist)
```

## Módulos

| Módulo | Dónde |
|---|---|
| **1 — Núcleo ERP** | Empresas, Clientes (ficha con historial y valor acumulado), Proyectos (plan de pagos por cuotas), Facturas (calendario, vencidas), Costos (directos/fijos), Colaboradores |
| **2 — Producción** | Kanban de 5 etapas, calendario de entregas, capacidad operativa, plantillas de N episodios |
| **3 — Reportería** | Dashboard (9 KPIs + alertas), trayectoria mensual recurrente vs. proyecto, utilidad por proyecto, IVA/ISR por período |
| **4 — Agentes IA** | Asistente de cotizaciones, BI conversacional, prospección de clientes dormidos (requiere `ANTHROPIC_API_KEY`) |
| **5 — CRM** | Pipeline kanban de 7 columnas con automatizaciones, constructor de cotizaciones, PDF por marca, conversión a proyecto |

## Lógica fiscal (Guatemala)

El precio de venta **incluye IVA**:
`Base = Precio ÷ 1.12` · `IVA = Precio × 12 ÷ 112` · `ISR = Base × 5%` · `Utilidad = Precio − costos directos − IVA − ISR`

Implementada una sola vez en `server/src/services/fiscal.js` (espejo en `client/src/utils/fiscal.js`), con tests en `server/src/tests/fiscal.test.js`.

## Roles y permisos

- **Administrador**: todo, incluida configuración y usuarios. Nunca restringible.
- **Editor**: opera todos los módulos, sin administración.
- **Lector**: solo consulta (la API bloquea cualquier escritura).

Encima de los roles hay **permisos granulares por usuario** (detrás del flag
`PERMISOS_GRANULARES_ENABLED`, default apagado): acceso recortado por empresa
(row-level), restricción de visibilidad financiera (los montos no salen del
server) y capacidades por objeto según una matriz en código. Se administran en
Configuración → Usuarios. Detalle técnico en `CLAUDE.md`.

## Despliegue en producción

1. **Base de datos**: PostgreSQL gestionado (Railway, Render, Neon, Supabase). Apunta `DATABASE_URL` y ejecuta `npm run db:deploy --workspace=server && npm run db:seed`.
2. **API**: despliega `server/` como servicio Node (`npm start --workspace=server`). Variables: `DATABASE_URL`, `JWT_SECRET` (genera uno largo y aleatorio), `PORT`, `ANTHROPIC_API_KEY`, `RESEND_API_KEY` (emails), `R2_*` (archivos/backups). **Flags de despliegue** (default apagado, encender tras validar): `PERMISOS_GRANULARES_ENABLED` (permisos granulares) y `AUTOMATIZACIONES_BARRIDO_EMAIL_ENABLED` (emails de barrido de las automatizaciones; los transaccionales salen siempre).
3. **Frontend**: `npm run build` y sirve `client/dist` como sitio estático (Netlify/Vercel/el mismo Express). Configura el proxy o un rewrite de `/api/*` hacia la URL de la API.
4. HTTPS obligatorio en producción (el token JWT viaja en cabeceras).

## Supuestos y decisiones de diseño no verificadas

1. **Tipo de cambio único y global** (configurable, default Q7.80/USD). Los consolidados convierten USD→GTQ con el valor vigente; no se guarda histórico por transacción.
2. **Recurrentes**: el "valor" de un proyecto recurrente es su mensualidad. Las cuotas mensuales se autogeneran (mes actual + 2) y los reportes proyectan el recurrente hasta diciembre o su fecha de fin.
3. **Caja disponible** = pagos recibidos − IVA/ISR de lo cobrado − costos acumulados (mensuales × meses transcurridos, anuales × años). No hay conexión bancaria. **Meses de colchón** = caja ÷ costos fijos mensuales equivalentes.
4. **Overhead por proyecto** = costos fijos del año prorrateados según el peso del ingreso del proyecto en el ingreso total del año.
5. **Impuestos por período** con criterio de lo percibido (cuotas pagadas por fecha de pago), acorde al régimen opcional simplificado; se asume ISR 5% para las 4 empresas por igual.
6. **KPIs comerciales**: propuestas = cotizaciones no-borrador del año; reuniones = oportunidades que pasaron de "Contacto establecido"; conversión = ganadas ÷ (ganadas + perdidas).
7. **Proyecto autogenerado al ganar**: si hay cotización vinculada se acepta y usa su total; el plan de pagos por defecto es 50% a 7 días y 50% a 37 días (editable); fecha de fin por defecto a 90 días si no hay estimada. Los recurrentes nacen sin fecha de fin.
8. **Facturas** son registro interno (sin integración FEL/SAT); el número de factura es un campo libre al registrar el pago.
9. **PDF**: pdfkit con **Inter embebida** (TTF en `server/assets/fonts`, licencia SIL OFL) — los PDF usan la misma tipografía de marca que la app.
10. **IA**: modelo `claude-sonnet-4-6`; el BI consulta la base solo mediante herramientas predefinidas (nunca SQL libre). Sin API key, el resto del sistema funciona normal.
11. La verificación E2E dejó datos de ejemplo (cliente "Banco Azul", proyectos y oportunidades de prueba); puedes borrarlos desde la propia interfaz.
