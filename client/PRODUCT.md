# Product

## Register

product

## Users

Equipo interno reducido que opera las cuatro empresas del grupo (Universo Podcast,
Delio, Guatecosas, Casa Delio). Hoy el único usuario real es el dueño, como
administrador; el sistema de roles (ADMIN / EDITOR / LECTOR) y los permisos
granulares están listos para cuando se sumen colaboradores: el admin ve y edita
todo, los editores operarán el día a día sin tocar usuarios ni configuración, y
los lectores solo consultan.

Contexto de uso: trabajo de escritorio en sesiones de gestión —revisar finanzas,
mover oportunidades en el pipeline, registrar costos, emitir cotizaciones y cobrar
facturas— con un selector global de empresa/consolidado siempre presente. No es una
app de cara al cliente; es la herramienta interna de operación del negocio.

Además de los roles, existen permisos granulares por usuario (detrás de un flag de
despliegue): acceso recortado por empresa (un colaborador puede operar solo Delio),
restricción de visibilidad financiera (no ve montos ni márgenes) y acceso a BI vía
agente (MCP). Tres ejes independientes que el admin administra desde Configuración.

## Las 4 empresas

- **Universo Podcast** — productora de podcasts. Ingresos por proyecto/paquetes de
  episodios; sus proyectos generan unidades de producción (grabación → edición →
  publicación).
- **Delio** — agencia de contenido y RRSS, la marca madre del grupo (el sistema
  mismo es "Delio Lab"). Recurrente mensual + proyectos puntuales; maneja
  pautas/campañas de marketing.
- **Guatecosas** — modelo de **comisión sobre ventas**: su ingreso es variable y el
  Dashboard lo trata como categoría propia, aparte del recurrente/proyecto.
- **Casa Delio** — renta corta tipo Airbnb. Opera **en USD**; sus montos se
  convierten a GTQ con el tipo de cambio configurable para los consolidados.

## Product Purpose

Centralizar en un solo lugar la gestión de las cuatro empresas: clientes,
proyectos, plan de pagos y facturas, costos, colaboradores, producción, pipeline de
ventas, cotizaciones, contactos, pautas/campañas y reportería financiera, con un
asistente de IA encima. El valor está en consolidar números dispersos (con IVA/ISR
de Guatemala calculados correctamente, multimoneda GTQ/USD y conversión consolidada)
y en mostrar de un vistazo el estado real del negocio: cuánto se cobró, cuánto está
por cobrar, utilidad y la proyección anual de ingresos recurrentes vs. proyecto.

El éxito se ve cuando el dueño abre el dashboard y entiende la salud financiera del
grupo en segundos, y cuando cada operación (crear un proyecto, cambiar el estado de
una factura, mover un negocio a "ganado") toma pocos clics y se siente fluida.

## Brand Personality

Pulido, moderno, premium. Es una herramienta de trabajo seria pero que se siente
cuidada y de marca propia —no un ERP genérico—. Voz directa y en español
neutro/guatemalteco, concisa, sin jerga corporativa. Tono de copia: claro y humano
("Marcar pagada", "Sin costos registrados para este proyecto", "o arrastra archivos
aquí"). La identidad visual es tema oscuro con acento naranja (`#ff6410`), que debe
sentirse intencional y consistente, no decorativo.

## Anti-references

- **ERP corporativo anticuado** (SAP, QuickBooks clásico): nada de grises planos,
  tablas pesadas sin jerarquía, ni formularios interminables. La densidad de datos
  se gana con buena tipografía y espaciado, no con ruido.
- **SaaS genérico con IA**: evitar el clché de cards idénticas en grilla, gradientes
  morados, plantilla hero-metric, eyebrows en mayúsculas tracking-wide sobre cada
  sección y texto con gradiente. Si parece "hecho por una IA", está mal.
- **Dashboard recargado**: nada de saturación de colores, widgets y gráficas
  compitiendo. El color tiene rol (semáforo financiero, estado de etapa); el resto
  es neutro. Menos cosas, mejor jerarquizadas.

## Design Principles

- **Los números mandan.** La interfaz existe para leer y operar cifras con
  confianza: dinero, fechas e impuestos siempre correctos, alineados (tabular-nums)
  y sin ambigüedad. La precisión es parte del diseño.
- **Color con significado, no decoración.** El naranja es el acento de marca y de
  acción; el verde/amarillo/rojo son semáforo financiero (pagada/pendiente/vencida,
  ROI). Si un color no comunica estado o acción, sobra.
- **Operar en pocos clics.** Patrones consistentes en todo el sistema (toggles
  Tabla/Kanban, dropdowns inline estilo Notion, modales de edición reutilizables,
  filtros persistentes). Lo aprendido en un módulo se aplica en el siguiente.
- **Una sola realidad, multiempresa.** El selector empresa/consolidado y la
  conversión a GTQ garantizan que cualquier vista cuadre; consistencia de datos por
  encima de adornos.
- **Consistencia sobre novedad.** Reusar los componentes y tokens existentes
  (`.campo`, `KpiCard`, `Tabla`, `Badge`, `EstadoDropdown`, `Modal`) antes de
  inventar; el sistema se siente de una sola pieza.

## Tech & Constraints

- Todo en **español** (UI, datos, código); español neutro/guatemalteco en la copia.
- Fiscalidad de Guatemala integrada (IVA incluido en el precio, ISR 5% sobre base);
  multimoneda GTQ/USD con consolidación en GTQ; zona horaria de referencia UTC-6.
- Escritorio primero (sesiones de gestión); responsive hasta tablet, el móvil es
  consulta, no operación pesada.
- Web app (React + Express + Postgres) desplegada en Railway; sin app nativa.

## Out of Scope

- **Facturación electrónica FEL/SAT**: las facturas son registro interno; el número
  fiscal es un campo libre.
- **Conexión bancaria**: la caja se deriva de pagos y costos registrados, no de
  cuentas reales.
- **Multi-tenant / clientes externos**: es la herramienta interna de UN grupo; no se
  venderá como SaaS.
- **Objetos o campos personalizados en runtime**: decidido no implementar (propuesta
  archivada con criterios de reactivación); los campos nuevos entran por migración.
- **Histórico de tipo de cambio por transacción**: el tipo de cambio es único, global
  y configurable.

## Accessibility & Inclusion

Uso interno sin requisitos formales de cumplimiento. Aun así, como mínimo sano:
mantener contraste legible del texto sobre el tema oscuro, foco visible en controles,
y respetar `prefers-reduced-motion` en cualquier animación. Soporta tema claro y
oscuro (toggle persistente), lo que ayuda según la luz ambiente. No se persigue una
certificación WCAG, pero no se sacrifica legibilidad por estética.
