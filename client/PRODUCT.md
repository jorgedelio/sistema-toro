# Product

## Register

product

## Users

Equipo interno de **Toro Content Factory**. El sistema arranca con un solo usuario
ADMIN (el que crea el seed); el sistema de roles (ADMIN / EDITOR / LECTOR) y los
permisos granulares están listos para cuando se sumen colaboradores: el admin ve y
edita todo, los editores operan el día a día sin tocar usuarios ni configuración, y
los lectores solo consultan.

Contexto de uso: trabajo de escritorio en sesiones de gestión —revisar finanzas,
mover oportunidades en el pipeline, registrar costos, emitir cotizaciones y cobrar
facturas—. No es una app de cara al cliente; es la herramienta interna de operación
del negocio.

Además de los roles existen permisos granulares por usuario (detrás de un flag de
despliegue, apagado por defecto): acceso recortado por empresa, restricción de
visibilidad financiera (no ve montos ni márgenes) y acceso a BI vía agente (MCP).
Tres ejes independientes que el admin administra desde Configuración.

## La empresa

- **Toro Content Factory** — productora de contenido. Opera en **GTQ**; sus datos
  fiscales (NIT, régimen, dirección) se completan desde Empresas.

La arquitectura sigue siendo **multiempresa** (modelos, permisos por empresa,
selector global empresa/consolidado, conversión USD→GTQ): hoy hay una sola fila de
empresa, pero agregar otra no requiere código. Se conserva también lógica heredada
para una empresa de comisiones llamada "Guatecosas" (ingreso "Variable" desde Pautas);
sin esa empresa en la base, esa lógica queda inerte.

## Product Purpose

Centralizar en un solo lugar la gestión de Toro Content Factory: clientes,
proyectos, plan de pagos y facturas, costos, equipo, producción, pipeline de
ventas, contactos, cotizaciones, pautas/campañas y reportería financiera, con un
asistente de IA encima. El valor está en tener los números correctos (IVA/ISR de
Guatemala calculados una sola vez, multimoneda GTQ/USD consolidada en GTQ) y en
mostrar de un vistazo el estado real del negocio: cuánto se cobró, cuánto está por
cobrar, utilidad y la proyección anual de ingresos recurrentes vs. proyecto.

El éxito se ve cuando el dueño abre el dashboard y entiende la salud financiera en
segundos, y cuando cada operación (crear un proyecto, cambiar el estado de una
factura, mover un negocio a "ganado") toma pocos clics y se siente fluida.

## Brand Personality

Cálido, con oficio, seguro. Es una herramienta de trabajo seria pero con marca
propia —no un ERP genérico—. Voz directa en español neutro/guatemalteco, concisa,
sin jerga corporativa. Tono de copia: claro y humano ("Marcar pagada", "Sin costos
registrados para este proyecto", "o arrastra archivos aquí").

La identidad visual es la paleta Toro: **vino** (`#500711`) como color de marca,
**crema** (`#F2D69D`) como texto claro sobre vino, **naranja** (`#C84D19`) como color
de acción, y **oliva** (`#947C22`) solo decorativo. El tema oscuro, teñido hacia el
vino, es el hogar natural del producto. El nombre visible es "Sistema Toro".

## Anti-references

- **ERP corporativo anticuado** (SAP, QuickBooks clásico): nada de grises planos,
  tablas pesadas sin jerarquía, ni formularios interminables. La densidad de datos
  se gana con buena tipografía y espaciado, no con ruido.
- **SaaS genérico con IA**: evitar el cliché de cards idénticas en grilla, gradientes
  morados, plantilla hero-metric, eyebrows en mayúsculas tracking-wide sobre cada
  sección y texto con gradiente. Si parece "hecho por una IA", está mal.
- **Dashboard recargado**: nada de saturación de colores, widgets y gráficas
  compitiendo. El color tiene rol (acción, navegación, semáforo financiero); el
  resto es neutro. Menos cosas, mejor jerarquizadas.

## Design Principles

- **Los números mandan.** La interfaz existe para leer y operar cifras con
  confianza: dinero, fechas e impuestos siempre correctos, alineados (tabular-nums)
  y sin ambigüedad. La precisión es parte del diseño.
- **Color con significado, no decoración.** El naranja es acción; el color de cada
  módulo es navegación; el verde/amarillo/rojo son semáforo financiero
  (pagada/pendiente/vencida, ROI); el vino y la crema son marca. Si un color no
  comunica, sobra.
- **Operar en pocos clics.** Patrones consistentes en todo el sistema (toggles
  Tabla/Kanban, dropdowns inline estilo Notion, modales de edición reutilizables,
  filtros persistentes). Lo aprendido en un módulo se aplica en el siguiente.
- **Una sola realidad.** El selector empresa/consolidado y la conversión a GTQ
  garantizan que cualquier vista cuadre; consistencia de datos por encima de adornos.
- **Consistencia sobre novedad.** Reusar los componentes y tokens existentes
  (`.campo`, `KpiCard`, `Tabla`, `Badge`, `EstadoDropdown`, `Modal`) antes de
  inventar; el sistema se siente de una sola pieza.

## Tech & Constraints

- Todo en **español** (UI, datos, código); español neutro/guatemalteco en la copia.
- Fiscalidad de Guatemala integrada (IVA incluido en el precio, ISR 5 % sobre base,
  régimen opcional simplificado); multimoneda GTQ/USD con consolidación en GTQ; zona
  horaria de referencia UTC-6.
- Escritorio primero (sesiones de gestión); responsive hasta tablet, el móvil es
  consulta, no operación pesada.
- Web app (React + Express + Postgres): API en Railway, frontend estático en
  Cloudflare Pages (`dash.torocontentfactory.com`); sin app nativa.

## Out of Scope

- **Facturación electrónica FEL/SAT**: las facturas son registro interno; el número
  fiscal es un campo libre.
- **Conexión bancaria**: la caja se deriva de pagos y costos registrados, no de
  cuentas reales.
- **Multi-tenant / clientes externos**: es la herramienta interna de Toro; no se
  vende como SaaS.
- **Objetos o campos personalizados en runtime**: decidido no implementar (propuesta
  archivada); los campos nuevos entran por migración.
- **Histórico de tipo de cambio por transacción**: el tipo de cambio es único, global
  y configurable.

## Accessibility & Inclusion

Uso interno sin requisitos formales de certificación, pero el texto normal se
mantiene en **WCAG AA (≥ 4.5:1) en ambos temas**; la paleta y los tokens están
elegidos para eso (ver DESIGN.md, "La Regla del AA"). Foco visible en controles
(anillo naranja), `prefers-reduced-motion` respetado en toda animación y toggle
persistente de tema claro/oscuro. Deuda conocida: los enlaces y totales que usan el
color del módulo como texto (`text-[color:var(--accent-from)]`) no pasan AA en todos
los módulos y temas.
