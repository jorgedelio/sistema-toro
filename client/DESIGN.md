---
name: Delio Lab
description: Panel de mando interno multiempresa — oscuro, squircle, con acento de color por módulo.
colors:
  delio-naranja: "#ff6410"
  delio-negro: "#000000"
  delio-blanco: "#ffffff"
  accent-dashboard: "#a855f7"
  accent-facturas: "#22c55e"
  accent-ventas: "#0ea5e9"
  accent-costos: "#f97316"
  accent-proyectos: "#8b5cf6"
  estado-pagada: "#22c55e"
  estado-pendiente: "#eab308"
  estado-vencida: "#ef4444"
  surface-light: "#ffffff"
  surface-dark: "#171717"
  bg-light: "#fafafa"
  bg-dark: "#0a0a0a"
  ink-light: "#171717"
  ink-dark: "#fafafa"
  muted-light: "#525252"
  muted-dark: "#a3a3a3"
  border-light: "#e5e5e5"
  border-dark: "#262626"
typography:
  display:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "30px"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "normal"
  body:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
  label:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "normal"
rounded:
  md: "0.75rem"
  lg: "1rem"
  xl: "1.25rem"
  squircle: "1.5rem"
spacing:
  xs: "0.5rem"
  sm: "0.75rem"
  md: "1rem"
  lg: "1.25rem"
components:
  button-primary:
    backgroundColor: "{colors.accent-dashboard}"
    textColor: "{colors.delio-blanco}"
    rounded: "{rounded.xl}"
    padding: "10px 16px"
  button-secondary:
    backgroundColor: "{colors.surface-dark}"
    textColor: "{colors.ink-dark}"
    rounded: "{rounded.xl}"
    padding: "10px 16px"
  card:
    backgroundColor: "{colors.surface-dark}"
    textColor: "{colors.ink-dark}"
    rounded: "{rounded.squircle}"
    padding: "1.25rem"
  input:
    backgroundColor: "{colors.surface-dark}"
    textColor: "{colors.ink-dark}"
    rounded: "{rounded.lg}"
    padding: "10px 14px"
  badge:
    backgroundColor: "{colors.estado-pagada}"
    textColor: "{colors.delio-blanco}"
    rounded: "{rounded.md}"
    padding: "2px 8px"
---

# Design System: Delio Lab

## 1. Overview

**Creative North Star: "El panel de mando nativo"**

Delio Lab no se siente como una web app: se siente como una aplicación de escritorio de primera para Mac —el linaje de CleanMyMac, Things, Linear— traída a la operación de cuatro empresas. Superficies con esquinas squircle generosas (1.25–1.5rem), sombras difusas con un tinte azulado (nunca gris puro), tipografía Inter afilada y un sistema de color por módulo: cada sección del producto tiene su propio gradiente vibrante que tiñe su ícono en el sidebar, sus botones e inputs, y el banner de su encabezado. El naranja Delio (#ff6410) es la identidad de marca; el acento es contextual y te dice de un vistazo en qué sección estás.

El registro es **producto**: el diseño sirve a la lectura y operación de números —dinero, IVA/ISR, fechas, estados de cobro— con confianza. Es táctil y con carácter: las acciones se sienten físicas (lift sutil al hover, gradiente vivo en el botón primario), pero el color tiene siempre un trabajo que hacer. Soporta tema claro y oscuro con un toggle persistente; el oscuro es el hogar natural del producto.

Rechaza explícitamente tres cosas: el **ERP corporativo anticuado** (grises planos, tablas pesadas sin jerarquía, formularios interminables tipo SAP/QuickBooks); el **SaaS genérico con IA** (cards idénticas en grilla, gradientes morados decorativos sin significado, plantilla hero-metric, eyebrows en mayúsculas tracking-wide, texto con gradiente); y el **dashboard recargado** (saturación de widgets y colores compitiendo por atención).

**Key Characteristics:**
- Color por módulo: cada sección tiene su gradiente; identidad de marca en naranja Delio.
- Squircle en todo: radios 1–1.5rem, estética de superficie Apple.
- Sombras suaves y tintadas (azul, no gris) para profundidad sin ruido.
- Inter en todos los pesos (400–900); jerarquía por tamaño y peso, no por familias.
- El color comunica estado financiero (semáforo) y navegación, nunca decora.

## 2. Colors

Paleta de neutros (escala Tailwind `neutral`) sobre la que flotan acentos vibrantes por módulo y un semáforo financiero acotado.

### Primary
- **Naranja Delio** (#ff6410): el color de marca e identidad. Logo, login, detalles de pertenencia ("esto es Delio"). Es el ancla aunque el acento de acción cambie por módulo.
- **Acento del módulo activo** (variable, ej. Dashboard #a855f7 → #d946ef): se inyecta en `--accent-from` / `--accent-to` por cada vista y alimenta `--accent-grad`. Tiñe el botón primario, el anillo de foco de los inputs, el ícono del sidebar y el banner del encabezado. Es navegación cromática: el color te ubica.

### Secondary (acentos por módulo)
Cada módulo declara un par `from → to` (gradiente 135°). Una muestra:
- **Facturas — Verde** (#22c55e → #15803d): cobranza.
- **Ventas — Azul cielo** (#0ea5e9 → #0369a1): pipeline.
- **Costos — Naranja** (#f97316 → #c2410c): gastos.
- **Proyectos — Violeta** (#8b5cf6 → #6d28d9): entrega.
- **Producción/Pautas — Ámbar** (#fb923c → #ea580c): operación.
- **Reportes/Asistente — Púrpura profundo** (#7c3aed → #4c1d95): inteligencia.
- **Configuración/Papelera — Gris** (#6b7280 → #374151): sistema.

### Tertiary (semáforo financiero)
Colores con significado fijo, idénticos en todo el sistema —badges de estado, KPIs, ROI—:
- **Pagada / positivo** (#22c55e): verde.
- **Pendiente / enviada** (#eab308): amarillo. (Enviada se distingue en azul #3b82f6 cuando convive con pendiente.)
- **Vencida / negativo** (#ef4444): rojo.

### Neutral
Escala Tailwind `neutral`, invertida entre temas:
- **Fondo** (claro #fafafa `neutral-50` / oscuro #0a0a0a `neutral-950`): lienzo de la app.
- **Superficie** (claro #ffffff / oscuro #171717 `neutral-900`): tarjetas, inputs, modales.
- **Tinta** (claro #171717 `neutral-900` / oscuro #fafafa `neutral-50`): texto principal.
- **Tinta apagada** (claro #525252 `neutral-600` / oscuro #a3a3a3 `neutral-400`): etiquetas, subtítulos, metadatos.
- **Borde / divisor** (claro #e5e5e5 `neutral-200` / oscuro #262626 `neutral-800`): bordes de tarjeta, separadores.

### Named Rules
**La Regla del Color con Trabajo.** Ningún color decora. El acento por módulo es navegación, el semáforo es estado financiero, el naranja es marca. Si un color no comunica ni en qué sección estás ni el estado de un dato ni la identidad Delio, sobra: usa neutro.

> **Excepción consciente — íconos de KPI del Dashboard.** Las tarjetas KPI del Dashboard usan íconos con color (verde, naranja, azul, teal, etc.) de forma deliberada; el valor NO lleva semáforo. Es una decisión de diseño tomada y confirmada por el dueño, no slop. No la marques como pendiente ni propongas "neutralizar los íconos / mover el semáforo al valor" en futuros critiques de esta pantalla.

**La Regla del Gradiente Único.** El gradiente vibrante vive en el acento del módulo (botón primario, ícono, banner). Prohibido el texto con `background-clip: text` y prohibido el gradiente morado decorativo de relleno; ese es el tell del SaaS-IA.

## 3. Typography

**Display / Body / Label Font:** Inter (con `system-ui, -apple-system, sans-serif`).

**Character:** Una sola familia geométrica-humanista en todo su rango de pesos (400–900). La jerarquía se gana con tamaño, peso y tracking negativo en los títulos —nunca pareando dos sans parecidas—. Inter da el filo "nativo de app" del North Star; los números usan `tabular-nums` para que el dinero alinee en columnas.

### Hierarchy
- **Display** (800, 30px, lh 1.1, tracking -0.02em): el `<h1>` de cada vista (token `text-titulo`). Título del módulo en el encabezado; encabezado slim, no banda hero. En móvil baja a 24px (`text-2xl`).
- **Headline** (700, 28px, lh 1.15, tracking -0.01em): `<h2>` (token `text-subtitulo`). Secciones dentro de una vista.
- **Title** (700, 20px, lh 1.25): títulos de modal y subsecciones.
- **Body** (400, 14px, lh 1.5): texto base de tablas, formularios y prosa. Tope de línea 65–75ch en bloques de texto.
- **Label** (500, 12px): etiquetas de campo (`.etiqueta`), metadatos, subtítulos de KPI. Color tinta-apagada.

### Named Rules
**La Regla de Una Sola Voz Tipográfica.** Inter y solo Inter. La variedad viene del peso (400/500/600/700/800), no de una segunda familia. Prohibido sumar un segundo sans "para dar personalidad".

**La Regla del Número Alineado.** Todo dato monetario o numérico en tablas y KPIs usa `tabular-nums`. Las cifras se leen en columna; nunca bailan al cambiar de fila.

## 4. Elevation

Sistema **lifted con tinte**: la profundidad se construye con sombras suaves y difusas que llevan un ligero tinte azul-violeta (`rgb(30 30 60 / …)`), nunca negro/gris puro. Es lo que da la sensación de superficie física Apple sin caer en el drop-shadow duro de los 2010. En modo oscuro la elevación se apoya además en el salto tonal entre fondo (`neutral-950`) y superficie (`neutral-900`). El "glass" (blur + translúcido) existe pero es excepcional: solo headers y paneles flotantes.

### Shadow Vocabulary
- **suave** (`box-shadow: 0 4px 20px -4px rgb(30 30 60 / 0.10), 0 2px 8px -2px rgb(30 30 60 / 0.06)`): botones primarios y elementos interactivos en reposo.
- **tarjeta** (`box-shadow: 0 8px 30px -8px rgb(30 30 60 / 0.12), 0 2px 10px -4px rgb(30 30 60 / 0.06)`): tarjetas y KPIs (token `.tarjeta`).
- **flotante** (`box-shadow: 0 16px 50px -12px rgb(20 20 50 / 0.30)`): modales, dropdowns y paneles que se separan del plano.

### Named Rules
**La Regla del Tinte Azul.** Las sombras nunca son grises puras. Siempre llevan tinte `rgb(30 30 60)` para integrarse con el lienzo y sentirse premium. Una sombra gris plana es el tell del "app de 2014".

## 5. Components

Componentes táctiles y con carácter: esquinas squircle, gradiente vivo en la acción primaria, lift sutil al hover, foco anillado en el acento del módulo.

### Buttons
- **Shape:** squircle (radio 1.25rem, `rounded-2xl`).
- **Primary** (`.boton`): relleno con `var(--accent-grad)` (gradiente del módulo activo), texto blanco, peso 600, padding 10px 16px, sombra `suave`.
- **Hover / Focus:** `brightness-105` + `translateY(-1px)` (lift); al `active` vuelve a 0. Deshabilitado: opacidad 40%, sin lift.
- **Secondary** (`.boton-secundario`): borde neutro, fondo translúcido (`bg-white/70 dark:bg-neutral-900/70`), sin gradiente; el borde se oscurece al hover.

### Chips / Badges
- **Style** (`Badge`): pastilla (radio full), texto 12px peso 500, fondo en tinte suave del color de estado (ej. `bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300`).
- **State:** mapeo fijo del semáforo — pagada=verde, enviada=azul, pendiente=amarillo, vencida=rojo. El `EstadoDropdown` convierte el badge en disparador clickeable estilo Notion.

### Cards / Containers
- **Corner Style:** squircle (radio 1.5rem, `rounded-3xl`).
- **Background:** superficie (`bg-white dark:bg-neutral-900`).
- **Shadow Strategy:** sombra `tarjeta` (ver Elevation). Tarjetas anidadas: prohibidas.
- **Border:** 1px tinte sutil (`border-neutral-200/70 dark:border-neutral-800`).
- **Internal Padding:** 1.25rem (`p-5`).

### Inputs / Fields
- **Style** (`.campo`): ancho completo, radio 1rem (`rounded-xl`), fondo superficie, borde neutro 1px, padding 10px 14px.
- **Focus:** anillo de 2px en el acento del módulo (`ring-2 ring-[--accent-from]`) + borde del mismo color; sin outline nativo.
- **Label:** `.etiqueta` encima, 14px peso 500, tinta apagada.

### Navigation
- **Sidebar:** vertical, 192px expandido / 52px riel de solo íconos en escritorio (estilo Claude/Linear), transición de ancho 200ms. Cada ítem lleva el ícono lucide de su módulo coloreado con el `from` del módulo. Drawer completo en móvil (<1024px).
- **Encabezado de vista** (`.encabezado`): banner slim con tinte translúcido **sutil** del gradiente del módulo (10% claro / 16% oscuro), squircle, con el ícono (26px) y título del módulo a la izquierda y la acción a la derecha; apila en columna en móvil. El tinte susurra: ubica la sección sin competir con los datos.

### Signature Component — KPI Card
`KpiCard`: tarjeta compacta con etiqueta pequeña (tinta apagada) + valor grande en `tabular-nums`, opcional color de valor (semáforo) y barra de progreso. Es la unidad de lectura financiera del Dashboard y del detalle de proyecto; nunca se infla a la plantilla hero-metric (número gigante + gradiente + stats de relleno).

## 6. Motion

Motion sobrio y físico, al servicio del carácter táctil del North Star. Las reglas vigentes (aplicadas en kanban, tarjetas KPI y gráficas):

- **Curva de la casa:** `cubic-bezier(0.23, 1, 0.32, 1)` (ease-out marcado) para hover/entradas de UI. Duraciones < 300ms (hover 150ms, entradas 180ms).
- **Solo transform y opacity** (GPU). Nunca animar `width/height/padding`.
- **Hover solo donde hay cursor:** los efectos de hover van dentro de `@media (hover: hover) and (pointer: fine)` — en táctil no existen.
- **`prefers-reduced-motion`:** toda animación lo respeta; se apaga el transform y quedan solo transiciones de color/sombra.
- **Patrón de tarjeta interactiva** (`.kanban-card`, `.kpi-card` en index.css): lift `translateY(-2px)` + sombra `flotante` + borde tintado con `--accent-from` al 40%.
- **dnd-kit es dueño del transform durante el drag.** Prohibido superponer animaciones (Framer Motion o CSS transform propio) sobre nodos arrastrables; el feedback de drag vive en el overlay (sombra flotante + ring + rotación 1.5°) y el drop hace fade-in-place.
- **Gráficas (Recharts):** entrada 700ms ease-out en el Dashboard, desactivada con reduced-motion. En Gráficas (Marketing) la animación va **apagada a propósito**: el export a PDF usa html2canvas y capturaría un frame a mitad de transición.

## 7. Iconography

- **lucide-react** exclusivamente para íconos de UI (line icons, stroke 2). Tamaños en uso: 14px (acciones de fila), 16px (botones utilitarios), 20px (KPI), 26px (encabezado de vista).
- El ícono del módulo en el sidebar y el encabezado se tiñe con el `from` del gradiente del módulo (navegación cromática).
- Íconos utilitarios puntuales dibujados inline en SVG (impresora, llave, papelera) siguen el mismo lenguaje line-icon stroke 2.
- Emojis solo en contenido (emails de notificación, chips decorativos puntuales), nunca como íconos de UI funcional.

## 8. Do's and Don'ts

### Do:
- **Do** inyectar el acento por módulo vía `--accent-from` / `--accent-to` y consumirlo con `var(--accent-grad)` o `var(--accent-from)`; así el botón, el foco, el ícono y el header quedan coherentes con la sección.
- **Do** usar esquinas squircle (1–1.5rem) en botones (`rounded-2xl`), inputs (`rounded-xl`) y tarjetas (`rounded-3xl`).
- **Do** usar las sombras con tinte azul (`suave` / `tarjeta` / `flotante`); nunca sombras grises planas.
- **Do** aplicar el semáforo financiero de forma consistente: verde pagada, azul enviada, amarillo pendiente, rojo vencida.
- **Do** alinear todo dato monetario con `tabular-nums` y reusar los tokens existentes (`.boton`, `.campo`, `.tarjeta`, `KpiCard`, `Badge`, `EstadoDropdown`, `Modal`) antes de inventar.
- **Do** dar tema claro y oscuro a cada superficie nueva y respetar `prefers-reduced-motion` en cualquier animación.

### Don't:
- **Don't** construir un ERP corporativo anticuado: nada de grises planos, tablas pesadas sin jerarquía ni formularios interminables tipo SAP/QuickBooks.
- **Don't** caer en el SaaS genérico con IA: nada de cards idénticas en grilla, gradientes morados decorativos sin significado, plantilla hero-metric, eyebrows en mayúsculas tracking-wide sobre cada sección, ni texto con `background-clip: text`.
- **Don't** recargar el dashboard: nada de saturación de widgets, colores compitiendo ni gráficas decorativas. El color tiene rol o no va.
- **Don't** usar `border-left` / `border-right` > 1px como franja de acento en tarjetas, listas o alertas.
- **Don't** anidar tarjetas (tarjeta dentro de tarjeta es siempre error) ni usar glassmorphism por defecto (el `.glass` es solo para headers/paneles flotantes).
- **Don't** sumar una segunda familia tipográfica; la variedad sale del peso de Inter.
