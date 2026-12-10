# Plan: absorber el TORO Backoffice en Sistema Toro

> Fase 0 (reconocimiento y plan). Documento de trabajo, sin datos de clientes, montos reales ni números de cuenta.
> Fuentes: documentación técnica del Backoffice (43 páginas), su esquema SQLite, **su código fuente** (`~/torito-codigo`, commit `74c0694`: `app.py`, `web/index.html`, `docs/CATALOGO-FUNCIONALIDADES.md`), y el código actual de Sistema Toro (`main`).
> Donde el código contradice al PDF, **manda el código** (es lo que el negocio usa hoy); las diferencias están en §1.6. Las referencias `app.py:N` / `index.html:N` son a ese commit.

---

## 0. Prioridad de construcción

El catálogo de funcionalidades del Backoffice recomienda llevar primero, en este orden, lo que más valor da a la operación diaria. El plan por fases (§6) respeta esa prioridad: las fases 1–3 entregan P1–P5 en orden, y todo lo demás va después.

| Prioridad | Funcionalidad | Entrega |
|---|---|---|
| **P1** | Imágenes de cobro para WhatsApp | Fase 2, entrega 2A (necesita los campos de cliente de la Fase 1 y el saldo por cobros parciales) |
| **P2** | Secuencia de cobranza (−3/0/+7/+15/+30) con mensajes preparados | Fase 2, entrega 2B |
| **P3** | Bandeja de pendientes | Fase 2, entrega 2C (se completa con cada fase siguiente) |
| **P4** | Fees mensuales automáticos + cliente moroso «Pausar» | Fase 2, entrega 2D |
| **P5** | Aprobación de gastos con umbral y retención sin factura | Fase 3, entrega 3A |
| — | Resto (gastos fijos, tesorería, flujo 8 semanas, Inicio, presupuesto, calendario, ingresos por cliente) | Fases 3B, 4 y 5 |

---

## 1. Inventario del Backoffice

### 1.1 Pantallas (20)

| # | Pantalla | Grupo en su menú | Qué hace |
|---|---|---|---|
| P1 | **Inicio** («dossier») | General | Saludo según la hora; frase de situación (`frase()`, index.html:415); 4 cifras (por cobrar, vencido, cobrado del mes, ingreso mensual + por arrancar); «Lo que tienes que hacer» por prioridad alta / media / baja (`pendientes()`, :424); agenda de 7 días (`agenda()`, :431); resumen de grupos de WhatsApp (solo Gerencia); clientes con saldo. |
| P2 | **Tablero** | General | Indicadores (ingreso mensual, saldo en bancos, por cobrar, vencido, por pagar en espera de aprobación, cobrado del mes); flujo proyectado 8 semanas con línea del mínimo; antigüedad de cartera (por vencer / 1–30 / 31–60 / >60); bandeja; últimas acciones del piloto; «Ejecutar ciclo automático». |
| P3 | **Clientes y pagos** | General | Cifras del mes. Por cliente (`filaCliente()`, :294): fee mensual, cobrado/generado del mes, saldo y vencido, próximo cobro, último pago, factura del mes, estado (Pausar / Vencido / Abonado / Pendiente / Al día / Sin cuentas); Registrar cobro / Imagen de cobro / Editar. Abajo: contenido contratado y pagos de Toro del mes. |
| P4 | **Imágenes de cobro** | General | Paso 1: datos de depósito y mensaje del equipo. Paso 2: una imagen por cliente con saldo, lista para copiar o descargar, más «Copiar texto». También hay un modal por cliente que deja elegir qué cuentas incluir y editar el mensaje (index.html:622). |
| P5 | **Bandeja** | General | Lista accionable (`inbox()`, :274): saldo bancario faltante, alertas, gastos por aprobar, mensajes por enviar (cobro y proveedor), notas de clientes, clientes con factura «Por confirmar», gastos fijos sin monto, movimientos sin procesar / sugeridos / sin clasificar, cotizaciones aprobadas sin proyecto. Contador en el menú. |
| P6 | **Cotizaciones** | Ingresos | Borrador / Enviada / Aprobada / Rechazada → proyecto. Sin uso. |
| P7 | **Cuentas por cobrar** | Ingresos | Cifras (por cobrar, vencido, cobrado del mes, días para cobrar); gráfica facturado vs. cobrado (6 meses); filtros Abiertas / Vencidas / Vencen en 7 días / Abonadas / Cobradas / Todas; búsqueda; «+ IVA 12 %», «Factura emitida», «Cobrar»; panel lateral con historial; «Nueva CxC». |
| P8 | **Fees recurrentes** | Ingresos | Fees por cliente con preferencia de factura, monto, desde, próxima factura y activo; «Nuevo fee». |
| P9 | **Cobranza** | Ingresos | Cuentas abiertas por vencimiento con la secuencia (relleno = preparado, resaltado = debido), siguiente paso («Recordatorio d mmm», «Se prepara en el próximo ciclo» o «Escalar: llamada de Gerencia»), «Recordar ahora»; «Preparar estados de cuenta»; últimos 40 mensajes preparados (index.html:543). |
| P10 | **Cuentas por pagar** | Egresos | Gastos con proveedor, concepto/proyecto, factura, vence, total, retención ISR estimada, estado; registrar gasto, anotar factura, aprobar, pagar. |
| P11 | **Aprobaciones** | Egresos | Gastos «Por aprobar» y bitácora de usuarios. |
| P12 | **Bancos y conciliación** | Tesorería | Saldo, % conciliado, movimientos con estado y «cruzado con»; registrar movimiento. |
| P13 | **Tarjeta empresarial** | Tesorería | Subir estados de cuenta (≤ 15 MB) y marcarlos revisados. |
| P14 | **Proyectos** | Operación | ID de ClickUp, estado (En curso / En revisión / Entregado), horas, presupuesto. Sin uso. |
| P15 | **Ingresos por cliente** | Operación | Mensual hoy, por arrancar, cuotas únicas, reembolso de pauta, costos directos, peso en el ingreso. |
| P16 | **Automatizaciones** | Operación | Las 9 reglas con interruptor y contador, registro del piloto, «Ejecutar ciclo ahora». |
| P17 | **Presupuesto** | Operación | Resultado proyectado de 3 meses y gastos fijos del mes. |
| P18 | **Calendario fiscal** | Operación | Cierre contable, declaración de IVA con monto estimado, ISR trimestral. |
| P19 | **Configuración** | Operación | Solo Gerencia: saldo, tipo de cambio, umbral, mínimo, datos de la imagen, gastos fijos, usuarios. |
| P20 | **Directorio** | Operación | Clientes y proveedores con NIT, contacto y teléfono; alta y edición. |

Además: primera ejecución (crea la cuenta de Gerencia), login (30 días) y cambio de la propia contraseña.

### 1.2 Acciones de negocio (42, `POST /api/accion`)

Permisos confirmados en `PERM` (app.py:73). Las validaciones son las del código.

| Acción | Permiso | Qué hace (según el código) |
|---|---|---|
| `ciclo` | ciclo | Corre el ciclo; responde cuántas acciones hizo |
| `cobro` | cobrar | Cobro de 0.01 hasta el saldo; forma (Transferencia / Cheque / Depósito / Efectivo) + referencia |
| `aprobar` | aprobar | Solo si está «Por aprobar» |
| `rechazar` | aprobar | Solo si está «Por aprobar» |
| `pagar` | pagar | Solo «Aprobada» **y con factura**; marca pagado el total (no hay pagos parciales) |
| `facturaCxp` | pagar | Anota la factura; si a6 está activa, el gasto está «Por aprobar» y total ≤ umbral, lo aprueba |
| `confMov` | cobrar | Confirma la sugerencia si la cuenta aún tiene ese saldo; cobra y concilia |
| `clasMov` | pagar | Concilia con una nota (por defecto «Gasto bancario» / «Otro ingreso») |
| `okAlerta` | aprobar | Marca resuelta; si viene de un movimiento, aprueba, paga y concilia el gasto |
| `cotEstado` | crear | Enviada / Aprobada / Rechazada |
| `cotProy` | crear | Cotización aprobada sin proyecto → proyecto «En curso» |
| `nuevoProyecto` | crear | Proyecto con ID de ClickUp y presupuesto |
| `proyecto` | crear | Estado (En curso / En revisión / Entregado) y horas |
| `movimiento` | pagar | Movimiento ≠ 0; ajusta el saldo de **la primera** cuenta |
| `okNota` | config | Nota del cliente resuelta |
| `recordar` | cobrar | Recordatorio manual: canal WhatsApp, etapa «manual»; no marca etapas |
| `estados` | cobrar | Un estado de cuenta por cliente con saldo, canal correo |
| `msgEnviado` | cobrar | Guarda fecha y hora de envío |
| `togRegla` | config | Activa / desactiva una regla |
| `togRec` | config | Activa / pausa un fee; al activar uno sin inicio pide la fecha (inicio = prox) |
| `nuevaCot` | crear | Cotización |
| `nuevaRec` | config | Fee: cliente, concepto, monto, primera fecha (inicio = prox), reembolso |
| `nuevaCxc` | crear | Cuenta manual: siempre «cuota única», origen «manual (usuario)», proyecto opcional |
| `nuevaCxp` | crear | Gasto «Por aprobar» con fecha de hoy y vencimiento; auto-aprobación si a6, factura y ≤ umbral |
| `nuevoCliente` | clientes | Nombre único (sin acentos ni mayúsculas); factura por defecto «Por confirmar»; crédito por defecto 5 (0 se acepta) |
| `editarCliente` | config | Datos, nota/pausa, factura, crédito; **montos de sus fees** y **totales de sus cuentas abiertas** (con IVA escribe la base; rechaza un total menor a lo cobrado) |
| `masIva` | cobrar | Agregar: rechaza si ya está cobrada. Quitar: base (o total/1.12) y **rechaza con mensaje** si lo cobrado supera la base |
| `facEmitida` | cobrar | Alterna con fecha; **rechaza en cuentas sin factura** |
| `nuevoProveedor` | pagar | Nombre único; tipo por defecto «Servicio»; marca ISR |
| `cfg` | config | saldo (cuenta 1), umbral, mínimo, tc (1–100), datos de cobro |
| `fijo` | config | Monto y **un** día (1–31) |
| `nuevoFijo` | config | Gasto fijo + su proveedor |
| `nuevoUsuario` · `rolUsuario` · `activoUsuario` · `claveUsuario` | config | Usuarios; siempre queda una Gerencia activa |
| `miClave` | — | Propia contraseña |
| `logoCliente` | clientes | PNG/JPG/WebP ≤ 3 MB, firma validada, o quitar |
| `estiloCliente` | clientes | Instagram, colores c1–c3, estilo |
| `contenidoCliente` | clientes | Piezas al mes por tipo (Reels, Historias, Carruseles, Posts, Podcast, Visitas, Fotos, Videos + uno libre) |
| `subirTarjeta` · `estadoTarjeta` | pagar | Estado de cuenta ≤ 15 MB; alterna Por revisar / Revisado |

### 1.3 Reglas automáticas (9; **no existe a2**)

Un hilo revisa cada 5 min; si el ciclo no corrió hoy y ya son las 6:00, corre `ciclo()` (app.py:405) y respalda la base. **Orden real de ejecución** (distinto al de la pantalla): **a3 → a1 → a10 → a4 → a5 → a6 → a9 → a7 → a8**. Cada regla respeta su interruptor y suma a su contador cada vez que actúa.

| ID | Regla | Comportamiento exacto (código) |
|---|---|---|
| a3 | Fees mensuales | Para cada fee activo, **mientras** `prox ≤ hoy`: crea la CxC «{concepto} — {mes año de prox}» por el monto (emisión = **hoy**, vence = hoy + crédito) y `prox = addM(prox)`. |
| a1 | Proyecto entregado → CxC | Para cada proyecto «Entregado»: `pend = presupuesto − Σ total de sus CxC`; si > 0 crea «{nombre} — saldo». |
| a10 | Gastos fijos del mes | Para cada fijo con monto > 0 sin CxP del mes: CxP «Aprobada», concepto «{nombre} — {mes año}», factura «Recurrente», fecha día 1, vence el **primer** día configurado (máx. 28), total = monto × tc si es USD. |
| a4 | Recordatorios | Para cada cuenta con saldo: `late = días desde el vencimiento`; `hechas = etapas de [−3, 0, 7, 15, 30] con late ≥ etapa`; si la última no está en `rem`, prepara **solo esa** y marca **todas** las vencidas en `rem`. Canal: correo si etapa ≤ 0; «WhatsApp + correo» después. |
| a5 | Moroso → «Pausar» | `pausa = existe cuenta con saldo > 0 y vencida hace más de 30 días`; la pone y la quita sola. |
| a6 | Auto-aprobar | Gasto «Por aprobar» con factura y total ≤ umbral → «Aprobada». También corre al registrar el gasto y al anotar la factura. |
| a9 | Pedir factura | Gasto sin factura, no pedido, ni Rechazado ni Pagado, con ≥ 3 días desde su **fecha de registro**: prepara mensaje al proveedor (canal «proveedor») y marca `pedida`. |
| a7 | Conciliación | Movimientos «nuevo». **Ingreso**: candidatas = CxC con saldo = monto; si el nombre del cliente (normalizado) está en la descripción, cobra y concilia; si no, sugiere **la primera** candidata; si no hay, «sin». **Egreso**: primer gasto «Aprobada» cuyo pendiente = monto → lo paga y concilia (sin exigir factura); si no, primer «Por aprobar» con total = monto → alerta de pago sin aprobación; si no, «sin». |
| a8 | Flujo de caja | Si alguna de las 8 semanas proyectadas queda bajo el mínimo y **no hay otra alerta de flujo abierta**, crea una. |

Fuera del ciclo: respaldo diario (60 copias), `migrar()` al arrancar, y la tarea externa de Claude (7:00) que deja el resumen de grupos en un archivo local (se leen hasta 4,000 caracteres de una sección).

### 1.4 Reglas de negocio y fórmulas (a replicar exactamente)

| Regla | Fórmula (código) |
|---|---|
| Redondeo | `r2(x) = round(x + 1e-9, 2)` |
| Saldo | `saldo = r2(total − cobrado)` |
| Vencimiento | `vence = emisión + (crédito or 5)` — bug con crédito 0 (§5, D6) |
| Avance de mes | `addM(fecha)`: mismo día del mes siguiente, recortado al último día si no existe |
| +IVA 12 % | Agregar: `base = total; total = round(base × 1.12, 2)`. Quitar: `b = base or round(total/1.12, 2)`; si `b < cobrado` se rechaza; si no, `total = b, base = 0` |
| IVA en la imagen/texto | Por cuenta con `masIva`: `iva = round(saldo − saldo/1.12, 2)`; desglose = subtotal (saldo − iva), IVA, total |
| IVA contenido (reportes) | `iva(x) = x − x/1.12`, solo clientes con factura o «Por confirmar» |
| Neto de un fee (presupuesto) | `monto` si el cliente es «No»; si no, `monto / 1.12` |
| Retención ISR | `ISR = total / 1.12 × 5 %` si el proveedor tiene la marca. **Solo informativa**: el pago es por el total |
| USD | `monto × tc` (fijos al generar; proyecciones con el tc vigente) |
| Ingreso mensual (MRR) | Σ fees activos, no reembolso, con `(inicio or prox) ≤ hoy`; por arrancar: inicio futuro |
| Cobrado del mes | Σ cobros con fecha en el mes |
| Días para cobrar | Promedio de días entre emisión y último cobro de las cuentas cobradas |
| Flujo 8 semanas | `banco = Σ saldos de cuentas`. Semana i = [hoy+7i, +6]. Entradas: saldos de CxC con vencimiento en la semana (vencidas → semana 0) + fees activos con `addM(prox, k) + crédito` para k = 0..2. Salidas: `total − pagado` de gastos Por aprobar/Aprobada que vencen en la semana + gastos fijos con monto aún no generados para ese mes (USD × tc). `bal += entradas − salidas`; alerta si `bal < mínimo` |
| Calendario fiscal | Declaración de IVA del mes: vence el **último día del mes siguiente**; débito = Σ iva(fees activos del mes de clientes con factura o por confirmar) + Σ iva(cuotas únicas con factura emitidas en el mes); crédito = Σ iva(gastos del mes en quetzales); estimado = débito − crédito. ISR trimestral: último día del mes siguiente al trimestre (sin monto). Cierre contable: día 8 del mes siguiente |
| Presupuesto 3 meses | Mes actual y 2 siguientes: Σ neto de fees + cuotas únicas sin IVA − gastos fijos (USD × tc) = resultado antes de planilla; marca fijos sin monto |
| Cuenta «Sin factura» | Cliente «No» ⇒ la cuenta nace `sinFac` con FEL «Sin factura» |
| Estado del cliente (mes) | Pausar → Vencido → Abonado → Pendiente → Al día → Sin cuentas (primer caso que aplique) |

**Plantillas de texto** (se portan tal cual):

- Recordatorio (a4 y manual): «Hola {contacto o nombre}, le saludamos de TORO Content Factory. Le recordamos que el pago de {Q saldo} ({concepto}) {vence el d mmm | vence hoy | venció el d mmm (hace N días)}. Si ya realizó el pago, por favor envíenos la boleta. ¡Gracias!»
- Estado de cuenta: «Hola {contacto o nombre}, le compartimos su estado de cuenta con TORO Content Factory: {concepto Q saldo, vence d mmm; …}. Total pendiente: {Q total}. ¡Gracias!»
- Pedir factura: «Hola, le saludamos de TORO Content Factory. Para programar el pago de «{concepto}» por {Q total} necesitamos la factura. ¿Nos la puede enviar? Gracias.»
- Texto de la imagen de cobro: «Hola {contacto o nombre}, ¡gracias por ser parte de TORO! Te compartimos el recordatorio de pago de {mes} por {Q total}{ (subtotal + IVA 12 % iva)}. Puedes depositar o transferir a {banco}, cuenta {tipo} {número} a nombre de {titular}. Envíanos la boleta por este medio. ¡Gracias! — Equipo TORO»
- Alertas: pago sin aprobación («Salieron {Q} del banco hacia {proveedor} ({gasto}) sin tu aprobación») y flujo («El saldo proyectado baja a {Q} la semana del {d mmm}, debajo del mínimo de {Q}»).

### 1.5 Tablas (20)

| Tabla | Propósito | Notas para migrar |
|---|---|---|
| `clientes` | Marcas | factura, crédito, paquete, contacto/email/teléfono, nota + notaOk, pausa, logo, contenido `[[tipo, n]]`, ig, c1–c3, estilo |
| `proveedores` | Proveedores (los de gastos fijos comparten id con el fijo) | tipo, isr |
| `proyectos` · `cotizaciones` | Vacías | — |
| `recurrentes` | Fees | concepto, monto, inicio, prox, activo, reemb |
| `cxc` | Cuentas por cobrar | fel, sinFac, emision, vence, total, cobrado, rem, unica, origen, facOk, facFecha, masIva, base |
| `cxp` | Cuentas por pagar | prov, proyecto, factura, fecha, vence, total, estado, pagado, fijo, mes, pedida |
| `cuentas` · `movs` | Banco (una cuenta) y movimientos (vacía) | |
| `fijos` | Gastos fijos | n, monto, mon, dias, sf, nota |
| `reglas` · `autolog` | Reglas y registro del piloto | |
| `alertas` | Vacía | |
| `mensajes` | Mensajes preparados | ref, para, canal, etapa, texto, creado, enviado |
| `cfg` | Parámetros | umbral, minimo, tc, banco, cuentaTipo, cuentaNum, cuentaNombre, cobroTel, msgEquipo + internos |
| `eventos` | Historial de CxC/CxP | Los cobros llevan el monto en el texto («Cobro Q… · forma ref») |
| `bitacora` | Registro por usuario | |
| `usuarios` · `sesiones` | Acceso | **No migrar contraseñas ni sesiones** |
| `tarjeta` | Vacía | |

### 1.6 Fidelidad: lo que el código hace y el PDF no dice

| # | Tema | Código | Consecuencia para el port |
|---|---|---|---|
| F1 | Orden del ciclo | a3 → a1 → a10 → a4 → a5 → a6 → a9 → a7 → a8 | El orquestador usa este orden (los fees existen antes de los recordatorios) |
| F2 | Emisión del fee | Emisión = día en que corre el ciclo, no `prox`. Si el ciclo se atrasa varios meses, genera todas las cuentas ese día con el mismo vencimiento | Ver D21 |
| F3 | Desfase de día en fees | `addM` toma el día de `prox`: un fee del 31 pasa a 28 en febrero y se queda en 28 para siempre | Bug; se corrige anclando al día de `fechaInicio` (D6) |
| F4 | Etapas de recordatorio | Se prepara solo la última etapa vencida, pero se marcan **todas** las vencidas | El ledger registra todas las etapas alcanzadas; la regla prepara un solo mensaje |
| F5 | Recordar manual | Canal WhatsApp, etapa «manual», no toca la secuencia | Igual |
| F6 | Siguiente paso | Primera etapa no marcada; si no queda ninguna: «Escalar: llamada de Gerencia» | Igual en Cobranza |
| F7 | «Pausar» manual | `editarCliente` permite poner o quitar la pausa, pero el ciclo la recalcula al día siguiente | Derivarla al leer equivale; no se ofrece override manual (D22) |
| F8 | Quitar IVA | Ya rechaza con mensaje si lo cobrado supera la base | Paridad: rechazo explícito (la D7 anterior queda resuelta) |
| F9 | Factura emitida | No se permite en cuentas sin factura | Validación en el server |
| F10 | Pagos de gastos | Solo pago total; `pagar` exige factura, pero la conciliación a7 **paga sin factura** | Bug; se corrige (D6) |
| F11 | Retención ISR | Solo se muestra; el pago es por el total | D19 resuelta: informativa |
| F12 | Gastos fijos con varios días | a10 usa solo el primer día; el flujo cuenta **cada** día como un pago completo | Bug latente (hoy todos tienen un día). Se modela un solo día de pago (`diaPago`) |
| F13 | Crédito 0 | El bug `credito or 5` también está en el flujo de caja | Se corrige en ambos lados |
| F14 | Conciliación con varias candidatas | Sugiere la primera aunque haya varias | Bug; con varias se listan todas para elegir |
| F15 | Alerta de flujo | Solo una abierta a la vez | Igual (clave estable en `Alerta`) |
| F16 | Prioridades de la Bandeja/Inicio | Alta: vencidas, vencen en ≤ 1 día, alertas. Media: vencen en 2–3 días, facturas por emitir del mes (cuenta con factura, sin emitir, emitida en el mes y ≤ hoy), gastos por aprobar. Baja: lo demás | Igual |
| F17 | Agenda de 7 días | Vencimientos con saldo, emisiones futuras y fees que se generan | Igual |
| F18 | «Próxima producción» en la frase | Primera cuenta con emisión en los próximos 7 días | Igual |
| F19 | Nombres duplicados | Clientes y proveedores no admiten nombre repetido (sin acentos ni mayúsculas) | Validación en el server |
| F20 | Movimiento bancario | Ajusta siempre la primera cuenta | Multi-cuenta (D6) |

### 1.7 Imagen de cobro: especificación del código

Port casi literal de `dibujarCobro()` / `dibujarMinimal()` / `temaDe()` / `coloresLogo()` (index.html:308–410) a un componente React con Canvas 2D. Es una pieza con la marca **del cliente**, no UI de Sistema Toro: no sigue Toro Glass.

- **Lienzo** 1080 px de ancho, alto mínimo 1350 (4:5), crece con el contenido. PNG.
- **Datos**: cuentas con saldo del cliente ordenadas por vencimiento (máx. 5 filas y «y N cuenta(s) más»); monto grande = Σ saldos; cada fila «N.º {cuenta} · {concepto sin el mes final}», «venció / vence hoy / vence d mmm» (rojo si venció) y saldo; desglose subtotal / IVA (12 %) / total si alguna cuenta tiene IVA agregado; encabezado «PAGO DE {MES AÑO}»; datos de depósito (banco, tipo, número destacado, a nombre de; «(completar)» en rojo si falta); pie «Envíanos tu boleta al WhatsApp {n}» o «por este medio», «EQUIPO TORO», torocontentfactory.com.
- **Personalización**: si el cliente tiene colores, estilo o Instagram, su logo + nombre + @ en la cabecera; si no, la palabra TORO con «CONTENT FACTORY» y el logo a la derecha.
- **Tema** (`temaDe`): fondo = c1 (por defecto vino), acento = c2 (por defecto naranja), tarjeta = c3 (por defecto crema). Tinta elegida por contraste ≥ 4.5:1 (`tinta()`), acento usado como texto solo con contraste ≥ 3.
- **4 estilos**: Moderno (Avenir Next/Poppins 900, mayúsculas, puntos, sombra desplazada, radio 32), Elegante (Didot itálica, marco de línea, radio 6), Divertido (Arial Rounded, confeti con semilla fija, sombra 16, radio 56), Minimal (fondo blanco, logo circular, barra de acento, tipografía 600–700, espaciado de letras). Sin estilo = Moderno.
- **Colores desde el logo** (`coloresLogo`): reduce el logo a 80 px, agrupa por color (descarta transparentes y casi blancos), elige uno oscuro (luminancia < 0.25) y uno vivo (saturación > 0.45); c3 crema o negro según c1. Se usa para sugerir colores al editar el estilo.
- **Acciones**: Copiar imagen (`ClipboardItem image/png`; si el navegador no deja, aviso y Descargar), Descargar PNG («TORO-cobro-{cliente}-{fecha}.png»), Copiar texto (plantilla de §1.4). Modal por cliente con selección de cuentas y mensaje editable; mensaje por defecto del equipo tomado del código.
- **Logo con CORS**: el canvas se «contamina» si la imagen viene de otro origen; el logo se sirve por el API (`/api/clientes/:id/logo`) con el mismo origen o con cabeceras CORS de R2, para que `toBlob` funcione.

---

## 2. Correspondencia Backoffice → Sistema Toro

Leyenda: **YA EXISTE** · **EXTENDER** (qué falta) · **NUEVO MÓDULO / NUEVA PANTALLA** (ruta y grupo). Columna **Prio** = prioridad del catálogo (§0) y fase.

### 2.1 Navegación propuesta (sidebar Toro Glass)

```
General      Inicio (/) · Bandeja (/bandeja, con contador) · Tablero (/tablero)
Ingresos     Clientes (/clientes) · Cuentas por cobrar (/facturas) · Fees recurrentes (/fees)
             · Cobranza (/cobranza, con pestaña Imágenes de cobro)
Egresos      Cuentas por pagar (/costos) · Aprobaciones (/aprobaciones, con contador)
             · Proveedores (/proveedores) · Gastos fijos (/gastos-fijos)
Tesorería    Bancos y conciliación (/bancos) · Tarjeta empresarial (/tarjeta)
Operación    Proyectos · Producción · Equipo
Comercial    Contactos · Ventas · Cotizaciones                (sin cambios)
Marketing    Pautas · Campañas · Gráficas                      (sin cambios)
Inteligencia Ingresos por cliente (/ingresos) · Presupuesto (/presupuesto)
             · Calendario fiscal (/calendario-fiscal) · Reportes · Asistente IA
Sistema      Automatizaciones (/automatizaciones) · Configuración · Papelera
```

Las entradas aparecen a medida que se entregan (no se muestran rutas vacías). Cada una se declara en `theme/modulos.js` y `Layout.jsx` y se oculta según capacidades (§4).

### 2.2 Tabla de correspondencia

| # | Función del Backoffice | Prio | En Sistema Toro hoy | Decisión | Detalle |
|---|---|---|---|---|---|
| 1 | Imágenes de cobro | **P1** · F2A | — | **NUEVA PANTALLA** — pestaña de `/cobranza` · Ingresos; botón en la fila del cliente y en Cuentas por cobrar | Port del canvas según §1.7: componente `ImagenCobro.jsx`, modal por cliente con selección de cuentas, copiar imagen / texto, descargar. Requiere: campos de estilo del cliente (F1), saldo derivado de cobros (F2A), datos de depósito (Configuración → Finanzas, F1). Opcional después: generarla en el server para adjuntarla al correo (D8). |
| 2 | Secuencia de cobranza | **P2** · F2B | Regla `factura-vencida` (email interno a Toro) | **NUEVO MÓDULO** — `/cobranza` · Ingresos | Regla `recordatorio-cobro` (a4 exacta, etapas en el ledger), tabla con secuencia, siguiente paso y «Recordar ahora», «Preparar estados de cuenta». `factura-vencida` sigue como aviso interno. |
| 3 | Mensajes preparados | **P2** · F2B | — | **NUEVO** (modelo + componente) en Cobranza y Bandeja | Copiar y marcar enviado (paridad); atajos «Abrir WhatsApp» (`wa.me`) y «Enviar por correo» 1‑a‑1 por Resend (D8). |
| 4 | Bandeja de pendientes | **P3** · F2C (crece en F3–F5) | Campana de alertas | **NUEVA PANTALLA** — `/bandeja` · General, con contador | Endpoint `GET /api/pendientes` con las fuentes de F16 que existan en cada fase; cada ítem con su acción y permiso. La campana sigue igual. |
| 5 | Fees recurrentes automáticos | **P4** · F2D | Proyectos RECURRENTE con cuotas pregeneradas hasta el 31 dic, vencimiento a fin de mes | **NUEVA PANTALLA** `/fees` · Ingresos sobre el modelo **EXTENDIDO** | Un fee = un `Proyecto` RECURRENTE con `proximoCobro` y `esReembolso`; regla `fee-recurrente` (a3) detrás de `FINANZAS_CICLO_ENABLED` (D1); pantalla con toggle, «Nuevo fee», activos / por arrancar. |
| 6 | Cliente moroso «Pausar» | **P4** · F2D | `Cliente.activo` | **EXTENDER** (derivado) | Estado calculado al leer; badge en Clientes, Bandeja, Inicio y tarjetas de Producción (`Tablero.jsx` es compartido ×3: el badge solo aparece en Producción); regla `cliente-moroso` avisa en la campana al entrar en mora. |
| 7 | Aprobación de gastos con umbral | **P5** · F3A | Costos sin flujo | **NUEVA PANTALLA** `/aprobaciones` · Egresos + **EXTENDER** Costos | Estados, auto-aprobación (a6 al registrar, al anotar factura y en el ciclo), aprobar / rechazar (solo `aprobar`), pagar solo aprobada y con factura. |
| 8 | Pedir factura y retención sin factura | **P5** · F3A | — | **NUEVO** (regla) | `pedir-factura` (a9 exacta), mensaje al proveedor en la Bandeja; el pago queda bloqueado sin factura. |
| 9 | Cuentas por pagar | P5 · F3A | Costos (`Costo`) | **EXTENDER** — `/costos`, etiqueta «Cuentas por pagar» · Egresos | Estado, proveedor, factura, vencimiento, pago, ISR informativo, origen fijo + mes. Lo de costos directos por proyecto se conserva. |
| 10 | Proveedores (con ISR) | P5 · F1 | `Colaborador` tipo PROVEEDOR | **EXTENDER** + **NUEVA PANTALLA** `/proveedores` · Egresos | NIT, marca ISR, tipo; nombre único. Equipo muestra solo colaboradores. |
| 11 | Clientes y pagos | P1/P4 · F1–F2 | Clientes (lista + ficha) | **EXTENDER** — `/clientes` · Ingresos | Ficha con los campos nuevos (F1); vista «Pagos» con las columnas y el estado de F-código (F2); acciones Registrar cobro / Imagen de cobro. |
| 12 | Cuentas por cobrar (+IVA, FEL, cobros parciales) | P1 · F2A | Facturas (`CuotaPago`) | **EXTENDER** — `/facturas`, etiqueta «Cuentas por cobrar» · Ingresos | Cobros parciales con historial, saldo derivado, +IVA (validaciones F8), «Sin factura», «Factura emitida» (F9), origen, reembolso, filtros y cifras del Backoffice, panel lateral, «Nueva CxC» (D2). Es prerrequisito de P1 (la imagen muestra saldos). |
| 13 | Directorio | — | Clientes + Contactos + Proveedores | **YA EXISTE** | Sin pantalla nueva; búsqueda global. |
| 14 | Gastos fijos (GTQ/USD) | F3B | `Costo` FIJO + periodicidad | **NUEVO MÓDULO** — `/gastos-fijos` · Egresos | `GastoFijo` (un día de pago, F12) que genera su CxP aprobada el día 1 (a10). D11 para no contar doble. |
| 15 | Bancos y conciliación | F4 | — | **NUEVO MÓDULO** — `/bancos` · Tesorería | Multi-cuenta, movimientos, a7 con correcciones F10/F14, confirmar / clasificar, alerta de pago sin aprobación. |
| 16 | Tarjeta empresarial | F4 | — | **NUEVO MÓDULO** — `/tarjeta` · Tesorería | Subida a R2 validada; Por revisar / Revisado. |
| 17 | Flujo de caja 8 semanas | F4 | Reporte de flujo mensual | **EXTENDER** — servicio nuevo, en Tablero y Bancos | Fórmula exacta de §1.4; a8. El reporte mensual se mantiene. |
| 18 | Alertas | F4 | `Alerta` + campana | **EXTENDER** | Resuelta / por quién / cuándo / movimiento; «Resolver» aprueba, paga y concilia si viene de un movimiento. |
| 19 | Inicio «dossier» | F5 | Dashboard | **NUEVA PANTALLA** — `/` · General | Frase, cifras, pendientes por prioridad, agenda de 7 días, clientes con saldo, contenido por rol. El Dashboard pasa a Tablero (D12). |
| 20 | Tablero | F5 | Dashboard | **EXTENDER** — `/tablero` · General | Se suman saldo en bancos, por pagar en aprobación, cobrado del mes por cobros, flujo 8 semanas, antigüedad de cartera, piloto y «Ejecutar ciclo». |
| 21 | Ingresos por cliente | F5 | Reportes | **NUEVA PANTALLA** — `/ingresos` · Inteligencia | MRR por cliente con por arrancar, pausados, reembolso aparte, cuotas únicas, costos directos, peso. |
| 22 | Presupuesto 3 meses | F5 | — | **NUEVA PANTALLA** — `/presupuesto` · Inteligencia | Fórmula de §1.4. |
| 23 | Calendario fiscal | F5 | Reportes → IVA e ISR | **NUEVA PANTALLA** — `/calendario-fiscal` · Inteligencia | Fechas y débito/crédito de §1.4; depende de D4. |
| 24 | Automatizaciones y su registro | F2B (pantalla) | Motor + API, sin pantalla | **EXTENDER** + **NUEVA PANTALLA** `/automatizaciones` · Sistema | Todas las reglas (13 actuales + financieras) con interruptor, contador (SUCCESS del ledger), registro y «Ejecutar ciclo ahora». Orquestador `ciclo-financiero` con el orden F1. |
| 25 | Configuración financiera | F1 | `Configuracion` + Datos de Toro | **EXTENDER** — sección «Finanzas» en `/configuracion` | Umbral, mínimo, crédito por defecto, datos de depósito, WhatsApp para la boleta, mensaje del equipo. |
| 26 | Roles | F1 | ADMIN / EDITOR / LECTOR | **EXTENDER** | CONTABILIDAD y EJECUTIVO + capacidades (§4). |
| 27 | Cotizaciones · Proyectos | — | Completos | **YA EXISTE** (+ `clickupId`, `horas`, evento `proyecto.terminado` para a1 en F2D) | Tablas vacías: nada que migrar. |
| 28 | Contenido contratado | F1 | Producción (sin cuota contratada) | **EXTENDER** Cliente | Piezas por tipo y mes; se muestra en Clientes e Ingresos por cliente. |
| 29 | Bitácora · historial de cuenta | F2–F3 | `LogActividad` (purga 6 meses), `Nota` | **YA EXISTE** / **EXTENDER** | Historial de cuenta desde tablas permanentes (cobros, mensajes, ledger, notas); D14 para el histórico. |
| 30 | Usuarios · respaldos · parámetros on/off | — | Completos (backup en R2) | **YA EXISTE** | — |
| 31 | Resumen de grupos de WhatsApp | — | — | **DIFERIR** | D13. |

---

## 3. Cambios al modelo de datos (Prisma)

Todas las migraciones son **aditivas** (columnas nuevas con default o nullable, modelos nuevos, `ALTER TYPE … ADD VALUE`), con el patrón manual del repo (timestamp mayor que `20260803120000`). Nada se renombra ni se borra. Los modelos nuevos llevan soft delete y entran en `MODELOS_SOFT_DELETE`, salvo los ledgers append-only. Dinero en `Decimal(14,2)`.

### 3.1 Cliente (extender) — Fase 1

| Campo | Tipo | Por qué |
|---|---|---|
| `preferenciaFactura` | enum `PreferenciaFactura { SI NO POR_CONFIRMAR }` default `POR_CONFIRMAR` | «No» ⇒ cuentas «Sin factura»; IVA contenido solo a SI y POR_CONFIRMAR |
| `diasCredito` | `Int?` (0–120) | `null` ⇒ `diasCreditoDefault` (5). **0 = contado** |
| `paquete` | `String?` | Texto del paquete |
| `contenidoMensual` | `Json @default("[]")` | `[{ tipo, cantidad }]` con los tipos del Backoffice + uno libre |
| `notaPendiente` / `notaResuelta` | `String?` / `Boolean @default(false)` | Dato por aclarar (Bandeja) |
| `instagram` | `String?` | Imagen de cobro |
| `colorMarca1/2/3` | `String?` (#rrggbb validado) | Imagen de cobro |
| `estiloCobro` | enum `EstiloCobro { MODERNO ELEGANTE DIVERTIDO MINIMAL }?` | `null` = sin personalizar (cabecera TORO, como el Backoffice) |
| `logo` | `String?` (clave R2) | PNG/JPG/WebP ≤ 3 MB, firma validada |

«Pausar» **no se almacena**: se deriva (`alguna cuenta con saldo > 0 vencida hace > 30 días`).

### 3.2 CuotaPago = cuenta por cobrar (extender) — Fase 2A

| Campo | Tipo | Por qué |
|---|---|---|
| `clienteId` | `Int?` FK → Cliente | Acceso directo; backfill desde el proyecto |
| `fechaEmision` | `DateTime?` | Base del vencimiento, «días para cobrar», «facturado del mes»; backfill `fechaEnvio` o `fechaVencimiento` |
| `masIva` / `base` | `Boolean @default(false)` / `Decimal(14,2)?` | +IVA 12 % |
| `sinFactura` | `Boolean @default(false)` | Nace así si el cliente es «No» |
| `facturaEmitida` / `fechaFacturaEmitida` | `Boolean @default(false)` / `DateTime?` | FEL emitida (en VentamaticFEL). `numeroFactura` guarda serie/número |
| `origen` | `String?` (`FEE_RECURRENTE` / `MANUAL` / `PROYECTO_TERMINADO` / `PLAN_PAGOS` / `IMPORTACION`) | |
| `reembolso` | `Boolean @default(false)` | Reembolso de pauta: cuenta por cobrar, **no ingreso** |

- `cobrado` y `saldo` **se derivan** de `CobroCuota` (`saldo = r2(total − Σ cobros)`). Al saldar se sigue escribiendo `estado = PAGADA` y `fechaPago`, para que reportes, reglas y MCP actuales no cambien. La migración crea un `CobroCuota` por cada cuota ya PAGADA.
- Etapas de recordatorio: en el ledger (`reglaKey 'recordatorio-cobro'`, `periodo 'etapa:-3'…`), registrando todas las alcanzadas (F4).
- «Cuota única» = cuota de proyecto PROYECTO; «Abonada» = `0 < cobrado < total`.

```prisma
model CobroCuota {
  id            Int       @id @default(autoincrement())
  cuotaId       Int
  cuota         CuotaPago @relation(fields: [cuotaId], references: [id])
  monto         Decimal   @db.Decimal(14, 2)   // 0.01 ≤ monto ≤ saldo (server)
  fecha         DateTime
  forma         String    // Transferencia | Cheque | Depósito | Efectivo
  referencia    String?
  movimientoId  Int?      // si vino de la conciliación
  registradoPor String
  creadoEn      DateTime  @default(now())
  // + soft delete (anular = soft delete con log; recalcula estado)
}
```

### 3.3 Proyecto (extender) — fees y a1 — Fase 2D

| Campo | Tipo | Por qué |
|---|---|---|
| `proximoCobro` | `DateTime?` | `prox` del fee. El siguiente se calcula desde el **día de `fechaInicio`** (corrige F3) |
| `esReembolso` | `Boolean @default(false)` | Fee de reembolso de pauta; sus cuotas heredan `reembolso` |
| `clickupId` / `horas` | `String?` / `Decimal(8,2)?` | Referencia y horas |

`valorTotal` = monto mensual; activo/pausado = `estado` ACTIVO/PAUSADO.

### 3.4 Proveedores = Colaborador tipo PROVEEDOR — Fase 1

`nit String?`, `retieneIsr Boolean @default(false)`, `tipoProveedor String?` (Servicio / Suscripción en dólares / otro).

### 3.5 Costo = cuenta por pagar (extender) — Fase 3A; `GastoFijo` — Fase 3B

| Campo en `Costo` | Tipo | Por qué |
|---|---|---|
| `estadoPago` | enum `EstadoPago { POR_APROBAR APROBADA RECHAZADA PAGADA }?` | `null` = costo heredado; backfill `PAGADA` (D11) |
| `numeroFactura` | `String?` | «Recurrente» en los fijos |
| `fechaVencimiento` / `fechaPago` / `montoPagado` | `DateTime?` / `DateTime?` / `Decimal(14,2)?` | Pago total (paridad) |
| `facturaPedida` | `Boolean @default(false)` | a9 |
| `aprobadoPor` | `String?` | Auditoría de la aprobación |
| `gastoFijoId` / `mes` | `Int?` / `String?` + `@@unique([gastoFijoId, mes])` | Idempotencia de a10 |
| `montoOriginal` / `monedaOriginal` / `tipoCambioAplicado` | `Decimal?` / `Moneda?` / `Decimal(10,4)?` | Fijos USD convertidos al generar sin perder el original |

La fecha de registro usada por a9 es `fecha` (ya existe). La retención ISR no se guarda: `fiscal.retencionIsr(total)`.

```prisma
model GastoFijo {
  id          Int      @id @default(autoincrement())
  nombre      String
  proveedorId Int?     // Colaborador PROVEEDOR (se crea con él)
  monto       Decimal  @db.Decimal(14, 2)   // 0 = «falta monto»: no genera CxP
  moneda      Moneda   @default(GTQ)
  diaPago     Int?     // 1–31, se recorta a 28 al generar; null = sin fecha → día 1 (F12)
  conFactura  Boolean  @default(true)       // crédito fiscal en el Calendario
  nota        String?
  activo      Boolean  @default(true)
  // + soft delete
}
```

### 3.6 Tesorería — Fase 4

```prisma
model CuentaBancaria {
  id         Int      @id @default(autoincrement())
  nombre     String
  banco      String
  tipo       String            // Monetaria / Ahorro
  numero     String?           // SENSIBLE: solo capacidad cobrar/config; nunca al MCP
  aNombreDe  String?
  moneda     Moneda   @default(GTQ)
  saldo      Decimal  @db.Decimal(14, 2)
  saldoFecha DateTime?
  principal  Boolean  @default(false)       // la de la imagen de cobro
  // + soft delete
}

model MovimientoBancario {
  id            Int      @id @default(autoincrement())
  cuentaId      Int
  fecha         DateTime
  descripcion   String
  monto         Decimal  @db.Decimal(14, 2)   // + entra, − sale (≠ 0)
  estado        EstadoMovimiento @default(NUEVO) // NUEVO SUGERIDO CONCILIADO ALERTA SIN_COINCIDENCIA
  cuotaId       Int?
  costoId       Int?
  clasificacion String?
  registradoPor String
  // + soft delete
}

model EstadoCuentaTarjeta {
  id        Int      @id @default(autoincrement())
  mes       String   // AAAA-MM
  nombre    String
  clave     String   // R2
  tipo      String   // pdf csv xlsx xls png jpg
  tamano    Int
  nota      String?
  revisado  Boolean  @default(false)
  subidoPor String
  creadoEn  DateTime @default(now())
  // + soft delete
}
```

Hasta la Fase 4, los datos de depósito de la imagen de cobro (P1) viven en `Configuracion` (`cobroBanco`, `cobroTipoCuenta`, `cobroNumeroCuenta`, `cobroANombreDe`); en la Fase 4 pasan a la `CuentaBancaria` principal (migración de datos en la misma fase).

### 3.7 Mensajes, alertas, parámetros, importación

```prisma
model MensajePreparado {            // Fase 2B
  id          Int      @id @default(autoincrement())
  tipo        String   // RECORDATORIO ESTADO_CUENTA PEDIR_FACTURA MANUAL
  entidadTipo String   // FACTURA (CuotaPago) | COSTO | CLIENTE
  entidadId   Int
  para        String
  canal       String   // CORREO | WHATSAPP | WHATSAPP_CORREO | PROVEEDOR
  etapa       String?  // -3 0 7 15 30 manual estado
  texto       String
  creadoEn    DateTime @default(now())
  enviadoEn   DateTime?
  enviadoPor  String?
  // + soft delete
  @@index([entidadTipo, entidadId])
}
```

- **`Alerta`** (extender, F4): `resuelta`, `resueltaPor`, `resueltaEn`, `movimientoId`. Tipos `pago_sin_aprobacion`, `flujo_bajo_minimo` (una abierta a la vez, F15), `cliente_moroso`.
- **`Configuracion`** (sin cambio de esquema): `umbralAprobacion`, `minimoCaja`, `diasCreditoDefault`, `cobroWhatsapp`, `mensajeEquipo`, datos de depósito (hasta F4). Sin valor configurado de `tipoCambio`, aviso en la Bandeja (se deja de depender del 7.8 de respaldo).
- **`MapeoImportacion`** (F6): `origenTabla`, `origenId`, `modelo`, `destinoId`, `huella`, `@@unique([origenTabla, origenId])`.
- **`Rol`**: `ADD VALUE 'CONTABILIDAD'`, `'EJECUTIVO'` (F1).

### 3.8 Qué se reutiliza (y no se duplica)

| Concepto Backoffice | Se reutiliza | Cómo |
|---|---|---|
| CxC | `CuotaPago` | Extendido |
| Fee recurrente | `Proyecto` RECURRENTE | `proximoCobro` / `esReembolso`; a3 |
| Cuota única / producción | `Proyecto` PROYECTO + `CuotaPago` | D2 |
| CxP | `Costo` | Estado de pago; costos directos intactos |
| Proveedor | `Colaborador` PROVEEDOR | Extendido |
| Flujo | `reportes.flujoCaja` | Se mantiene; 8 semanas es servicio nuevo |
| Reglas / autolog / contador | Motor + ledger + `Automatizacion` | Contador = SUCCESS del ledger |
| Alertas | `Alerta` | Extendida |
| Bitácora / eventos | `LogActividad` + `Nota` | D14 |
| cfg | `Configuracion` + `Empresa` | Claves nuevas |
| Imagen de cobro | R2 (logos) + canvas en el navegador | §1.7 |

---

## 4. Roles y permisos

### 4.1 Mapeo

| Backoffice | Sistema Toro | Notas |
|---|---|---|
| Gerencia | **ADMIN** | Bypass hard-coded (anti-lockout). Se asocia al admin existente; no se migran contraseñas |
| Contabilidad | **CONTABILIDAD** (nuevo) | Sin restricción financiera |
| Ejecutivo de cuentas | **EJECUTIVO** (nuevo) | Ve montos (crea CxC y gastos), no cobra, no paga, no aprueba, no configura. **No recibe el número de cuenta bancaria** salvo dentro de la imagen generada para un cliente con saldo, si se decide darle P1 (D23) |
| — | EDITOR / LECTOR | Se conservan (D9) |

### 4.2 Capacidades (los 7 permisos, `PERM` app.py:73)

Capacidades de acción en `permisos/matriz.js`, resueltas una vez por request; `requiereCapacidad('cobrar')` en los endpoints financieros nuevos; la UI oculta, el server rechaza con 403 y mensaje.

| Capacidad | Qué permite | ADMIN | CONTABILIDAD | EJECUTIVO | EDITOR | LECTOR |
|---|---|:-:|:-:|:-:|:-:|:-:|
| `crear` | CxC, gastos, cotizaciones, proyectos | ✓ | ✓ | ✓ | ✓ | — |
| `clientes` | Crear clientes; logo, estilo, contenido | ✓ | — | ✓ | ✓ | — |
| `cobrar` | Cobros, +IVA, factura emitida, recordatorios, mensajes, imágenes de cobro, confirmar conciliación | ✓ | ✓ | — | ✓¹ | — |
| `pagar` | Pagos, factura de proveedor, bancos, proveedores, tarjeta | ✓ | ✓ | — | — | — |
| `ciclo` | Ejecutar el ciclo | ✓ | ✓ | — | — | — |
| `aprobar` | Aprobar / rechazar gastos, resolver alertas | ✓ | — | — | — | — |
| `config` | Parámetros, editar cliente y totales, fees, reglas, gastos fijos, usuarios | ✓ | — | — | — | — |

¹ EDITOR hoy marca facturas pagadas; conservarle `cobrar` evita romper ese flujo (D9).

Objetos nuevos (`bandeja`, `cobranza`, `fee`, `aprobacion`, `proveedor`, `gastoFijo`, `banco`, `tarjeta`, `presupuesto`, `calendarioFiscal`, `ingresosCliente`) en `OBJETOS` y `OBJETO_POR_RUTA`; lo no declarado es NADA. Campos nuevos con dinero a `CAMPOS_FINANCIEROS`; el número de cuenta nunca sale sin `cobrar`/`config` ni por el MCP.

---

## 5. Riesgos y decisiones que necesito que tomes

1. **D1 — Semántica de los fees.** Hoy se pregeneran las cuotas del año con vencimiento a fin de mes; el Backoffice genera cada cuenta en su fecha con vencimiento por crédito. **Recomiendo** adoptar la del Backoffice para todos los RECURRENTE detrás de `FINANZAS_CICLO_ENABLED` (default OFF); al encenderlo, las cuotas futuras pregeneradas sin cobros pasan a la papelera (revisable). Con el flag apagado, `cuotas-recurrentes` sigue igual.
2. **D2 — CxC sin proyecto.** **Recomiendo** mantener `proyectoId` obligatorio: «Nueva CxC» sin proyecto crea en un paso un `Proyecto` PROYECTO con el concepto y su cuota.
3. **D3 — Nombres.** **Recomiendo** etiquetas «Cuentas por cobrar» y «Cuentas por pagar» (rutas sin cambio); actualizar CLAUDE.md y DESIGN.md.
4. **D4 — Régimen fiscal.** `fiscal.js` asume ISR 5 % sobre la base del ingreso (simplificado); el Backoffice muestra ISR trimestral sobre utilidades y retiene ISR a proveedores (régimen sobre utilidades). Confirmar con el contador. **Recomiendo** parametrizar en `Empresa.regimenFiscal`; mientras tanto los reportes actuales no cambian.
5. **D5 — IVA solo con factura en reportes existentes.** **Recomiendo** `ivaContenido(monto, conFactura)` en `fiscal.js` y usarlo en todos los reportes; las cuentas existentes nacen `sinFactura = false`, así que nada cambia hasta marcar un cliente «No».
6. **D6 — Bugs del Backoffice: los corrijo y lo marco en el código.** (a) Crédito 0 ⇒ 5, en vencimiento **y** flujo (F13). (b) Conciliación que sugiere la primera candidata (F14). (c) Conciliación de egresos que paga sin factura (F10): se concilia el movimiento pero el gasto sin factura queda en alerta. (d) Desfase de día en fees tras meses cortos (F3). (e) Fijos con varios días contados doble en el flujo (F12): un solo día de pago. (f) Una sola cuenta bancaria (F20). (g) No se puede borrar: soft delete + papelera. (h) Edición limitada de proveedores/gastos/proyectos. (i) Número de cuenta visible a todos los roles. ¿De acuerdo con las 9?
7. ~~D7~~ **Resuelta por el código** (F8): el Backoffice ya rechaza con mensaje quitar el IVA cuando lo cobrado supera la base.
8. **D8 — Envío de mensajes.** **Recomiendo** mantener «preparar → copiar → marcar enviado» y sumar dos atajos manuales: `wa.me` con el texto y «Enviar por correo» 1‑a‑1 por Resend. Más adelante (opcional) adjuntar la imagen de cobro generada en el server (`@napi-rs/canvas`), como sugiere el catálogo. Nada se envía solo.
9. **D9 — Roles y flag de permisos.** **Recomiendo** resolver las capacidades nuevas desde el rol **siempre** (son endpoints nuevos; la separación aprobar/pagar es el punto). EDITOR conserva `cobrar`. Unificar `umbralCaja` con el mínimo de caja, y que `caja-umbral` use la proyección de 8 semanas cuando haya saldo bancario.
10. **D10 — Proveedores.** **Recomiendo** reutilizar `Colaborador` PROVEEDOR con pantallas separadas.
11. **D11 — Gastos fijos actuales.** Para no contar doble, **recomiendo** que `GastoFijo` sea la única fuente de fijos: en la Fase 3B un script revisado convierte los `Costo` FIJO recurrentes. Necesito ver cuántos hay en producción antes de ejecutarlo.
12. **D12 — Inicio y Dashboard.** **Recomiendo** `/` = Inicio dossier (por rol) y el Dashboard actual en `/tablero` con los indicadores del Backoffice.
13. **D13 — Resumen de grupos de WhatsApp.** **Recomiendo** diferirlo (depende de un archivo local o de la API de WhatsApp Business, de pago); la tarjeta no aparece sin datos.
14. **D14 — Histórico.** **Recomiendo**: cobros de `eventos` → `CobroCuota`; recordatorios → ledger + `MensajePreparado`; resto del historial de cada cuenta → `Nota` fijada «Historial del Backoffice»; `bitacora` y `autolog` → JSON archivado en R2.
15. **D15 — Numeración.** **Recomiendo** mostrar el `id` propio como N.º y guardar el número del Backoffice en `MapeoImportacion` (visible en el detalle). Ojo: la imagen de cobro muestra «N.º {cuenta}», así que los clientes verán números nuevos tras el corte.
16. **D16 — Gastos en USD.** **Recomiendo** convertir al tc al generar (paridad) guardando el original y el tc aplicado.
17. ~~D17~~ **Resuelta**: con el código se porta la imagen de cobro casi literal (§1.7), incluidas las tipografías de la pieza (Avenir Next/Poppins, Didot, Arial Rounded), que son de la imagen del cliente y no de la UI.
18. **D18 — Paralelo y corte.** **Recomiendo**: durante la Fase 7 el Backoffice es la fuente; re-import diario idempotente con `FINANZAS_CICLO_ENABLED` apagado; comparación diaria; corte con último import, Backoffice en solo lectura y flag encendido.
19. ~~D19~~ **Resuelta por el código** (F11): la retención ISR es informativa; el pago es por el total.
20. **D20 — Ciclo en Railway.** Cron 06:00 GT (12:00 UTC) en `scheduler.js` + botón manual. Sin cambio de comportamiento esperado.
21. **D21 — Fecha de emisión del fee (F2).** En el Backoffice la emisión es el día en que corre el ciclo; como la Mac puede estar apagada, a veces se generan varios meses juntos. Con el ciclo diario en Railway ambos coinciden casi siempre. **Recomiendo** emisión = `proximoCobro` (vence = esa fecha + crédito), que evita vencimientos amontonados si el ciclo se salta un día.
22. **D22 — «Pausar» manual (F7).** El Backoffice permite marcarla a mano, pero el ciclo la recalcula al día siguiente. **Recomiendo** solo derivada; si Gerencia quiere un «visto bueno para seguir entregando» que sobreviva al ciclo, sería una función nueva (no existe hoy).
23. **D23 — Imagen de cobro para Ejecutivo.** El catálogo dice que la usan «Ejecutivos de cuentas y Contabilidad», pero en el código el Ejecutivo no tiene `cobrar` y la imagen incluye el número de cuenta. **Recomiendo** seguir el código: imagen solo con `cobrar`. Alternativa: dar al Ejecutivo solo «generar imagen» sin el resto de `cobrar`.

---

## 6. Plan por fases

Reglas comunes: migraciones solo aditivas con el patrón manual; lógica fiscal solo en `fiscal.js` (+ espejo y tests); timezone con los helpers de `automatizaciones/types.js`; soft delete explícito en código nuevo; capacidades en el server; UI Toro Glass (salvo la pieza de la imagen de cobro), AA en ambos temas, capas en `Portal`/`Flotante`; un commit por entrega lógica, en español, sin push; verificación en base desechable. «Terminado» incluye siempre `npm test` y `npm run build` verdes y `graphify update .`. Cada fase se divide en entregas cortas que se pueden usar por separado, en el orden de prioridad de §0.

### Fase 1 — Lógica fiscal y datos maestros (habilita P1–P5)

**Alcance**
- `fiscal.js` (+ espejo + tests): `r2`, `saldo`, `agregarIva`, `quitarIva` (con rechazo F8), `ivaDeSaldo` (desglose de la imagen), `ivaContenido(monto, conFactura)`, `netoFee`, `retencionIsr`, `vencimiento(emision, diasCredito, default)` (0 = contado), `siguienteMes(proximo, diaAncla)` (corrige F3).
- Migración: Cliente (§3.1), Colaborador proveedor (§3.4), enums `Rol` + `PreferenciaFactura` + `EstiloCobro`; claves de `Configuracion` incluidos los datos de depósito.
- Permisos: CONTABILIDAD/EJECUTIVO, capacidades, `requiereCapacidad`, objetos y campos nuevos, tests.
- UI: ficha de cliente completa (factura, crédito, paquete, contenido, nota, Instagram, colores con sugerencia desde el logo, estilo, logo a R2 servido con el mismo origen), Proveedores, Configuración → Finanzas (umbral, mínimo, crédito, depósito, WhatsApp, mensaje del equipo), roles nuevos en usuarios.

**Archivos:** `server/prisma/schema.prisma`, `migrations/<ts>_backoffice_maestros/`, `server/src/services/fiscal.js`, `server/src/tests/fiscal.test.js`, `client/src/utils/fiscal.js`, `server/src/permisos/{matriz,campos,resolver,middleware}.js` (+ tests), `server/src/routes/{clientes,colaboradores,config}.js`, `client/src/pages/{ClienteFicha,Clientes,Configuracion,Proveedores}.jsx`, `client/src/components/layout/Layout.jsx`, `client/src/theme/modulos.js`.

**Terminado cuando:** las fórmulas de §1.4 tienen tests con los casos del código (crédito 0, quitar IVA con cobros > base, `addM` en fin de mes y el ancla, redondeo `r2`, USD); cada rol recibe 403 por curl donde corresponde; ADMIN entra aunque falle el resolver; la ficha de cliente se edita completa; nada existente cambia de comportamiento.

### Fase 2 — Cobranza (P1 → P4)

**2A · Imágenes de cobro (P1)** — y su prerrequisito, el saldo real.
- Migración CuotaPago (§3.2) + backfill + `CobroCuota`. Servicio `cuentasCobrar`: cobro (0.01–saldo, formas del Backoffice), anular cobro, +IVA / quitar IVA, factura emitida (F9), saldo y estado derivados; `/pagar` actual = «cobrar el saldo».
- `ImagenCobro.jsx` (port de §1.7), pestaña Imágenes de cobro en `/cobranza`, modal por cliente, botones en Clientes y Cuentas por cobrar; Cuentas por cobrar con «Registrar cobro», «+ IVA 12 %», «Factura emitida» y saldo.
- **Terminado:** con datos inventados, la imagen de los 4 estilos y la cabecera TORO coincide en contenido y proporciones con la del Backoffice (comparación visual lado a lado con el `index.html` original corriendo en local contra una base inventada); copiar imagen funciona en Chrome y Safari (y Descargar como respaldo); el desglose de IVA cuadra al centavo; los reportes existentes dan los mismos números para cuotas ya pagadas.

**2B · Secuencia de cobranza y mensajes (P2)**
- `MensajePreparado`; regla `recordatorio-cobro` (a4 exacta, F4–F6); `recordar` manual; estados de cuenta; plantillas de §1.4; atajos `wa.me` / correo (D8); pantalla Cobranza; pantalla Automatizaciones (lista, on/off, contador, registro, ejecutar) y orquestador `ciclo-financiero` (cron 06:00 GT, orden F1, cada regla con su interruptor; reglas financieras gated por `FINANZAS_CICLO_ENABLED`).
- **Terminado:** con fechas simuladas, cada etapa se prepara en su día, una sola vez, y una cuenta descubierta tarde prepara solo la última etapa y marca las anteriores; textos idénticos a las plantillas; «siguiente paso» igual al del Backoffice.

**2C · Bandeja de pendientes (P3)**
- `GET /api/pendientes` (prioridades F16, agenda F17) con las fuentes disponibles: cuentas vencidas / por vencer, facturas por emitir del mes, mensajes por enviar, notas de clientes, clientes «Por confirmar», datos de depósito faltantes. Pantalla `/bandeja` con contador en el sidebar y acción por ítem según capacidad.
- **Terminado:** cada ítem lleva a su acción, desaparece al resolverse y respeta permisos (un EJECUTIVO no ve acciones de cobro).

**2D · Fees automáticos y «Pausar» (P4)**
- Proyecto (§3.3); regla `fee-recurrente` (a3, emisión según D21, ancla F3, `sinFactura` según cliente, `reembolso` según fee); `proyecto-terminado-cxc` (a1, con evento `proyecto.terminado`); «Pausar» derivado + `cliente-moroso` (campana); pantalla Fees recurrentes; vista «Pagos» de Clientes; badge «Pausar» en Producción.
- **Terminado:** el ciclo genera la cuenta de cada fee en su fecha con vencimiento correcto (crédito 0 incluido), no duplica al re-ejecutarse ni se desfasa tras febrero; reembolsos fuera del ingreso mensual; un cliente con > 30 días vencido aparece «Pausar» y deja de aparecer al saldar; Ventas y Contactos (que comparten `Tablero.jsx`) no cambian.

**Archivos principales de la fase:** migraciones `<ts>_backoffice_cobranza` y `<ts>_backoffice_fees`, `server/src/services/{cuentasCobrar,pendientes,mensajes}.js`, `server/src/services/recurrentes.js`, `server/src/routes/{cuotas,facturas,cobranza,mensajes,fees,pendientes,automatizaciones,proyectos}.js`, `server/src/automatizaciones/reglas/{recordatorio-cobro,fee-recurrente,proyecto-terminado-cxc,cliente-moroso,ciclo-financiero}.js` + `reglas/index.js` + `acciones/preparar-mensaje.js` + `flags.js`, `client/src/pages/{Facturas,Cobranza,Bandeja,Fees,Automatizaciones,Clientes,Produccion}.jsx`, `client/src/components/cobro/{ImagenCobro,temas,coloresLogo}.js(x)`.

### Fase 3 — Pagos (P5 primero)

**3A · Aprobación de gastos (P5)**
- Migración Costo (§3.5, sin gastos fijos) + backfill `PAGADA`. Servicio `cuentasPagar`: registrar (Por aprobar, fecha de hoy), anotar factura, aprobar / rechazar (solo Por aprobar), pagar (solo Aprobada con factura, total). Regla `auto-aprobar-gasto` (a6: al registrar, al anotar factura y en el ciclo), `pedir-factura` (a9 exacta + plantilla). Pantallas Cuentas por pagar y Aprobaciones; Bandeja suma gastos por aprobar y mensajes a proveedores.
- **Terminado:** un gasto con factura ≤ umbral se aprueba solo (en los tres momentos); sin factura no se paga y al tercer día aparece el mensaje al proveedor, una sola vez; CONTABILIDAD no aprueba y EJECUTIVO no paga (403).

**3B · Gastos fijos**
- `GastoFijo` + `@@unique([gastoFijoId, mes])`; regla `gastos-fijos-mes` (a10 exacta); pantalla Gastos fijos (Bandeja: fijos sin monto); script `convertir-fijos.js` (D11); reportes sin doble conteo.
- **Terminado:** el día 1 se generan las CxP una sola vez, USD convertido y original guardado; los reportes no cuentan doble.

**Archivos:** migraciones `<ts>_backoffice_pagos` y `<ts>_backoffice_gastos_fijos`, `server/src/services/cuentasPagar.js`, `server/src/routes/{costos,aprobaciones,gastos-fijos}.js`, `server/src/automatizaciones/reglas/{auto-aprobar-gasto,pedir-factura,gastos-fijos-mes}.js`, `server/src/services/reportes.js`, `client/src/pages/{Costos,Aprobaciones,GastosFijos}.jsx`, `server/scripts/convertir-fijos.js`.

### Fase 4 — Tesorería

**Alcance:** `CuentaBancaria` (y traslado de los datos de depósito), `MovimientoBancario`, `EstadoCuentaTarjeta`, extensión de `Alerta`; movimiento ajusta el saldo de su cuenta; `conciliacion-bancaria` (a7 con D6 b/c), confirmar / clasificar / resolver alerta; servicio `flujoSemanal` (fórmula exacta) y `flujo-caja-8-semanas` (a8, una alerta abierta a la vez); `caja-umbral` según D9; pantallas Bancos y Tarjeta; Bandeja suma alertas y movimientos.

**Archivos:** migración `<ts>_backoffice_tesoreria`, `server/src/services/{tesoreria,flujoSemanal}.js`, `server/src/routes/{bancos,tarjeta,alertas}.js`, `server/src/automatizaciones/reglas/{conciliacion-bancaria,flujo-caja-8-semanas,caja-umbral}.js`, `client/src/pages/{Bancos,Tarjeta}.jsx`.

**Terminado cuando:** un ingreso con monto y nombre únicos se cobra y concilia solo; varias candidatas quedan para elegir; un egreso contra un gasto sin factura queda en alerta; uno contra un «Por aprobar» genera alerta y resolverla aprueba, paga y concilia; la proyección de 8 semanas cuadra contra un caso calculado a mano; el número de cuenta no sale para EJECUTIVO ni por el MCP.

### Fase 5 — Inicio, Tablero, Presupuesto, Calendario fiscal e Ingresos por cliente

**Alcance:** servicios `dossier` (frase F18, cifras, pendientes F16, agenda F17), `presupuesto3Meses`, `calendarioFiscal`, `ingresosPorCliente`, `ingresoMensual`, `diasParaCobrar`, antigüedad de cartera — todos con `fiscal.js`. Pantallas Inicio (`/`), Tablero (`/tablero`), Presupuesto, Calendario fiscal, Ingresos por cliente. Tools MCP de solo lectura bajo `bi`, sin datos bancarios.

**Archivos:** `server/src/services/{dossier,presupuesto,calendarioFiscal,ingresosCliente}.js`, `server/src/routes/{inicio,presupuesto,calendario-fiscal,ingresos}.js`, `server/src/mcp/tools/` + `index.js`, `client/src/pages/{Inicio,Tablero,Presupuesto,CalendarioFiscal,IngresosCliente}.jsx`, `client/src/App.jsx`.

**Terminado cuando:** cada cifra coincide con su fórmula en tests sembrados; el Inicio cambia por rol; el Dashboard actual sigue completo en el Tablero.

### Fase 6 — Importación de datos

**Alcance:** script `server/scripts/importar-backoffice.js` que lee `toro.db` en solo lectura (ruta por argumento, nunca dentro del repo), con `--simulacro` y modo real, idempotente vía `MapeoImportacion`. Mapeo: clientes (+ contacto, logos a R2, estilo); proveedores + fijos (un día de pago); recurrentes → Proyecto RECURRENTE (`proximoCobro`, `esReembolso`, ancla); cxc → CuotaPago (+ Proyecto PROYECTO para únicas) con cobros reconstruidos desde `eventos` (parseando «Cobro Q… · forma ref»; si la suma no da `cobrado`, línea de ajuste reportada); `rem` → ledger; cxp → Costo con estado; mensajes → MensajePreparado; cfg → Configuracion / CuentaBancaria (número de cuenta solo del respaldo nativo, nunca en logs); reglas on/off → `Automatizacion`; bitácora / autolog / eventos según D14; usuarios → invitaciones. Verificación automática contra `MANIFIESTO.txt` (conteos) y por cliente (saldo al centavo), más por cobrar, vencido, cobrado del mes, CxP por estado e ingreso mensual. Orden: base desechable → staging → producción con backup previo verificado y limpieza de registros de prueba.

**Terminado cuando:** la segunda corrida da cero cambios; todo cuadra; en producción hay respaldo previo verificado y el reporte de verificación queda fuera del repo.

### Fase 7 — Operación en paralelo y retiro

**Alcance:** 2–4 semanas con el Backoffice como fuente (D18): re-import diario, `FINANZAS_CICLO_ENABLED` apagado, comparación diaria de saldos y de lo que el ciclo **habría** hecho (simulacro de reglas contra el `autolog` del Backoffice). Capacitación por rol, empezando por P1–P5. Corte: import final, Backoffice en solo lectura (LaunchAgent descargado, respaldo final en R2), flag encendido. Actualizar CLAUDE.md, DESIGN.md y README.

**Terminado cuando:** 10 días hábiles sin diferencias; Gerencia, Contabilidad y Ejecutivo operaron un día completo en Sistema Toro; el primer ciclo real generó fees, recordatorios y gastos fijos correctos; Backoffice apagado con respaldo final guardado.

#### Re-import diario en producción (túnel de Railway)

La base de producción no tiene acceso público (sin TCP Proxy, y así se queda): el importador corre **en la Mac de Gerencia** (Node ≥ 22.5, por `node:sqlite`) contra un túnel SSH cifrado que abre la CLI de Railway. Requisitos: `railway login` hecho y el repo enlazado una vez con `railway link` (proyecto `sistema-toro`, entorno `production`, servicio `server`). Ninguna credencial se imprime, se escribe en disco ni se pasa por argumento: solo viven en variables de entorno del proceso.

1. **Exportación nueva del Backoffice** fuera del repo (`~/toro-backoffice-export/export-torito-AAAA-MM-DD/`). Se lee en solo lectura; el reporte se escribe al lado, en `~/toro-backoffice-export/importacion-reportes/`.
2. **Abrir el túnel** en una terminal aparte y dejarla abierta (imprime una URL con la contraseña: no copiarla ni pegarla en ningún lado):
   ```bash
   railway connect Postgres --environment production --tunnel-only -P 15432
   ```
3. **Credenciales solo en memoria**, en la terminal donde corre el importador (desde `server/`):
   ```bash
   eval "$(railway variables --service Postgres --environment production --json | python3 -c '
   import sys, json, shlex; from urllib.parse import quote
   d = json.load(sys.stdin); u, p, db = (quote(d[k], safe=str()) for k in ("PGUSER", "PGPASSWORD", "PGDATABASE"))
   print("export DATABASE_URL=" + shlex.quote("postgresql://%s:%s@127.0.0.1:15432/%s" % (u, p, db)))')"
   ```
   Para `--aplicar` hacen falta también las claves de R2 del servicio `server` (logos e historial van a R2; sin ellas el historial queda junto al reporte):
   ```bash
   eval "$(railway variables --service server --environment production --json | python3 -c '
   import sys, json, shlex; d = json.load(sys.stdin)
   [print(f"export {k}={shlex.quote(v)}") for k, v in d.items() if k.startswith("R2_")]')"
   ```
   Prisma y el `.env` local: `dotenv` no pisa variables ya definidas, así que manda la de producción. Comprobar antes con `psql "$DATABASE_URL" -Atc 'select 1'` (no `echo $DATABASE_URL`).
4. **Simulacro primero, siempre:**
   ```bash
   npm run importar:backoffice -- --origen ~/toro-backoffice-export/export-torito-AAAA-MM-DD
   ```
   Debe terminar con «verificación: todo cuadra» y salida 0. Revisar en el reporte los cambios (deberían ser solo lo que se movió ese día en el Backoffice), avisos y errores. El simulacro no deja filas pero **consume secuencias** de Postgres (deja huecos en los N.º de cuenta): si importa, guardar antes `select sequencename, last_value from pg_sequences where schemaname='public'` y restaurar después con `setval('"<Tabla>_id_seq"', greatest(<valor guardado>, (select max(id) from "<Tabla>")), true)` (o `setval(…, 1, false)` si estaba sin usar y la tabla sigue vacía), con la tabla bloqueada (`lock table … in exclusive mode`) dentro de la misma transacción.
5. **Aplicar** solo si el simulacro cuadró: el mismo comando con `--aplicar`. Si con `--aplicar` cualquier verificación no cuadra o hay errores, el importador deshace toda la transacción, el reporte dice «IMPORTACIÓN REAL RECHAZADA» y sale con código 1 (lo ya subido a R2 queda huérfano pero es inocuo). El simulacro previo igual no se salta: es donde se revisan los cambios antes de escribir. Con una corrida aplicada, la siguiente sin cambios en el Backoffice debe dar 0 cambios.
6. **Cerrar el túnel** (Ctrl+C en su terminal) y cerrar la terminal del paso 3 para descartar las variables.

Reglas de la Fase 7 que siguen valiendo: `FINANZAS_CICLO_ENABLED` sin definir en Railway (apagado) y nadie usa «Ejecutar ciclo automático» mientras el Backoffice opere; los fees importados no se pregeneran (sus cuentas llegan con este re-import). Si alguien crea a mano en Sistema Toro algo que también existe en el Backoffice, el importador lo vincula por nombre/NIT o se fuerza con `--vincular tabla:id=N`.

---

## 7. Datos y seguridad durante el trabajo

- Las fuentes viven fuera del repo (`~/toro-backoffice-export/`, `~/torito-codigo/`) y se leen sin modificarlas (`sqlite3 -readonly`; en `~/torito-codigo` no se edita, no se commitea ni se hace push). `.gitignore` excluye ambas carpetas y archivos de datos (`*.db`, `*.sqlite*`, `dump.sql`, `importacion-*`).
- El código del Backoffice se usa como **referencia**: la lógica se reescribe en el estilo del repo (ESM, español, tests). No se copian `datos_iniciales.py`, datos, logos, comprobantes ni estados de cuenta; los tests usan datos inventados.
- Para la comparación visual de la imagen de cobro (2A) se levanta el Backoffice original en un puerto local de pruebas con una base **inventada** en el scratchpad, nunca con `toro.db`. Ojo: `app.py` ejecuta `datos_iniciales.py` (datos reales) si la base está vacía, así que la base de prueba se crea antes, ya poblada con datos inventados, y se corre desde una copia sin ese archivo.
- El respaldo nativo contiene hashes, token y número de cuenta: no se copia, no se imprime en logs y no se sube a servicios externos.
