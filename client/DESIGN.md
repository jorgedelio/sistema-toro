---
name: Sistema Toro — Toro Glass
description: Panel de mando interno de Toro Content Factory — vidrio crema/vino sobre un fondo de manchas de marca, píldoras, vino para la acción e íconos de módulo neutros en chips de vidrio.
colors:
  toro-vino: "#500711"
  toro-crema: "#F2D69D"
  toro-naranja: "#C84D19"
  toro-oliva: "#947C22"
  tg-ink-claro: "#2B0308"
  tg-ink-oscuro: "#FBF0DC"
  tg-muted-claro: "#5E3B33"
  tg-muted-oscuro: "#DCC6A2"
  tg-primary-claro: "#500711"
  tg-primary-oscuro: "#F2D69D"
  tg-accent-claro: "#C84D19"
  tg-accent-oscuro: "#E8703F"
  tg-accent-text-claro: "#9A3A12"
  tg-accent-text-oscuro: "#F29368"
  tg-success-claro: "#4A5A0E"
  tg-success-oscuro: "#CDBB5E"
  tg-warning-claro: "#7E4E00"
  tg-warning-oscuro: "#F5BC62"
  tg-danger-claro: "#A0260F"
  tg-danger-oscuro: "#FF9277"
  tg-info-claro: "#6B1E2A"
  tg-info-oscuro: "#F4B9C1"
  tg-surface-claro: "#FBF3E4"
  tg-surface-oscuro: "#2A0A10"
  tg-base-claro: "#F3E6CC"
  tg-base-oscuro: "#170509"
typography:
  vista:
    fontFamily: "Poppins, system-ui, -apple-system, sans-serif"
    fontSize: "clamp(1.75rem, 2.9vw, 2.75rem)"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-0.045em"
  cifra:
    fontFamily: "Poppins, system-ui, -apple-system, sans-serif"
    fontWeight: 700
    letterSpacing: "-0.05em"
  body:
    fontFamily: "Poppins, system-ui, -apple-system, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Poppins, system-ui, -apple-system, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  pildora: "999px"
  escenario: "32px"
  panel: "22px"
  campo: "14px"
---

# Design System: Sistema Toro — "Toro Glass"

## 1. Overview

**Creative North Star: "El panel de mando de vidrio"**

El interior del CRM es una sola escena: un **fondo fijo de manchas de marca** (vino, naranja, crema, oliva + grano sutil), y encima, **vidrio**: una barra superior en píldora, un sidebar flotante y un "escenario" grande donde vive cada vista. Dentro del escenario las superficies son **translúcidas pero sin blur** (paneles, métricas, filas). El lenguaje visual sale de la referencia *glassy dashboard* (21st.dev), adaptado a la paleta Toro y a datos reales.

El registro sigue siendo **producto**: dinero, IVA/ISR, fechas y estados de cobro se leen primero. Rechaza lo mismo que antes: el ERP gris anticuado, el SaaS genérico con IA (gradientes morados decorativos, texto con gradiente, eyebrows tracking-wide) y el dashboard recargado.

**Key Characteristics:**
- Claro = vidrio crema con tinta vino `#2B0308`; oscuro = vidrio vino con texto crema.
- Acción primaria **vino** (claro) / **crema** (oscuro). El naranja es acento de gráficas y piezas grandes, no de texto pequeño.
- Píldoras: botones, inputs de filtro, segmentados, ítems del sidebar, barra superior.
- Poppins 400/500/600 y **700 solo para cifras** (`.tg-cifra`, `.tg-metrica-valor`). `tabular-nums` global.
- Todo texto pasa **WCAG AA** en ambos temas, calculado contra el peor fondo posible (ver §2.6).

## 2. Color — tokens `--tg-*`

**Dónde viven:** `client/src/theme/toro-glass.css` (único archivo de tokens y clases de vidrio; lo importa `index.css` en su primera línea). Tailwind los expone como `tg.*` (`text-tg-muted`, `bg-tg-danger/10`, `border-tg-line`…) y la escala `neutral` es un **alias** de `--n-50…950` (canales RGB por tema), así que el código viejo con `neutral-*` hereda el tinte Toro en ambos temas. Las variables con sufijo `-rgb` permiten opacidad (`rgb(var(--tg-danger-rgb) / 13%)`).

### 2.1 Tinta y líneas
| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--tg-ink` | #2B0308 | #FBF0DC | Texto principal |
| `--tg-muted` | #5E3B33 | #DCC6A2 | Texto secundario, ejes de gráficas |
| `--tg-line` | vino 15% | crema ~14% | Divisores, bordes de campo |
| `--tg-rim` / `--tg-gloss` | crema translúcido | crema tenue | Canto de luz del vidrio |

### 2.2 Superficies
| Token | Uso | Blur |
|---|---|---|
| `--tg-rail` | Barra superior y sidebar | 18px |
| `--tg-frame` | Escenario (`.tg-escenario`) | 14px |
| `--tg-card` | `.tarjeta` / `.tg-panel` / `.tg-metrica` | **no** |
| `--tg-raised` | Botón secundario, ítem elegido, `.tg-elevada` | no |
| `--tg-inner` | Cabeceras de tabla, hover de fila, chips | no |
| `--tg-surface` | Superficie **sólida**: menús, tooltips, toasts, export PDF, `tfoot` | — |

### 2.3 Acción y acento
- **Primario** `--tg-primary` (#500711 / #F2D69D) con `--tg-primary-ink` (#FBF1DE / #3A0510). `.boton`, segmento activo, avatar.
- **Acento** `--tg-accent` (#C84D19 / #E8703F): series de gráficas, puntos de estado, contador de la campana, borde de foco. **Nunca texto pequeño.**
- **Texto de acento** `--tg-accent-text` (#9A3A12 / #F29368): enlaces y opción elegida en menús. **Foco** `--tg-focus` = mismo valor.
- `--accent-grad` se conserva solo como alias (claro: vino; oscuro: naranja hondo con texto blanco).

### 2.4 Semántica (estados)
`--tg-success / warning / danger / info` (+ `-rgb`): claro #4A5A0E · #7E4E00 · #A0260F · #6B1E2A; oscuro #CDBB5E · #F5BC62 · #FF9277 · #F4B9C1. Derivadas de la paleta (oliva, ocre, naranja-rojo, vino), **no** de los verdes/rojos de Tailwind. Se usan como texto sobre su propio tinte al 13% (`.tg-estado`) o como color de cifras (negativos en `danger`).

### 2.5 Color por módulo (navegación)
**Ya no hay color por módulo.** `theme/modulos.js` solo declara nombre e ícono lucide por ruta (y `MODULO_POR_MODELO` para la papelera); `--accent-from/to` y los pares de color se eliminaron. Los íconos de módulo son monocromáticos (`currentColor` = tinta del tema) dentro de un chip de vidrio neutro (`.tg-chip-icono`, ver §5). Las gráficas no usaban esos colores: sus series salen de `useChartTheme().COLORES`.

### 2.6 Contraste verificado (peor caso)
Método: se compone la mancha más desfavorable del fondo → alfa del escenario → alfa de la tarjeta, y se mide texto contra cada capa. Valores mínimos (barra · escenario · tarjeta · elevada):

| Texto | Claro | Oscuro |
|---|---|---|
| ink | 13.3 · 12.7 · 15.8 · 17.4 | 15.4 · 15.1 · 14.3 · 12.1 |
| muted | 6.9 · 6.6 · 8.2 · 9.1 | 10.5 · 10.3 · 9.7 · 8.2 |
| accent-text | 5.0 · 4.7 · 5.9 · 6.5 | 7.6 · 7.4 · 7.0 · 5.9 |
| success | 5.4 · 5.1 · 6.4 · 7.1 | 9.0 · 8.8 · 8.3 · 7.1 |
| warning | 5.0 · 4.8 · 5.9 · 6.6 | 10.2 · 9.9 · 9.4 · 8.0 |
| danger | 5.3 · 5.1 · 6.4 · 7.0 | 8.0 · 7.8 · 7.4 · 6.3 |
| info | 8.1 · 7.7 · 9.6 · 10.6 | 10.4 · 10.2 · 9.6 · 8.2 |
| neutral-400 (#6E4E44 claro) | escenario 5.0 · tarjeta 6.2 · sólida 6.7 | — |

Badges sobre su tinte: 4.9–7.6 (claro), 5.4–7.1 (oscuro). Botón primario 13.6 / 12.3; peligro 6.7 / 8.0; foco 5.9 / 7.0. Series de gráficas ≥ 3:1 contra la tarjeta (claro: naranja 3.9, vino 12.8, oliva 4.7, ocre 3.5; oscuro: naranja 5.2, rosa-vino 7.3, oliva 8.3, crema 11.4). Script de referencia: componer igual que arriba antes de aprobar un color nuevo.

### Named Rules
**La Regla del Color con Trabajo.** Vino/crema = marca y acción; naranja = acento de datos y piezas grandes; semántica = estado; los íconos de módulo son neutros (orientan por forma, no por color). Si un color no hace ninguna de esas cosas, sobra.

**La Regla del AA en el peor fondo.** Un color de texto se aprueba midiendo contra la mancha más desfavorable compuesta con las alfas reales, no contra el color "base". Texto naranja pequeño: siempre `--tg-accent-text`.

**La Regla del Gradiente Único.** Los únicos degradados son el fondo de manchas, la métrica destacada (`data-tono="vino|naranja"`) y los rellenos de área de las gráficas. Prohibido `background-clip: text` y gradientes decorativos.

## 3. Typography

Poppins (Google Fonts 400/500/600/700). `tailwind.config.js` sigue mapeando `font-bold/extrabold/black` a 600; el **700** se aplica explícito solo en `.tg-cifra` y `.tg-metrica-valor`. `tabular-nums` está en `body`.

- **Vista** (`.tg-vista-cabeza h1`): 600, `clamp(1.75rem, 2.9vw, 2.75rem)`, tracking -0.045em, lh 1.05.
- **Cifra hero** (`.tg-cifra`): 700, grande, tracking negativo; unidad aparte en `.tg-unidad` (chip "GTQ").
- **Valor de métrica** (`.tg-metrica-valor`): 700, `clamp(1.125rem, 1.5vw, 1.625rem)`, `overflow-wrap: anywhere`.
- **Panel** (`.tg-panel-cabeza h2`): 600, ~1rem; subtítulo en `--tg-muted` 12px.
- **Body** 14px/400; **label** (`.etiqueta`, cabeceras de tabla) 12px/500.

Los PDF del servidor (pdfkit) siguen en **Inter** embebida.

## 4. Superficies, blur y elevación

**Regla del blur:** `backdrop-filter` **solo en superficies grandes**: barra superior, sidebar, escenario, modales (`.tg-dialogo`, 20px), capas (`.tg-capa`, 6px) y menús flotantes (`.tg-menu`, 18px). Tarjetas, filas, métricas y tarjetas de kanban **no** llevan blur (rendimiento y legibilidad).

**Profundidad:** cada superficie de vidrio combina canto de luz superior (`--tg-edge-light` / `--tg-gloss`), sombra inferior con tinte vino (`--tg-shadow-rgb`, nunca gris) y radio generoso (escenario 32px, paneles 22px, píldoras 999px). Sombras Tailwind `suave / tarjeta / flotante` usan el mismo tinte.

**Fondo (`.tg-fondo`):** fijo, 4 radiales de marca + grano SVG (feTurbulence). Deriva lenta de 70s; apagada con reduced-motion.

### 4.1 Capas (z-index) y la regla del Portal

**La Regla del Portal: toda capa flotante va en `<Portal>` (`document.body`).** Barra superior, sidebar y escenario llevan `backdrop-filter`, que crea un contexto de apilamiento propio y un bloque contenedor para los `fixed`: un menú que viva dentro queda recortado o tapado por lo que viene después en el DOM (así se escondían la búsqueda y el menú de usuario detrás del escenario). Nada flotante se monta dentro de `.tg-app`.

Escala única, en `theme/toro-glass.css` (`:root`). Nunca un `z-[…]` ni un número suelto:

| Token | Valor | Qué |
|---|---|---|
| `--tg-z-base` | 0 | escenario |
| `--tg-z-sidebar` | 20 | sidebar de escritorio |
| `--tg-z-topbar` | 30 | barra superior |
| `--tg-z-dropdown` | 1000 | menús, popovers, comboboxes, hojas inferiores (`Flotante`) |
| `--tg-z-drawer` | 1100 | cajones (`Cajon`) y sidebar móvil (su capa va en 1099) |
| `--tg-z-modal` | 1200 | `Modal`, búsqueda ⌘K, confirmaciones |
| `--tg-z-dropdown-en-capa` | 1250 | menú abierto desde dentro de un modal o cajón (se detecta solo) |
| `--tg-z-toast` | 1300 | toasts |
| `--tg-z-tooltip` | 1400 | etiqueta `.lgs-chip` de la sidebar colapsada |
| `--tg-z-carga` | 2000 | pantalla de carga inicial |

Barra, sidebar y escenario viven dentro de `.tg-marco` (z-index 1): sus valores solo los ordenan entre ellos; todo lo que está en portal queda por encima.

**Piezas** (`components/ui/Capas.jsx`):
- `Portal`: `createPortal` a `document.body` envuelto en `.tg-capas` (`display: contents`, hereda tinta, foco y casillas del sistema).
- `Flotante`: panel posicionado respecto de su disparador con `getBoundingClientRect()`, recalculado en scroll (captura), resize y ResizeObserver. Abre abajo y, si no cabe y arriba hay más espacio, arriba; limita su alto al espacio disponible. `alinear="inicio|fin"`; si no cabe a la derecha se alinea a la izquierda. `ancho="ancla"` para comboboxes. Si el disparador sale de la zona visible de un contenedor con scroll, el panel se oculta. `hoja`: en < 640px se abre como hoja inferior de ancho completo con capa (menú de usuario y notificaciones).
- Comportamiento común: Esc (en captura: dentro de un modal cierra solo el menú) y clic afuera cierran; el foco vuelve al disparador si estaba en el panel; los menús enfocan su primer ítem al abrir y se recorren con ↑/↓/Inicio/Fin; los comboboxes dejan el foco en el input y ↓ entra a la lista (↑ en el primero vuelve al input). El disparador lleva `aria-expanded` y `aria-controls` (solo abierto) y `aria-haspopup`.
- Usan `Flotante`: menú de usuario, notificaciones, `EstadoDropdown`, `CalcDropdown`, menú de notas, comprobantes de costos, rango del Dashboard, `ClienteCombobox`, `ClienteAutocomplete` y los buscadores de asociar en los cajones. En `Portal` directo: `Modal`, `Cajon`, búsqueda ⌘K, toasts (`.tg-toasts`), etiqueta `.lgs-chip` de la sidebar colapsada.
- El vidrio se mantiene (`.tg-menu`, `.tg-dialogo`, `.tg-cajon` con `backdrop-filter`): en el body el desenfoque toma la página real de atrás.
- Los `<select>` nativos (filtros de año, mes, etapa…) dibujan su lista con el sistema: nunca quedan tapados.
- Gráficas: el tooltip de recharts se queda dentro de la gráfica y se voltea solo junto al borde; no necesita portal.

**Overflow del layout (revisado):** `.tg-app` (`overflow: hidden`, alto 100svh), `.tg-sidebar` (`hidden`: recorta canvas y radio), `.tg-escenario-scroll` y `.tg-cajon-cuerpo` (`auto`: son las zonas con scroll) y `.tg-cajon` en sm+ (`hidden`: radio). Ninguno tiene que dejar sobresalir nada: lo que sobresale va en portal.

## 5. Components

Todo vive en `toro-glass.css` (clases) y en los componentes compartidos; ninguna página duplica estilos de vidrio.

- **Layout** (`components/layout/Layout.jsx`): `.tg-app > .tg-fondo + .tg-marco > header.tg-top + .tg-cuerpo (aside.tg-sidebar + main.tg-escenario)`.
  - **Barra superior** `.tg-top`: logotipo TORO sin slogan (`.tg-marca`, enlace al Dashboard con `aria-label="Toro CRM — ir al inicio"`; `<img>` decorativa de 27px de alto, 22px en móvil): `assets/toro-wordmark-vino.svg` en claro, `assets/toro-wordmark-crema.svg` en oscuro, según `TemaContext` · píldora de búsqueda `.tg-ask` (abre el diálogo de búsqueda global; ⌘K / Ctrl K) · tema, campana, usuario.
  - **Sidebar** = `SidebarSpotlight` (ver abajo): grupos General/ERP/Comercial/Marketing/Inteligencia, ítems de 44px con chip de ícono, colapsable a riel de 72px; drawer `< 1024px` (Esc cierra) con la misma navegación.
- **SidebarSpotlight** (`components/layout/SidebarSpotlight.jsx`, adaptación vertical de `.referencias/liquid-glass-spotlight-navigation.tsx`, MIT, Troy Lorents). Clases `.lgs-*` en `toro-glass.css`. Dos señales separadas:
  - **Marcador** (`.lgs-marcador`): gota de vidrio crema bajo el ítem de la ruta actual (`aria-current` de `NavLink`, nunca estado propio). Solo se mueve al navegar: transición de `translate` + `block-size`/`inline-size` (.46s) y un aplastado en Y al aterrizar (WAAPI, 520ms). Resize y colapsar lo colocan sin transición. Vive dentro de la lista con scroll, así que la acompaña sin JS. Colapsada: cuadrado redondeado de 44px (radio 14px) centrado en el ícono. Rutas sin ítem (Configuración, Papelera): sin marcador y la luz se apaga.
  - **Luz** = solo la franja `.lgs-fuente` (dentro de `.lgs-fx`): 3×40px en el borde izquierdo (el alto de un ítem), con un glow mínimo pegado a ella (≤ 6px). Sin cono, resplandor ni halo sobre la lista. Sigue la Y del puntero (o del foco de teclado) y aclara los ítems cercanos con `--lgs-lit` (0–1) según la distancia en Y: texto e ícono pasan de `--tg-muted` a `--tg-ink`, sin fondo iluminado. Los títulos de grupo no se encienden. Al salir vuelve al marcador y queda a media potencia. Recortada a la sidebar. En táctil no hay luz de puntero (el cajón móvil igual muestra la luz en reposo).
  - **Vidrio** (`.lgs-surface`): crema `--tg-rail` (66 %) en claro, vino (70 %) en oscuro, `blur(18px)`. En Chromium, lente de borde (`useLenteBorde`: mapa de desplazamiento SVG por canal, `data-lente`, blur baja a 8px, recorte `clip-path` del propio contorno); el mapa solo se rehace cuando el tamaño se asienta (160ms tras el último resize). El resto de navegadores y los modos sólidos quedan con el blur.
  - **Colores**: franja crema cálida en claro (`--lgs-beam-rgb: 255 222 160`) con un filo vino de 1px (`--lgs-filo`, 30 %) para que se lea sobre el vidrio crema; blanco cálido en oscuro, sin filo y al 90 % (`--lgs-k-fuente`). Marcador crema casi blanco (claro) / crema 13 % (oscuro), sin reflejo especular arriba: fondo de vidrio, borde y sombra. El texto en reposo es `--tg-muted` (≥ 6.6:1); el activo, `--tg-ink` 600.
  - **Colapsada**: el texto se oculta solo a la vista (sigue siendo el nombre accesible) y la etiqueta `.lgs-chip` viaja a la derecha de la luz, en `Portal` (`--tg-z-tooltip`); el componente escribe su texto y posición por cuadro, sin renders de React.
  - **Teclado**: ↑/↓ con vuelta, Inicio/Fin; Enter navega; foco visible estándar (`--tg-focus`). La luz y la etiqueta siguen al foco (también tras el scroll que provoca el foco). Al abrir el cajón móvil, el ítem activo se desplaza a la vista.
  - **Insignia** lista pero sin datos: un enlace de `SECCIONES` acepta `insignia` (texto) → punto `--tg-danger` en el chip y nombre accesible "Facturas, 2 vencidas".
  - **Rendimiento**: sin WebGL, canvas de dibujo ni física. La geometría se mide en resize/ruta/scroll; cada cuadro solo escribe variables (sin lecturas de layout) y la franja es de tamaño fijo (solo `translate`/`opacity`). El rAF corre solo mientras la franja se desliza (exp. 70ms): **en reposo, 0 cuadros** (medido: 0 en 3s quieto, afuera o con el puntero detenido adentro; ~72 cuadros por un barrido de 3 posiciones; 0 tareas largas).
  - **Preferencias**: `prefers-reduced-motion` → la luz salta y el marcador no viaja ni se aplasta. Transparencia reducida / más contraste / colores forzados → vidrio sólido `--tg-surface` sin lente y marcador opaco `--tg-pick` (texto `--tg-pick-ink`); en colores forzados además se ocultan franja y marcador (el ítem actual lleva contorno `Highlight`) y los enlaces van en `LinkText`.
- **Chip de ícono** (`.tg-chip-icono`, `chico` = 30px): vidrio neutro con borde de luz arriba y sombra interna abajo; el ícono es `currentColor`. Lo comparten (con su tamaño propio) `.tg-vista-icono`, `.tg-metrica-icono`, la búsqueda ⌘K, la papelera y la sidebar. Activo (`data-vivo`) o hover: chip más luminoso (`--tg-raised`) e ícono a escala 1.06. Nunca color de módulo.
- **PantallaCarga** (`components/PantallaCarga.jsx`): overlay de pantalla completa solo en la carga inicial o al refrescar (cualquier ruta, login incluido), nunca en navegaciones internas. Es el `GlassIconReveal` de la web de Toro (`~/páginas-web/Toro/components/ui/liquid-glass-logo-reveal.tsx`, tipos quitados, `cn` → `unirClases`, prop `onFin`) con la misma configuración de `components/site/intro.tsx` y el degradado `.intro-gradient` (acá `.tg-carga`). La app monta detrás en paralelo; sale con fundido de 300ms cuando terminó la animación (`loop={false}`) **y** la sesión se resolvió, y se desmonta (libera el WebGL2). Clic o Esc la saltan; tope de 8s. Reducir movimiento: ícono quieto ~500ms y fundido. `role="status"` + `aria-live="polite"` con "Cargando Toro CRM" oculto; `#root` lleva `aria-busy="true"` mientras se ve. `index.html` pinta el `<html>` del color base (vino `#500711` / crema `#F2D69D`) para que no haya destello antes de React; el overlay quita ese fondo al terminar.
- **Encabezado de vista** (`Titulo` → `.tg-vista-cabeza`): chip de ícono del módulo 44px, h1 grande, `descripcion` opcional, acciones a la derecha (debajo en móvil).
- **Panel** (`Panel`): `.tarjeta` + `.tg-panel-cabeza` (título, subtítulo, acción).
- **Botones**: `.boton` (primario), `.boton-secundario` (elevado), `.boton-peligro`; píldoras de 40px. `.tg-icono-boton` 44px (`.chico` 40px) para acciones de ícono, incluidas las de fila (`BotonesFila`: lápiz, papelera, duplicar).
- **Segmentado** (`Segmentado` → `.tg-segmento`, `aria-pressed`): períodos y filtros cortos.
- **Campos**: `.campo` (40px, radio 14, foco = borde + anillo `--tg-focus`); `.tg-pildora-select` para selects de filtro en píldora.
- **Tablas** (`Tabla` → `.tarjeta.tg-tabla`): cabecera en píldora interior, divisores finos, `tr[data-clic]` con hover, `tfoot` sticky sólido. Selectores con `:where()` para que las utilidades de cada celda manden. `plana` la renderiza sin tarjeta propia, para meterla dentro de un `Panel` (secciones de fichas). Pie de cálculo: `CalcDropdown` con `valor` (etiqueta del cálculo + cifra); el markup con `children` queda solo para páginas aún no migradas.
- **Piezas de vista** (Fase 2):
  - `Volver` → `.tg-volver`: píldora de 40px con flecha para regresar a la lista (reemplaza los "← Lista" en color de módulo).
  - `.tg-enlace`: enlaces dentro de tablas y textos, en `--tg-accent-text`, subrayado al hover. **Nunca** `text-[color:var(--accent-from)]` en código nuevo.
  - `.tg-boton-texto` (40px; `.chico` 32px; `data-tono="danger"` para Eliminar/Quitar): acciones secundarias sin caja.
  - `Interruptor` → `.tg-switch` (`role="switch"`, `aria-checked`): apagado = contorno y perilla en `--tg-muted` (8.2 / 9.7 contra la tarjeta), encendido = pista primaria y perilla con su tinta. Reemplaza checkboxes "Activo" y switches hechos a mano. Las casillas nativas toman `accent-color: --tg-primary`.
  - `Aviso` → `.tg-aviso[data-tono]`: mensaje con ícono sobre tinte al 11% (≥ 5.1 claro, ≥ 6.0 oscuro); `role="alert"` en danger. `ErrorAviso` lo usa.
  - `Datos` → `dl.tg-datos`: pares etiqueta/valor en grilla auto-fit (fichas de cliente y persona) en lugar de una tarjeta por dato.
  - `.tg-filtros`: barra de filtros que envuelve (labels con `htmlFor`); dentro, ningún campo excede el ancho. El `Segmentado` admite nodos como etiqueta y `.tg-cuenta` para conteos ("Vencida 6"); sus botones no se encogen y el grupo se desplaza en móvil.
  - `Paginacion` → `.tg-paginacion`: tamaño de página en píldora, Anterior/Siguiente y páginas de 40px con `aria-current="page"`.
  - `.tg-linea` + `.tg-linea-punto`: línea de tiempo (historial de la ficha de cliente); el punto interior es `--tg-muted` (el módulo lo dice el badge).
- **Piezas comerciales** (Fase 3):
  - `Cajon` → `.tg-capa` + `.tg-cajon` (`role="dialog"`): panel lateral de oportunidad y contacto. En móvil ocupa la pantalla; desde `sm` flota a 10px del borde (`clamp(420px, 40vw, 640px)`). Cabecera con título, subtítulo, `acciones`, `extra` (etapa, valor) y `pestanas` opcionales (`.tg-pestanas`, `role="tablist"`, flechas ←/→, subrayado primario). Esc y clic en la capa cierran.
  - **Capas en portal:** `Modal` y `Cajon` se montan en `document.body` con `<Portal>` (ver §4.1).
  - `.tg-item`: fila de lista sobre superficie hundida (contactos asociados, archivos, notas); `button.tg-item` con hover; `[data-fijada]` = borde de acento a la izquierda.
  - `.tg-rotulo`: rótulo de sección dentro de paneles y cajones (12px/600 muted, sin mayúsculas).
  - `.tg-soltar[data-activa]`: zona de soltar archivos (borde punteado de acento).
  - `.tg-revelar`: acción que aparece al pasar sobre `.kanban-card` o `.group` (eliminar tarjeta, menú de nota); visible siempre con foco, menú abierto (`aria-expanded`) o en táctil.
  - Kanban: cada columna declara `tono` y el carril pinta un `.tg-punto[data-tono]`. Etapas de venta: neutro → info → info → acento → ocre → éxito / peligro; producción: neutro → info → acento → ocre → éxito; contactos: `ESTADO_TONO` (`utils/estadosContacto.js`). Las clases `bg-*` por etapa ya no existen.
  - `Segmentado` acepta íconos (16px) y también sirve de sub-navegación con `NavLink` (`a[aria-current="page"]`, p. ej. Cotizaciones / Plantillas). El selector Tabla/Tablero de Ventas y Contactos es un `Segmentado`.
  - `ESTADOS_COTIZACION` (`utils/formato.js`) declara `tono` en vez de clases Tailwind.
  - La vista previa del editor de plantillas es "papel": colores fijos en hex, porque el PDF siempre es claro y `neutral-*` ahora depende del tema.
- **Marketing y proyectos** (Fase 4):
  - Páginas de detalle (proyecto, pauta): `Volver` + `Titulo` con badge de estado y datos en `descripcion`; "Reporte PDF" como `boton-secundario` con ícono `Printer` (adiós al SVG de impresora propio).
  - Secciones con tabla (plan de pagos, costos, campañas, unidades) = `Panel` + `Tabla plana`; filas de totales "Suma" en `text-tg-muted` + cifra `text-tg-ink` (sin color de módulo, sin mayúsculas).
  - Grupos de `KpiCard` sueltos (eficiencia, resumen financiero) = `section` con `.tg-panel-cabeza`; grilla `1 → 2 (480px) → 3 (sm) → 6 (xl)`.
  - Semáforos de KPIs: `var(--tg-success|warning|danger)` en vez de hex (`colorSemantico` los deja pasar).
  - Estados de proyecto y campaña por tono (`ACTIVO/ACTIVA` éxito, `PAUSADO/PAUSADA` ocre, terminado/finalizada neutro), con nombre en caso oración.
  - Toggles de fila y de vista ("Solo activos", estado de campaña, "Con impuestos") = `Interruptor`; filtros de tipo/estado y Mensual/Anual = `Segmentado`.
  - Gráficas de Marketing: colores de serie desde `useChartTheme().COLORES` (hex por tema, compatibles con html2canvas); cada gráfica es un `Panel`.
  - Cabecera de página en móvil: `flex-wrap: nowrap` y `h1` que se ajusta (`overflow-wrap: anywhere`), para que los nombres largos no desborden la tarjeta.
- **Reportes, ajustes y sistema** (Fase 5):
  - Pestañas de vista con ícono (Reportes, Asistente IA) = `Segmentado` con `etiqueta` JSX (ícono lucide + texto).
  - Reportes: el cliente vive bajo el nombre del proyecto (una columna menos); utilidad en `text-tg-success/danger`, deducciones en `text-tg-muted`; totales en el `pie` de `Tabla`.
  - Flujo de caja: tabla `tarjeta tg-tabla` con cifras a la derecha, meses proyectados con `Badge tono="accent"`, total en `tfoot`; la gráfica usa `useChartTheme().COLORES` (éxito/peligro/naranja) y `TooltipSeries`.
  - Asistente IA: burbuja propia `bg-tg-primary text-tg-primary-ink`, burbuja de la IA `tg-hundida`, prefijos `sr-only` ("Tú:" / "Asistente:") y el mensaje en curso con `role="status"`.
  - Configuración: cada bloque es un `Panel`; filas de ajuste = `.tg-ajuste` (texto + ayuda en `small`, control a la derecha, mín. 52px). Todos los toggles son `Interruptor` con `nombre` (aria-label). Las vistas previas de logo usan hex fijos (fondo vino `#2A0A10` / blanco), porque muestran cómo se verá el logo y no deben seguir el tema.
  - Usuarios y papelera: acciones de fila como `tg-icono-boton` con aria-label que nombra al elemento; la Papelera muestra el ícono del módulo (`GRAD_POR_MODELO[modelo].Icono`) en un recuadro con borde, sin gradiente.
  - Log de actividad: badge de acción por tono (crear éxito, editar info, eliminar peligro…), módulo en badge neutro con nombre en caso oración; diff "antes → después" en `tg-hundida` con prefijos `sr-only`.
  - Limpieza: ya no quedan `neutral-*` fijos, `accent-grad`, `toro-*` ni escalas de color Tailwind fuera de las pantallas de auth y de la vista previa "papel" de plantillas. Se retiraron `tonoDeClase` (los `Badge` usan solo `tono`) y los helpers `gradiente/gradienteSuave` de `theme/modulos.js`. Emojis y "✕" de la UI pasaron a íconos lucide o texto.
- **Estados** (`Badge` → `.tg-estado[data-tono]`): `tono` = success | warning | danger | info | accent (sin `tono` = neutro). `clase` solo agrega clases de layout; los colores Tailwind ya no se traducen. `EstadoDropdown`: PAGADA success, PENDIENTE warning, ENVIADA info, VENCIDA danger.
- **Métricas** (`KpiCard` → `.tg-metrica`): etiqueta + ícono lucide opcional (`Icono`), valor 700, pie, barra `progreso` (`.tg-pista`). `tono="vino|naranja"` = variante destacada sólida con texto crema; `destacado` = solo borde de acento; `color` hex heredado se traduce al token semántico (`utils/tonos.js#colorSemantico`); `conteo={{ valor, formato }}` anima el número.
- **Modales** (`Modal` → `.tg-capa` + `.tg-dialogo`, `role="dialog"`, `aria-modal`, cerrar con X de 40px y Esc). **Menús** `.tg-menu` / `.tg-menu-item` (40px). **Toasts** `.tg-toast[data-tipo]` sólidos con punto de estado, `aria-live`. **Tooltips de gráficas** `.tg-tooltip`.
- **Kanban** (`Tablero.jsx`, compartido ×3): carriles `.tg-carril` con cabecera (punto del color de la etapa + nombre + contador `.tg-carril-cuenta`), `data-sobre` al arrastrar encima; overlay de arrastre `tg-elevada`. dnd-kit sigue siendo dueño del transform.
- **Gráficas** (`components/charts/index.jsx`): `useChartTheme()` devuelve SUP/EJE/GRID en **hex** por tema y `COLORES` (naranja, vino, oliva, ocre, tinta, éxito, peligro), más props listas (`grid`, `eje`, `cursor`, `anim`). Hex y no `var()` porque html2canvas serializa el SVG. El Dashboard ya usa este módulo (se eliminó su copia de tokens).

### Dashboard
Estructura tipo *CommandView*, solo datos reales: panel "Facturación cobrada" (cifra con count-up, histórico, accesos a Facturas/Reportes, franja de composición) · grilla de 6 métricas (por cobrar destacada en vino, recurrente, flujo de efectivo, proyección anual, clientes activos, meses de colchón; 1 col < 480px, 2 cols, 3 cols ≥ 640px) · trayectoria mensual a todo el ancho · composición (dona + barras) · "Utilidad neta por proyecto" como tabla con barras que crecen (negativos en `danger`).

## 6. Motion

- Curva de la casa `cubic-bezier(0.23, 1, 0.32, 1)`; solo `transform` y `opacity`.
- **Entrada escalonada** `.tg-entra` (delay `--i × 55ms`), **barras que crecen** `.tg-crece-x` (scaleX), **count-up** `useConteo` (requestAnimationFrame, ease-out cúbico; el número animado es `aria-hidden` y el lector recibe el valor final), **marcador y luz** de la sidebar (CSS + rAF solo en movimiento, SidebarSpotlight) y **pantalla de carga** (WebGL2, PantallaCarga). Sin GSAP ni dependencias nuevas.
- `prefers-reduced-motion`: se apagan entradas, crecimiento, deriva del fondo y count-up (valor final directo); Recharts sin animación.
- Gráficas de Marketing mantiene la animación apagada (export PDF).

## 7. Accesibilidad y modos del sistema

- Foco visible en todo control dentro de `.tg-app` (anillo `--tg-focus`, 2px + offset).
- Objetivos ≥ 40px (44px en navegación y barra).
- `prefers-reduced-transparency`, `prefers-contrast: more` y `forced-colors`: superficies sólidas (`--tg-surface`), sin blur; en contraste alto se oscurecen líneas y texto secundario (`:root, .dark`).
- Regiones: `role="dialog"` en modales y búsqueda, `aria-live` en toasts, `aria-current` en el sidebar, gráficas con `role="img"` + `aria-label`.

## 8. Export a PDF (html2canvas)

html2canvas 1.4 no dibuja `backdrop-filter` ni entiende `color-mix()`. Reglas:
- **Nada de `color-mix()`** en lo que pueda exportarse; los tintes se arman con `rgb(var(--x-rgb) / NN%)`.
- **Modo exportación** `.tg-exportando`: mientras dura la captura, las tarjetas pasan a `--tg-surface` sólido, sin sombras ni animaciones. `GraficasMarketing#descargarPDF` lo activa sobre el nodo, espera dos frames, captura con `backgroundColor` = superficie del tema y lo quita en `finally`; el fondo de página del PDF usa el mismo color.
- Los PDF del servidor (pdfkit: proyecto, flujo de caja, cotización, pauta) no dependen del CSS del cliente.

## 9. Iconography

- **lucide-react** para todo ícono de UI (stroke 2), siempre monocromático. 16px en el chip de la sidebar, 18px barra, 16px métricas y menús, 15px acciones de fila, 22px chip de vista.
- Favicon: toro crema `#F2D69D` sobre vino `#500711`; pestaña "Toro CRM". En la barra superior, el logotipo TORO (vino en claro, crema en oscuro); el logo subido en Configuración no aparece en la interfaz pero sigue en los PDF.
- Emojis solo en contenido, nunca como íconos funcionales.

## 10. Do's and Don'ts

### Do:
- **Do** usar los tokens `--tg-*` / clases `tg-*` y los componentes compartidos (`Titulo`, `Panel`, `Segmentado`, `Tabla`, `Badge tono`, `KpiCard`, `Modal`) antes de inventar.
- **Do** pasar `tono` semántico a `Badge` en código nuevo en vez de clases de color.
- **Do** medir AA contra el peor fondo compuesto al introducir un color de texto.
- **Do** usar hex del `useChartTheme` en gráficas y probar el export si la vista se captura con html2canvas.
- **Do** dar tema claro y oscuro a cada superficie nueva y respetar reduced-motion / reduced-transparency.

### Don't:
- **Don't** poner `backdrop-filter` en tarjetas, filas o tarjetas de kanban.
- **Don't** montar un menú, popover o diálogo con `absolute`/`fixed` dentro del layout, ni usar `z-[…]` o números de z-index sueltos: `Flotante`/`Portal` y los tokens `--tg-z-*`.
- **Don't** usar naranja (`--tg-accent`) como texto pequeño ni volver a teñir los íconos de módulo.
- **Don't** usar `color-mix()` en superficies exportables.
- **Don't** duplicar estilos de vidrio en una página: van en `toro-glass.css`.
- **Don't** usar oliva como texto, ni `background-clip: text`, ni gradientes decorativos.
- **Don't** tocar `AuthShell` / `auth.css` desde este sistema: las pantallas de acceso tienen el suyo.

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
