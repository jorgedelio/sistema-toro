---
name: Sistema Toro
description: Panel de mando interno de Toro Content Factory — oscuro teñido de vino, squircle, naranja para la acción y color por módulo para navegar.
colors:
  toro-vino: "#500711"
  toro-crema: "#F2D69D"
  toro-naranja: "#C84D19"
  toro-naranja-hondo: "#A63F14"
  toro-naranja-claro: "#EA8458"
  toro-oliva: "#947C22"
  accent-dashboard: "#a855f7"
  accent-facturas: "#22c55e"
  accent-ventas: "#0ea5e9"
  accent-costos: "#6366f1"
  accent-proyectos: "#8b5cf6"
  accent-marketing: "#f43f5e"
  estado-pagada: "#22c55e"
  estado-pendiente: "#eab308"
  estado-vencida: "#ef4444"
  surface-light: "#ffffff"
  surface-dark: "#1f1214"
  bg-light: "#fafafa"
  bg-dark: "#13090a"
  ink-light: "#1f1214"
  ink-dark: "#fafafa"
  muted-light: "#737373"
  muted-dark: "#909090"
  border-light: "#e5e5e5"
  border-dark: "#331f21"
typography:
  display:
    fontFamily: "Poppins, system-ui, -apple-system, sans-serif"
    fontSize: "30px"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Poppins, system-ui, -apple-system, sans-serif"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Poppins, system-ui, -apple-system, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "normal"
  body:
    fontFamily: "Poppins, system-ui, -apple-system, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
  label:
    fontFamily: "Poppins, system-ui, -apple-system, sans-serif"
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
    backgroundColor: "{colors.toro-naranja}"
    textColor: "#ffffff"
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
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "2px 8px"
---

# Design System: Sistema Toro

## 1. Overview

**Creative North Star: "El panel de mando nativo"**

Sistema Toro no se siente como una web app: se siente como una aplicación de escritorio de primera —el linaje de CleanMyMac, Things, Linear— al servicio de la operación de Toro Content Factory. Superficies con esquinas squircle generosas (1.25–1.5rem), sombras difusas con tinte (nunca gris puro), tipografía Poppins y tres capas de color con trabajos distintos: **vino y crema** son la marca, **naranja** es la acción, y el **color de cada módulo** te dice en qué sección estás.

El registro es **producto**: el diseño sirve a la lectura y operación de números —dinero, IVA/ISR, fechas, estados de cobro— con confianza. Es táctil y con carácter: las acciones se sienten físicas (lift sutil al hover, degradado naranja en el botón primario), pero el color siempre tiene un trabajo. Soporta tema claro y oscuro con un toggle persistente; el oscuro, teñido hacia el vino, es el hogar natural del producto.

Rechaza explícitamente tres cosas: el **ERP corporativo anticuado** (grises planos, tablas pesadas sin jerarquía, formularios interminables tipo SAP/QuickBooks); el **SaaS genérico con IA** (cards idénticas en grilla, gradientes morados decorativos sin significado, plantilla hero-metric, eyebrows en mayúsculas tracking-wide, texto con gradiente); y el **dashboard recargado** (saturación de widgets y colores compitiendo por atención).

**Key Characteristics:**
- Marca vino/crema; acción en naranja Toro; navegación con color por módulo.
- Squircle en todo: radios 1–1.5rem, estética de superficie Apple.
- Sombras suaves y tintadas para profundidad sin ruido.
- Poppins 400/500/600; jerarquía por tamaño y peso, no por familias.
- Texto normal en WCAG AA en ambos temas.

## 2. Colors

Neutros (escala Tailwind `neutral`, con los tonos oscuros teñidos de vino) sobre los que viven la marca, la acción, los acentos por módulo y un semáforo financiero acotado. Los tokens viven en `tailwind.config.js` (`toro.*`, `neutral.*`) y como CSS vars en `index.css` (`--toro-*`, `--accent-*`, `--neutral-500`).

### Brand (Toro)
- **Vino** (#500711, `toro-vino`): color de marca. "Sistema Toro" en el login (tema claro), encabezado de los correos y del PDF de cotización, degradado del PDF de Gráficas.
- **Crema** (#F2D69D, `toro-crema`): texto claro sobre vino o sobre el fondo oscuro. Marca del sidebar, "Sistema Toro" del login en tema oscuro. Crema sobre vino = 10.8:1.
- **Naranja** (#C84D19, `toro-naranja`): **color de acción**, igual en todos los módulos. Botón primario, toggles/segmentos activos, burbujas propias del asistente (todo vía `--accent-grad`, degradado `#C84D19 → #A63F14`), anillo de foco de `.campo`, ítem activo del sidebar, avatar, paginación activa. Blanco sobre naranja = 4.63:1.
- **Naranja hondo** (#A63F14) y **naranja claro** (#EA8458): existen solo para que el *texto* naranja pase AA. Hondo sobre tintes claros (badges `bg-toro-naranja/15`), claro sobre fondos oscuros (`dark:text-toro-naranja-claro`).
- **Oliva** (#947C22, `toro-oliva`): secundario, solo decorativo. **Nunca como texto** (sobre crema da 2.88:1). Hoy no tiene usos en la UI.

### Acento por módulo (navegación)
Cada vista declara un par `from → to` en `theme/modulos.js`; `Layout` lo inyecta en `--accent-from` / `--accent-to`. Tiñe el ícono y el banner del encabezado (`.encabezado`), los enlaces y totales de la vista y los bordes de hover de tarjetas. **No** tiñe botones ni foco (eso es naranja). Ningún módulo usa naranja, para no confundirse con la acción:
- **Dashboard** (#a855f7 → #d946ef) · **Empresas** (#3b82f6 → #1e40af) · **Clientes** (#14b8a6 → #0d9488) · **Proyectos** (#8b5cf6 → #6d28d9) · **Facturas** (#22c55e → #15803d) · **Equipo** (#ec4899 → #be185d)
- **Costos — Índigo** (#6366f1 → #4338ca)
- **Contactos / Ventas** (#0ea5e9 → #0369a1) · **Cotizaciones / Plantillas** (#06b6d4 → #0e7490)
- **Producción, Pautas, Campañas, Gráficas — Rosa** (#f43f5e → #be123c); el PDF de pauta usa el mismo par.
- **Reportes / Asistente** (#7c3aed → #4c1d95) · **Configuración / Papelera** (#6b7280 → #374151)

### Semáforo financiero
Colores con significado fijo, idénticos en todo el sistema —badges de estado, KPIs, ROI—:
- **Pagada / positivo** (#22c55e): verde.
- **Pendiente** (#eab308): amarillo. **Enviada** en azul (#3b82f6) cuando convive con pendiente.
- **Vencida / negativo** (#ef4444): rojo.

### Neutral
Escala `neutral` de Tailwind; **700–950 están redefinidos** con un tinte vino y **500 depende del tema**:
- **Fondo** (claro #fafafa `neutral-50` / oscuro #13090a `neutral-950`). Sidebar y header oscuro usan `neutral-950` (ya no negro puro). Las pantallas de auth son la excepción: fondo vino fijo (ver "Pantallas de autenticación").
- **Superficie** (claro #ffffff / oscuro #1f1214 `neutral-900`): tarjetas, inputs, modales.
- **Tinta** (claro `neutral-900` / oscuro #fafafa `neutral-50`).
- **Tinta apagada** (`neutral-500`: #737373 en claro, #909090 en oscuro vía `--neutral-500`; `neutral-600` / `neutral-400` para etiquetas).
- **Borde / divisor** (claro #e5e5e5 `neutral-200` / oscuro #331f21 `neutral-800`; #4b3537 `neutral-700`).

### Named Rules
**La Regla del Color con Trabajo.** Ningún color decora. Naranja = acción, color del módulo = navegación, semáforo = estado financiero, vino/crema = marca. Si un color no comunica ninguna de esas cuatro cosas, sobra: usa neutro.

> **Excepción consciente — íconos de KPI del Dashboard.** Las tarjetas KPI del Dashboard usan íconos con color (verde, naranja, azul, teal, etc.) de forma deliberada; el valor NO lleva semáforo. Es una decisión de diseño tomada y confirmada por el dueño, no slop. No la marques como pendiente ni propongas "neutralizar los íconos / mover el semáforo al valor" en futuros critiques de esta pantalla.

**La Regla del AA.** Todo texto normal pasa 4.5:1 en ambos temas. Por eso existen `naranja-hondo`/`naranja-claro`, `--neutral-500` por tema, la leyenda de gráficas en neutro (el color de la serie va en el ícono) y los encabezados de kanban en tonos 600/700 bajo texto blanco. Texto terciario: `neutral-500`, nunca `neutral-400` en tema claro (2.5:1). Deuda conocida: los textos en color de módulo (`text-[color:var(--accent-from)]`) no pasan en todos los módulos/temas.

**La Regla del Gradiente Único.** El degradado vivo es el de acción (`--accent-grad`) y el tinte sutil del banner del módulo. Prohibido el texto con `background-clip: text` y el gradiente morado decorativo de relleno.

## 3. Typography

**Display / Body / Label Font:** Poppins (con `system-ui, -apple-system, sans-serif`), cargada desde Google Fonts en **400, 500 y 600**.

**Character:** Una sola familia geométrica. La jerarquía se gana con tamaño, peso y tracking negativo en los títulos. Los números usan `tabular-nums` para que el dinero alinee en columnas. Como solo se cargan tres pesos, `tailwind.config.js` mapea `font-bold`, `font-extrabold` y `font-black` a 600: el navegador nunca sintetiza negritas falsas.

Los PDF del servidor (pdfkit) usan **Inter** embebida (`server/assets/fonts`, licencia OFL); los correos usan la pila de sistema.

### Hierarchy
- **Display** (600, 30px, lh 1.15, tracking -0.02em): el `<h1>` de cada vista (token `text-titulo`). En móvil baja a 24px.
- **Headline** (600, 28px, lh 1.2, tracking -0.01em): `<h2>` (token `text-subtitulo`).
- **Title** (600, 20px, lh 1.25): títulos de modal y subsecciones.
- **Body** (400, 14px, lh 1.5): texto base de tablas, formularios y prosa.
- **Label** (500, 12–14px): etiquetas de campo (`.etiqueta`), metadatos, subtítulos de KPI.

### Named Rules
**La Regla de Una Sola Voz Tipográfica.** Poppins y solo Poppins en la interfaz. La variedad viene del peso (400/500/600), no de una segunda familia.

**La Regla del Número Alineado.** Todo dato monetario o numérico en tablas y KPIs usa `tabular-nums`.

## 4. Elevation

Sistema **lifted con tinte**: la profundidad se construye con sombras suaves y difusas con tinte (`rgb(30 30 60 / …)`), nunca negro/gris puro. En modo oscuro la elevación se apoya además en el salto tonal entre fondo (`neutral-950`) y superficie (`neutral-900`). El "glass" (blur + translúcido) existe pero es excepcional: solo headers y paneles flotantes.

### Shadow Vocabulary
- **suave** (`0 4px 20px -4px rgb(30 30 60 / 0.10), 0 2px 8px -2px rgb(30 30 60 / 0.06)`): botones primarios y elementos interactivos en reposo.
- **tarjeta** (`0 8px 30px -8px rgb(30 30 60 / 0.12), 0 2px 10px -4px rgb(30 30 60 / 0.06)`): tarjetas y KPIs (`.tarjeta`).
- **flotante** (`0 16px 50px -12px rgb(20 20 50 / 0.30)`): modales, dropdowns y paneles separados del plano.

### Named Rules
**La Regla del Tinte.** Las sombras nunca son grises puras. Una sombra gris plana es el tell del "app de 2014".

## 5. Components

### Buttons
- **Shape:** squircle (radio 1.25rem, `rounded-2xl`).
- **Primary** (`.boton`): relleno `var(--accent-grad)` (naranja Toro), texto blanco, peso 600, padding 10px 16px, sombra `suave`. Igual en todos los módulos. Las pantallas de auth tienen su propio botón (píldora crema, ver "Pantallas de autenticación").
- **Hover / Focus:** `brightness-105` + `translateY(-1px)`; al `active` vuelve a 0. Deshabilitado: opacidad 40%, sin lift.
- **Secondary** (`.boton-secundario`): borde neutro, fondo translúcido (`bg-white/70 dark:bg-neutral-900/70`), sin degradado.
- **Toggles / segmentos:** el activo usa `var(--accent-grad)` + texto blanco; los inactivos, borde neutro.

### Chips / Badges
- **Style** (`Badge`): pastilla, texto 12px peso 500, fondo en tinte suave del color de estado (ej. `bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300`).
- **Badge de marca** (tipo RECURRENTE, rol ADMIN): `bg-toro-naranja/15 text-toro-naranja-hondo dark:text-toro-naranja-claro`.
- **State:** semáforo fijo — pagada=verde, enviada=azul, pendiente=amarillo, vencida=rojo. `EstadoDropdown` convierte el badge en disparador clickeable estilo Notion.

### Cards / Containers
- **Corner Style:** squircle (radio 1.5rem, `rounded-3xl`).
- **Background:** superficie (`bg-white dark:bg-neutral-900`).
- **Shadow Strategy:** sombra `tarjeta`. Tarjetas anidadas: prohibidas.
- **Border:** 1px (`border-neutral-200/70 dark:border-neutral-800`).
- **Internal Padding:** 1.25rem (`p-5`).

### Inputs / Fields
- **Style** (`.campo`): ancho completo, radio 1rem (`rounded-xl`), fondo superficie, borde neutro 1px, padding 10px 14px.
- **Focus:** anillo de 2px y borde en `toro-naranja`; sin outline nativo.
- **Label:** `.etiqueta` encima, 14px peso 500, `neutral-600` / `neutral-400`.

### Navigation
- **Sidebar:** siempre oscuro (`neutral-950`), vertical, 192px expandido / 52px riel de solo íconos en escritorio, transición de ancho 200ms; drawer en móvil (<1024px). Marca arriba: "Sistema Toro" en crema + "Toro Content Factory" (o el logo para modo oscuro si se subió en Configuración). Ítems inactivos en `neutral-400`; el **activo** lleva `bg-toro-naranja/15` y texto `toro-naranja-claro`. Títulos de sección en `neutral-400` (el sidebar no cambia con el tema).
- **Encabezado de vista** (`.encabezado`): banner slim con tinte translúcido sutil del degradado del módulo (10% claro / 16% oscuro), squircle, con el ícono (26px, color `from` del módulo) y el título a la izquierda y la acción a la derecha.

### Kanban (`Tablero.jsx`, compartido por Ventas, Contactos y Producción)
Encabezados de columna con fondo sólido de estado y texto blanco, en tonos elegidos para AA (600/700: `amber-700`, `emerald-700`, `green-700`, `rose-700`, `orange-700`, `neutral-600`…).

### Signature Component — KPI Card
`KpiCard`: tarjeta compacta con etiqueta pequeña (tinta apagada) + valor grande en `tabular-nums`, opcional color de valor (semáforo) y barra de progreso. Nunca se infla a la plantilla hero-metric.

### Gráficas
Recharts con tokens de tema en `components/charts/` (superficie `#1f1214` en oscuro). En el Dashboard (copia propia de los tokens) la serie Recurrente es naranja Toro, Proyecto azul y Variable lima; el texto de la leyenda es neutro.

## 6. Motion

Motion sobrio y físico, al servicio del carácter táctil del North Star:

- **Curva de la casa:** `cubic-bezier(0.23, 1, 0.32, 1)` para hover/entradas de UI. Duraciones < 300ms (hover 150ms, entradas 180ms).
- **Solo transform y opacity** (GPU). Nunca animar `width/height/padding`.
- **Hover solo donde hay cursor:** los efectos de hover van dentro de `@media (hover: hover) and (pointer: fine)`.
- **`prefers-reduced-motion`:** toda animación lo respeta; se apaga el transform y quedan solo transiciones de color/sombra.
- **Patrón de tarjeta interactiva** (`.kanban-card`, `.kpi-card` en index.css): lift `translateY(-2px)` + sombra `flotante` + borde tintado con `--accent-from` al 40%.
- **dnd-kit es dueño del transform durante el drag.** Prohibido superponer animaciones sobre nodos arrastrables; el feedback de drag vive en el overlay (sombra flotante + ring + rotación 1.5°).
- **Gráficas (Recharts):** entrada 700ms ease-out en el Dashboard, desactivada con reduced-motion. En Gráficas (Marketing) la animación va **apagada a propósito**: el export a PDF usa html2canvas y capturaría un frame a mitad de transición.

## 7. Iconography

- **lucide-react** exclusivamente para íconos de UI (line icons, stroke 2). Tamaños: 14px (acciones de fila), 16px (utilitarios), 18px (sidebar), 20px (KPI), 26px (encabezado de vista).
- Favicon: silueta del toro crema `#F2D69D` sobre cuadro redondeado vino `#500711` (`client/public/favicon.svg` + ico, PNG 16/32, apple-touch-icon y los íconos Android del `site.webmanifest`, `theme_color` `#500711`). La pestaña dice "Toro CRM" (`<title>` de `index.html`; ninguna página cambia `document.title`). Dentro de la app el nombre sigue siendo "Sistema Toro". Los logos de la app se suben desde Configuración (versión clara y oscura).
- Emojis solo en contenido (emails de notificación, chips puntuales), nunca como íconos de UI funcional.

## 8. Do's and Don'ts

### Do:
- **Do** usar `var(--accent-grad)` / `toro-naranja` para toda acción, y `--accent-from` / `--accent-to` solo para navegación (encabezado, enlaces, bordes).
- **Do** usar esquinas squircle (1–1.5rem) en botones (`rounded-2xl`), inputs (`rounded-xl`) y tarjetas (`rounded-3xl`).
- **Do** usar las sombras con tinte (`suave` / `tarjeta` / `flotante`).
- **Do** aplicar el semáforo financiero de forma consistente: verde pagada, azul enviada, amarillo pendiente, rojo vencida.
- **Do** verificar 4.5:1 en ambos temas al introducir un color de texto; para texto naranja usa `naranja-hondo` sobre tintes claros y `naranja-claro` sobre oscuro.
- **Do** alinear todo dato monetario con `tabular-nums` y reusar los tokens existentes (`.boton`, `.campo`, `.tarjeta`, `KpiCard`, `Badge`, `EstadoDropdown`, `Modal`) antes de inventar.
- **Do** dar tema claro y oscuro a cada superficie nueva y respetar `prefers-reduced-motion`.

### Don't:
- **Don't** usar naranja como color de módulo, ni el color del módulo como relleno de botones.
- **Don't** usar oliva como texto.
- **Don't** construir un ERP corporativo anticuado ni caer en el SaaS genérico con IA (cards idénticas, gradientes morados decorativos, hero-metric, eyebrows tracking-wide, `background-clip: text`).
- **Don't** recargar el dashboard: el color tiene rol o no va.
- **Don't** usar `border-left` / `border-right` > 1px como franja de acento en tarjetas, listas o alertas.
- **Don't** anidar tarjetas ni usar glassmorphism por defecto (`.glass` es solo para headers/paneles flotantes).
- **Don't** sumar una segunda familia tipográfica en la interfaz ni cargar pesos de Poppins fuera de 400/500/600.

## Pantallas de autenticación

Login, recuperar, restablecer y crear contraseña comparten `components/AuthShell.jsx` y
`components/auth.css` (todo bajo `.toro-auth`, sin Tailwind ni estilos globales). Son la
**excepción consciente** al resto del sistema: pura marca. Referencia visual: un sign-in de
21st.dev con una tecla bajo un haz de luz, reconstruido por completo con la marca Toro.

- **Escena:** piso vino (`#6B0F1A` → `#500711` → `#2B0308`, sin negro), haz de luz crema,
  polvo crema en canvas (≤ 60 partículas, se pausa con la pestaña oculta), cono de sombra
  `#2B0308` detrás del formulario, viñeta y grano. Fondo fijo: no sigue el tema claro/oscuro
  (no hay toggle). Sin ondas en el piso.
- **La tecla:** gradiente vino con highlights crema, brillo (sheen) y caída de entrada. Adentro,
  el toro animado (`assets/toro-animado.svg`, inline, relleno crema `#F2D69D` → `#D9B97A`):
  rasca con la pezuña, baja la cabeza y la mece. Sus keyframes, clip-paths y
  transform-origins (prefijo `tb-`, clase `.toro-bull`) viven dentro del SVG y están
  verificados cuadro por cuadro para que no se abran las uniones: no editarlos. Sin línea de
  luz ni punto naranja. La tecla se inclina con el puntero (`--lx`/`--ly`, lerp 0.08). El toro
  es decorativo (`aria-hidden`).
- **Encabezado:** el logo TORO + CONTENT FACTORY (`assets/toro-logo-crema.svg`, inline) en un
  `<h1 aria-label="Toro Content Factory">`, 280 px de ancho (230 px en pantallas bajas, 220 px
  en móvil). Debajo, un `<h2>` con la pantalla ("Iniciar sesión en Toro", "Recuperar
  contraseña"…) y, si hace falta, un párrafo de apoyo.
- **Tipografía:** Poppins 400/600/700 (700 solo en el botón de auth).
- **Botón:** píldora crema con texto vino 700 (10.8:1), destello en loop y spinner al cargar.
- **Campos:** rectangulares, fondo vino translúcido, borde crema 20 %, foco `#EA8458`.
  "¿Olvidaste tu contraseña?" va centrado respecto al ancho de los campos.
- **Contraste**, medido sobre el fondo más claro donde puede caer cada texto (el centro del
  piso, sin sombra): subtítulo (h2) y labels 8.7:1, texto de apoyo y enlaces (crema 82 %)
  6.3:1, placeholder (crema 78 %) 6.4:1, error `#FFB4A8` 6.2:1, foco 4.7:1. El "CONTENT
  FACTORY" naranja del logo da 2.7:1 en el peor caso: es parte del logotipo (exento de AA) y
  el nombre lo lleva el `aria-label`. Si se aclara el piso, re-medir.
- **Movimiento:** transform/opacity/filter, incluidas las animaciones internas del toro.
  `prefers-reduced-motion`: escena estática (el toro queda quieto), sin canvas animado, sin
  inclinación y sin intro. El contenedor usa `overflow: clip` (con
  `hidden`, el foco o `scrollIntoView` desplazaban la escena).
