# Plan: absorber el TORO Backoffice en Sistema Toro

> Fase 0 (reconocimiento y plan). Documento de trabajo, sin datos de clientes, montos reales ni números de cuenta.
> Fuente: documentación técnica del Backoffice (43 páginas, versión del código `66a573d`), su esquema SQLite y el código actual de Sistema Toro (`main`).
> El código fuente del Backoffice (`~/torito-codigo`) **no existe** hoy en esta Mac; donde la documentación no alcanza para replicar algo con fidelidad, se marca **[FIDELIDAD]**.

---

## 1. Inventario del Backoffice

### 1.1 Pantallas (20)

| # | Pantalla | Grupo en su menú | Qué hace |
|---|---|---|---|
| P1 | **Inicio** («dossier») | General | Saludo con una frase de situación; 4 cifras (por cobrar, vencido, cobrado del mes, ingreso mensual + por arrancar); «Lo que tienes que hacer» agrupado en Urgente / Esta semana / Cuando puedas (cada pendiente lleva a su acción); Próximos 7 días; resumen de grupos de WhatsApp (solo Gerencia); clientes con saldo. |
| P2 | **Tablero** | General | Indicadores (ingreso mensual, saldo en bancos, por cobrar, vencido, por pagar en espera de aprobación, cobrado del mes); flujo proyectado 8 semanas con línea del mínimo; antigüedad de cartera (por vencer / 1–30 / 31–60 / >60); bandeja; últimas acciones del piloto; botón «Ejecutar ciclo automático». |
| P3 | **Clientes y pagos** | General | Cifras (clientes con fee activo y por arrancar, ingreso mensual, generado del mes, cobrado del mes con % del generado, por cobrar, vencido). Por cliente: fee mensual, barra cobrado/generado del mes, saldo y vencido, próximo cobro, último pago, «Factura emitida» del mes; botones Registrar cobro / Imagen de cobro / Editar. Abajo: contenido contratado por mes y pagos de Toro por hacer y hechos en el mes. |
| P4 | **Imágenes de cobro** | General | Paso 1: datos para depositar (banco, tipo y número de cuenta, a nombre de, WhatsApp para la boleta, mensaje del equipo). Paso 2: una imagen por cliente con saldo (logo, cuentas, total, desglose de IVA si aplica) lista para copiar y pegar en WhatsApp, más el texto de cobro. |
| P5 | **Bandeja** | General | Todo lo que requiere una persona: alertas, gastos por aprobar, mensajes preparados («Copiar y marcar enviado»), notas de clientes por resolver, saldo bancario faltante. Contador en el menú. |
| P6 | **Cotizaciones** | Ingresos | Cotizaciones (Borrador / Enviada / Aprobada / Rechazada) → proyecto. Construida, sin uso. |
| P7 | **Cuentas por cobrar** | Ingresos | Cifras (por cobrar, vencido, cobrado del mes, días promedio para cobrar); gráfica facturado vs. cobrado por mes; filtros Abiertas / Vencidas / Vencen en 7 días / Abonadas / Cobradas / Todas; búsqueda; tabla con «+ IVA 12 %», «Factura emitida» y «Cobrar»; panel lateral con detalle e historial; «Nueva CxC». |
| P8 | **Fees recurrentes** | Ingresos | Fees por cliente: concepto, preferencia de factura, monto mensual, desde, próxima factura, activo. Activos hoy y por arrancar; los reembolsos de pauta no cuentan como ingreso. «Nuevo fee». |
| P9 | **Cobranza** | Ingresos | Cuentas abiertas por vencimiento con la secuencia −3 / 0 / +7 / +15 / +30 (etapas hechas marcadas), siguiente paso y «Recordar ahora»; «Preparar estados de cuenta»; tabla de mensajes preparados. |
| P10 | **Cuentas por pagar** | Egresos | Gastos: proveedor, concepto/proyecto, factura, vence, total, retención ISR estimada, estado; «Registrar gasto», anotar factura, aprobar, pagar. |
| P11 | **Aprobaciones** | Egresos | Gastos «Por aprobar» (nada sale sin visto bueno de Gerencia, salvo auto-aprobación bajo umbral). Debajo, bitácora de usuarios. |
| P12 | **Bancos y conciliación** | Tesorería | Saldo de la cuenta, % conciliado, movimientos registrados a mano con estado y «cruzado con»; «Registrar movimiento». |
| P13 | **Tarjeta empresarial** | Tesorería | Subir estados de cuenta (PDF/CSV/Excel/imagen ≤ 15 MB) y marcarlos revisados. Solo Gerencia y Contabilidad. |
| P14 | **Proyectos** | Operación | Proyectos con ID de ClickUp, estado (En curso / En revisión / Entregado), horas, presupuesto, facturado. Construida, sin uso. |
| P15 | **Ingresos por cliente** | Operación | Por cliente: preferencia de factura, contenido, mensual hoy, por arrancar, cuotas únicas, reembolso de pauta, costos directos, peso en el ingreso. |
| P16 | **Automatizaciones** | Operación | Las 9 reglas con descripción, frecuencia, interruptor y contador; registro del piloto; «Ejecutar ciclo ahora». |
| P17 | **Presupuesto** | Operación | Resultado mensual proyectado a 3 meses (fees sin IVA, cuotas únicas sin IVA, gastos fijos, resultado antes de planilla) y gastos fijos del mes. |
| P18 | **Calendario fiscal** | Operación | Obligaciones del mes (cierre contable, declaración de IVA con débito − crédito estimado, ISR trimestral) con fecha y días restantes. Referencias, no sustituyen al contador. |
| P19 | **Configuración** | Operación | Solo Gerencia: saldo del banco, tipo de cambio, umbral de auto-aprobación, mínimo de caja, datos de la imagen de cobro, gastos fijos (monto/moneda/día), usuarios y roles. |
| P20 | **Directorio** | Operación | Clientes y proveedores con NIT, contacto y teléfono. Alta de cliente. |

Además: primera ejecución (`/api/setup`, crea la cuenta de Gerencia), login (sesión de 30 días) y cambio de la propia contraseña.

### 1.2 Acciones de negocio (42, `POST /api/accion`)

| Acción | Permiso | Qué hace |
|---|---|---|
| `ciclo` | ciclo | Corre el ciclo automático ahora |
| `cobro` | cobrar | Registra un cobro (monto ≤ saldo, forma, referencia) |
| `aprobar` | aprobar | Aprueba un gasto «Por aprobar» |
| `rechazar` | aprobar | Rechaza un gasto «Por aprobar» |
| `pagar` | pagar | Marca pagado un gasto aprobado (exige factura) |
| `facturaCxp` | pagar | Anota la factura del proveedor (puede auto-aprobar) |
| `confMov` | cobrar | Confirma la conciliación sugerida de un movimiento |
| `clasMov` | pagar | Clasifica un movimiento sin coincidencia |
| `okAlerta` | aprobar | Resuelve una alerta (aprueba y concilia si es un pago) |
| `cotEstado` | crear | Cambia el estado de una cotización |
| `cotProy` | crear | Convierte una cotización aprobada en proyecto |
| `nuevoProyecto` | crear | Crea un proyecto |
| `proyecto` | crear | Cambia estado u horas de un proyecto |
| `movimiento` | pagar | Registra un movimiento bancario y ajusta el saldo |
| `okNota` | config | Marca resuelta la nota de un cliente |
| `recordar` | cobrar | Prepara un recordatorio manual de cobro |
| `estados` | cobrar | Prepara estados de cuenta de todos los clientes con saldo |
| `msgEnviado` | cobrar | Marca un mensaje como enviado |
| `togRegla` | config | Activa / desactiva una regla |
| `togRec` | config | Activa / pausa un fee recurrente |
| `nuevaCot` | crear | Crea una cotización |
| `nuevaRec` | config | Crea un fee recurrente |
| `nuevaCxc` | crear | Crea una cuenta por cobrar manual |
| `nuevaCxp` | crear | Registra un gasto (puede auto-aprobar) |
| `nuevoCliente` | clientes | Crea un cliente |
| `editarCliente` | config | Edita datos del cliente, montos de sus fees y totales de sus cuentas abiertas |
| `masIva` | cobrar | Agrega o quita el IVA 12 % a una cuenta |
| `facEmitida` | cobrar | Marca / desmarca «factura emitida» |
| `nuevoProveedor` | pagar | Crea un proveedor |
| `cfg` | config | Guarda un parámetro (saldo, umbral, mínimo, tc, datos de depósito, mensaje) |
| `fijo` | config | Cambia monto y día de un gasto fijo |
| `nuevoFijo` | config | Crea un gasto fijo (y su proveedor) |
| `nuevoUsuario` | config | Crea un usuario |
| `rolUsuario` | config | Cambia el rol de un usuario |
| `activoUsuario` | config | Activa / desactiva un usuario |
| `claveUsuario` | config | Cambia la contraseña de otro usuario |
| `miClave` | — | Cambia la propia contraseña |
| `logoCliente` | clientes | Sube o quita el logo (PNG/JPG/WebP ≤ 3 MB) |
| `estiloCliente` | clientes | Guarda Instagram, colores y estilo |
| `contenidoCliente` | clientes | Guarda el contenido contratado por mes |
| `subirTarjeta` | pagar | Sube un estado de cuenta de la tarjeta (≤ 15 MB) |
| `estadoTarjeta` | pagar | Marca el estado de cuenta como revisado |

### 1.3 Reglas automáticas (ciclo diario, 9 reglas)

El Backoffice numera a1…a10 pero **no existe a2** (hay 9 reglas). Un hilo revisa cada 5 min; si el ciclo no ha corrido hoy y ya son las 6:00, corre en este orden y hace el respaldo del día.

| ID | Regla | Cuándo | Comportamiento exacto |
|---|---|---|---|
| a1 | Proyecto entregado → CxC | Cada ciclo | Al marcar un proyecto «Entregado», crea la CxC por el saldo del presupuesto que falta facturar. |
| a3 | Fees mensuales recurrentes | Diario 6:00 | Mientras `prox ≤ hoy`: crea la CxC «concepto — mes año» por el monto y mueve `prox` un mes (respeta fin de mes). |
| a4 | Recordatorios de cobro | Diario 6:00 | Etapas −3, 0, +7, +15, +30 días respecto al vencimiento. Prepara **solo la etapa más reciente no hecha**. Canal: correo hasta el vencimiento; WhatsApp + correo después. Queda en la bandeja. |
| a5 | Cliente moroso → «Pausar» | Diario | Cliente con una cuenta con saldo y > 30 días vencida ⇒ «Pausar»; se quita sola cuando ya no hay saldo vencido +30. |
| a10 | Gastos fijos → pagos del mes | Mensual, día 1 | Crea una CxP «Aprobada» por cada gasto fijo con monto > 0 que aún no tenga la del mes; vence el día configurado (máximo 28). USD → GTQ al tipo de cambio. |
| a6 | Auto-aprobar gastos pequeños | Al registrar gasto | Gasto «Por aprobar» con factura y `total ≤ umbral` ⇒ «Aprobada». |
| a9 | Pedir factura al proveedor | Diario | Gasto sin factura con ≥ 3 días de registrado ⇒ prepara el mensaje al proveedor y retiene el pago (no se puede pagar sin factura). |
| a7 | Conciliación bancaria | Cada ciclo | Ingreso: busca una CxC con saldo = monto; si el nombre del cliente aparece en la descripción, cobra y concilia; si no, sugiere. Egreso: busca un gasto aprobado por el mismo monto y lo paga; si solo hay uno «Por aprobar», crea alerta de pago sin aprobación. |
| a8 | Alerta de flujo de caja | Diario | Proyecta 8 semanas; si algún saldo semanal < mínimo, crea alerta. |

Procesos fuera del ciclo: respaldo diario (60 copias), `migrar()` al arrancar (renumera «F-n» → «n» y deduce el contenido contratado desde el texto del paquete) y una tarea programada externa de Claude (7:00) que escribe el resumen de grupos de WhatsApp en un archivo local que el sistema solo lee.

### 1.4 Reglas de negocio y fórmulas (a replicar exactamente)

| Regla | Fórmula |
|---|---|
| Saldo | `saldo = total − cobrado`, redondeado a 2 decimales |
| Vencimiento | `vence = emisión + días de crédito del cliente` (bug: crédito 0 o vacío ⇒ 5; ver §5) |
| +IVA 12 % por cuenta | Activar: `base = total; total = round(base × 1.12, 2); IVA = total − base`. Quitar: `total = base`, **solo si cobrado ≤ base**. Al editar el monto de una cuenta con IVA se escribe la base y el total se recalcula |
| IVA contenido (reportes) | `IVA = monto − monto / 1.12` solo para clientes con factura (y «Por confirmar», según Presupuesto y Calendario); los «Sin factura» no lo descuentan |
| Retención ISR a proveedor | `ISR = total / 1.12 × 5 %` si el proveedor tiene la marca ISR |
| Gastos en USD | `monto Q = monto USD × tipo de cambio` (parámetro `tc`) |
| Fee recurrente | ver a3 |
| Recordatorios | ver a4 |
| Moroso | ver a5 |
| Gastos fijos | ver a10 |
| Auto-aprobación | ver a6 (umbral = parámetro) |
| Pedir factura | ver a9 |
| Conciliación | ver a7 |
| Flujo de caja 8 semanas | Saldo inicial = Σ saldos de cuentas bancarias. Por semana: + saldos de CxC que vencen (las vencidas caen en la semana 1) + fees activos de los próximos 3 meses (fecha + crédito) − gastos por aprobar o aprobados que vencen − gastos fijos aún no generados. Si algún saldo semanal < mínimo ⇒ alerta |
| Ingreso mensual | Σ fees activos que no son reembolso de pauta y ya arrancaron; «por arrancar» = los que inician después de hoy |
| Días para cobrar | Promedio de días entre emisión y último cobro de las cuentas ya cobradas |
| Presupuesto 3 meses | Fees mensuales sin IVA + cuotas únicas sin IVA − gastos fijos = resultado antes de planilla. A clientes con factura o por confirmar se les descuenta el IVA; a los sin factura no. USD al `tc` |
| Calendario fiscal | Cierre contable del mes (conciliar bancos, cerrar CxC/CxP) · Declaración de IVA del mes = débito (clientes con factura o por confirmar) − crédito (gastos fijos en quetzales con factura) · ISR trimestral (pago a cuenta sobre la utilidad del trimestre). Fechas tomadas de la captura **[FIDELIDAD: confirmar la fórmula exacta de fechas con el código]** |
| Cuenta «Sin factura» | Cliente con factura = «No» ⇒ sus cuentas nacen «Sin factura» |
| Plantilla de recordatorio | «Hola {contacto}, le saludamos de TORO Content Factory. Le recordamos que el pago de Q{saldo} ({concepto}) vence {el d mmm | hoy}. Si ya realizó el pago, por favor envíenos la boleta. ¡Gracias!» (el contacto cae al nombre del cliente si está vacío) |

### 1.5 Tablas (20)

| Tabla | Propósito | Notas para migrar |
|---|---|---|
| `clientes` | Marcas a las que se produce contenido | factura Sí/No/Por confirmar, crédito, paquete, contacto/email/teléfono, nota + notaOk, pausa, logo, contenido JSON `[[tipo, cantidad]]`, ig, c1–c3, estilo |
| `proveedores` | Proveedores y gastos fijos | tipo (Servicio / Suscripción en dólares), marca ISR |
| `proyectos` | Proyectos puntuales (ID de ClickUp) | Vacía |
| `cotizaciones` | Cotizaciones | Vacía |
| `recurrentes` | Fees mensuales | concepto, monto, inicio, prox, activo, reemb |
| `cxc` | Cuentas por cobrar | fel, sinFac, emision, vence, total, cobrado, rem (etapas), unica, origen, facOk, facFecha, masIva, base |
| `cxp` | Cuentas por pagar | prov, proyecto, factura («Recurrente» en fijos), fecha, vence, total, estado, pagado, fijo, mes, pedida |
| `cuentas` | Cuentas bancarias | Hoy una; saldo a mano |
| `movs` | Movimientos bancarios | Vacía; estado nuevo/sugerido/conciliado/alerta/sin |
| `fijos` | Gastos fijos presupuestados | n, monto, mon GTQ/USD, dias JSON, sf (sin fecha), nota |
| `reglas` | Reglas del ciclo | orden, nombre, descripción, cuándo, on, contador |
| `alertas` | Alertas para Gerencia | Vacía; mov, flujo, mensaje, ok |
| `mensajes` | Mensajes preparados | ref (cxc/cxp/cliente), para, canal, etapa, texto, creado, enviado |
| `cfg` | Parámetros clave → valor | umbral, minimo, tc, banco, cuentaTipo, cuentaNum, cuentaNombre, cobroTel, msgEquipo + internos (semilla, ultimo, ultimoDia) |
| `eventos` | Historial de cada CxC/CxP | Texto libre; los cobros llevan el monto dentro del texto («Cobro Q… · forma · referencia») |
| `bitacora` | Registro por usuario (solo se agrega) | |
| `autolog` | Registro del piloto | |
| `usuarios` | Usuarios | rol gerencia/contabilidad/cuentas; **no migrar contraseñas** |
| `sesiones` | Sesiones | No se migra |
| `tarjeta` | Estados de cuenta de la tarjeta | Vacía |

Archivos: logos de clientes y un comprobante sin referencia en ninguna tabla (`archivos-adjuntos/indice.csv`).

---

## 2. Correspondencia Backoffice → Sistema Toro

Leyenda: **YA EXISTE** (equivalente) · **EXTENDER** (qué falta) · **NUEVO MÓDULO / NUEVA PANTALLA** (ruta y grupo de navegación).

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

El grupo «ERP» actual se reparte entre Ingresos, Egresos y Operación. Cada entrada nueva se declara en `theme/modulos.js` (nombre + ícono lucide neutro) y en `Layout.jsx`; se oculta según capacidades (§4).

### 2.2 Tabla de correspondencia

| # | Función del Backoffice | En Sistema Toro hoy | Decisión | Detalle |
|---|---|---|---|---|
| 1 | Inicio «dossier» | Dashboard (KPIs comerciales/financieros) | **NUEVA PANTALLA** — `/` · General | Dossier por rol: frase de situación, 4 cifras, «Lo que tienes que hacer» (Urgente / Esta semana / Cuando puedas, cada ítem enlaza a la acción), próximos 7 días (vencimientos de cobro y de producción), clientes con saldo. El Dashboard actual pasa a **Tablero** (fila 2). Ver decisión D12. |
| 2 | Tablero | Dashboard | **EXTENDER** — se renombra Tablero, `/tablero` · General | Agregar: saldo en bancos, por pagar en espera de aprobación, cobrado del mes por cobros reales, flujo proyectado 8 semanas con línea del mínimo, antigüedad de cartera (4 tramos), vista previa de bandeja, últimas acciones del piloto y «Ejecutar ciclo». Lo comercial actual se conserva. |
| 3 | Bandeja | Campana de alertas (`Alerta` + bell) | **NUEVA PANTALLA** — `/bandeja` · General | Agrega en una lista: alertas sin resolver, gastos por aprobar, mensajes preparados (copiar / abrir WhatsApp / enviar por correo / marcar enviado), notas de clientes por resolver, saldo bancario faltante o desactualizado. Contador en el sidebar. La campana sigue igual. |
| 4 | Clientes y pagos | Clientes (lista + ficha) | **EXTENDER** — `/clientes` · Ingresos | Vista «Pagos» en la lista con las columnas del Backoffice (fee mensual, cobrado/generado del mes, saldo/vencido, próximo cobro, último pago, factura del mes, badge «Pausar») y acciones Registrar cobro / Imagen de cobro. Ficha: campos nuevos (§3.1), logo, contenido contratado, estilo y colores, nota pendiente. Bloque inferior «Contenido del mes» y «Pagos de Toro del mes». |
| 5 | Directorio | Clientes + ContactoCliente + Equipo | **YA EXISTE** (con Proveedores, fila 13) | Clientes con NIT/contacto/teléfono ya está; proveedores pasan a su propia pantalla. La búsqueda global cubre la consulta rápida. Sin pantalla nueva. |
| 6 | Imágenes de cobro | — (hay export html2canvas de gráficas) | **NUEVA PANTALLA** — pestaña de `/cobranza` · Ingresos (y acceso desde la fila del cliente) | Paso 1: datos de depósito (de la cuenta bancaria principal + parámetros). Paso 2: tarjeta por cliente con saldo, imagen generada en canvas en el navegador (logo, cuentas, total, desglose de IVA si aplica, datos de depósito, mensaje del equipo), estilos Moderno / Elegante / Divertido / Minimal con los colores del cliente; «Copiar imagen» (Clipboard API) y «Copiar texto». **[FIDELIDAD]** sin el código fuente se reinterpreta el diseño a partir de la captura. |
| 7 | Cuentas por cobrar (+IVA, FEL, cobros parciales) | Facturas (`CuotaPago`): estado PENDIENTE/ENVIADA/PAGADA, VENCIDA derivada, número de factura, archivos | **EXTENDER** — `/facturas`, etiqueta «Cuentas por cobrar» · Ingresos | Agregar: cobros parciales con historial (`CobroCuota`), saldo derivado, «+ IVA 12 %» con base, «Sin factura», «Factura emitida» + fecha (FEL en VentamaticFEL; aquí solo se marca), origen, reembolso de pauta, filtros del Backoffice (Abiertas / Vencidas / Vencen en 7 días / Abonadas / Cobradas / Todas), cifras (incl. días para cobrar), gráfica facturado vs. cobrado, panel lateral con historial. «Nueva CxC» crea la cuenta sin obligar a navegar a un proyecto (D2). |
| 8 | Fees recurrentes | Proyectos RECURRENTE con cuotas pregeneradas hasta el 31 dic, vencimiento al último día del mes | **NUEVA PANTALLA** (vista) — `/fees` · Ingresos, sobre el modelo existente **EXTENDIDO** | Un fee = un `Proyecto` RECURRENTE (no se crea otro concepto). Campos nuevos: próximo cobro, reembolso de pauta. Generación con la semántica del Backoffice (a3: justo a tiempo, vence por crédito del cliente). Pantalla: lista de fees con toggle activo, «Nuevo fee», activos hoy / por arrancar. Ver D1. |
| 9 | Cobranza y recordatorios | Regla `factura-vencida` (email interno a Toro, no al cliente) | **NUEVO MÓDULO** — `/cobranza` · Ingresos | Tabla de cuentas abiertas con secuencia −3/0/+7/+15/+30 (estado de cada etapa leído del ledger), siguiente paso, «Recordar ahora»; «Preparar estados de cuenta»; regla a4. `factura-vencida` (aviso interno) se mantiene. |
| 10 | Mensajes preparados | — | **NUEVO** (modelo + componente) — en Cobranza y Bandeja | Mensajes con texto listo, canal, etapa, creado/enviado. Copiar al portapapeles, abrir `wa.me` con el texto, o enviar por correo 1‑a‑1 (Resend). Ver D8. |
| 11 | Cuentas por pagar | Costos (`Costo`: DIRECTO/FIJO, periodicidad, comprobantes R2) | **EXTENDER** — `/costos`, etiqueta «Cuentas por pagar» · Egresos | Agregar: estado (Por aprobar / Aprobada / Rechazada / Pagada), proveedor obligatorio, número de factura del proveedor, vencimiento, pagado + fecha de pago, retención ISR estimada, factura pedida, origen gasto fijo + mes. Pagar exige factura. Lo de costos directos por proyecto se conserva. |
| 12 | Aprobaciones | — | **NUEVA PANTALLA** — `/aprobaciones` · Egresos | Gastos «Por aprobar» con aprobar / rechazar; debajo, bitácora de usuarios (de `LogActividad`). Solo capacidad `aprobar`. |
| 13 | Proveedores (con ISR) | `Colaborador` con `tipo = PROVEEDOR` (sin NIT ni marca ISR) | **EXTENDER** modelo + **NUEVA PANTALLA** `/proveedores` · Egresos | Agregar NIT, marca de retención ISR, tipo (Servicio / Suscripción USD). La pantalla Equipo muestra solo colaboradores; Proveedores muestra los de tipo PROVEEDOR. Ver D10. |
| 14 | Gastos fijos (GTQ/USD) | `Costo` tipo FIJO + periodicidad MENSUAL/ANUAL (se prorratea en reportes; no genera pagos) | **NUEVO MÓDULO** — `/gastos-fijos` · Egresos (y bloque en Configuración) | Modelo `GastoFijo` (plantilla) que genera cada mes su CxP aprobada (a10). Ver D11 para no contar doble con los `Costo` FIJO actuales. |
| 15 | Bancos y conciliación | Flujo de caja (reporte mensual derivado; sin bancos) | **NUEVO MÓDULO** — `/bancos` · Tesorería | Varias cuentas bancarias (corrige el «una sola cuenta» del Backoffice), saldo, movimientos, % conciliado, sugerencias, confirmar / clasificar (a7). |
| 16 | Tarjeta empresarial | — (R2 ya existe para archivos) | **NUEVO MÓDULO** — `/tarjeta` · Tesorería | Subida a R2 (PDF/CSV/XLSX/XLS/PNG/JPG ≤ 15 MB, validando firma), mes, nota, Por revisar / Revisado, quién subió. Capacidad `pagar`. |
| 17 | Ingresos por cliente | Reportes: utilidad por proyecto; composición de ingreso | **NUEVA PANTALLA** — `/ingresos` · Inteligencia | Por cliente: preferencia de factura, contenido, mensual hoy, por arrancar, cuotas únicas, reembolso de pauta (no ingreso), costos directos, peso en el ingreso. |
| 18 | Presupuesto 3 meses | — | **NUEVA PANTALLA** — `/presupuesto` · Inteligencia | Resultado mensual proyectado de 3 meses con las fórmulas de §1.4 y la lista de gastos fijos del mes (marca «falta monto»). |
| 19 | Calendario fiscal | Reportes → IVA e ISR del período | **NUEVA PANTALLA** — `/calendario-fiscal` · Inteligencia | Obligaciones del mes con fecha, días restantes, monto estimado y detalle. Depende de D4 (régimen). |
| 20 | Flujo de caja 8 semanas | Reportes → Flujo de caja mensual (cobrado vs egresos) | **EXTENDER** — servicio nuevo + Tablero y Bancos | Proyección semanal con la fórmula exacta del Backoffice. El reporte mensual actual se mantiene. |
| 21 | Automatizaciones y su registro | Motor de reglas (registry + ledger + scheduler) y API `/api/automatizaciones`; **sin pantalla** | **EXTENDER** motor + **NUEVA PANTALLA** `/automatizaciones` · Sistema | Pantalla con todas las reglas (las 13 actuales + las financieras): descripción, cuándo, interruptor, contador (ejecuciones SUCCESS del ledger), registro del piloto, «Ejecutar ciclo ahora». Orquestador `ciclo-financiero` (§6, Fase 2). |
| 22 | Reglas a1–a10 | 13 reglas propias | **NUEVO** (una regla por archivo en `reglas/`) | Ver §6. a1 se engancha a un evento nuevo `proyecto.terminado`; a3 reemplaza la semántica de `cuotas-recurrentes` detrás de flag (D1). |
| 23 | Alertas | `Alerta` (clave única, nivel, leída) + campana | **EXTENDER** | Agregar resuelta / resuelta por / fecha y vínculo opcional a movimiento bancario; «Resolver» aprueba y concilia si es un pago (okAlerta). |
| 24 | Configuración financiera | `Configuracion` clave→valor (tipoCambio, umbralCaja) + Datos de Toro | **EXTENDER** — sección «Finanzas» en `/configuracion` | Parámetros: umbral de auto-aprobación, mínimo de caja, días de crédito por defecto, datos de depósito para la imagen (banco/tipo/número/a nombre de, desde la cuenta bancaria principal), WhatsApp para la boleta, mensaje del equipo. Saldo bancario se edita en Bancos. |
| 25 | Roles | ADMIN / EDITOR / LECTOR + restricción financiera, matriz en código | **EXTENDER** | Roles nuevos CONTABILIDAD y EJECUTIVO + capacidades de acción. Ver §4. |
| 26 | Cotizaciones | Cotizaciones completas (PDF, plantillas, líneas, pipeline) | **YA EXISTE** (superior) | Nada que migrar (tabla vacía). |
| 27 | Proyectos | Proyectos completos (cuotas, costos, producción) | **YA EXISTE** + **EXTENDER** | Agregar ID de ClickUp opcional y horas registradas (opcionales); evento `proyecto.terminado` para a1. |
| 28 | Bitácora de usuarios | `LogActividad` (se purga a 6 meses) | **YA EXISTE** | Se muestra en Aprobaciones. Importación del histórico: D14. |
| 29 | Historial de cuenta (eventos) | `LogActividad` por entidad | **EXTENDER** | El historial de una cuenta se arma de tablas permanentes: cobros, mensajes, ledger de recordatorios y notas; el log complementa. |
| 30 | Usuarios / mi contraseña | Usuarios con invitación, reset de contraseña, perfil | **YA EXISTE** | Mínimo un ADMIN activo ya se protege (anti-lockout). |
| 31 | Respaldo diario | Backup nocturno a R2 (`backup-diario`) | **YA EXISTE** (superior: fuera de la máquina) | — |
| 32 | Resumen de grupos de WhatsApp | — | **DIFERIR** | Depende de un archivo local de la Mac. Ver D13. |
| 33 | Contenido contratado por mes | Producción (unidades por proyecto) | **EXTENDER** Cliente | Campo estructurado en el cliente; se muestra en Clientes y en Ingresos por cliente. No genera unidades de producción (no hay entregas reales en el Backoffice). |
| 34 | «Pausar» (moroso) | `Cliente.activo` | **EXTENDER** (derivado) | Estado derivado, no almacenado (principio del repo): badge en Clientes, Inicio, Bandeja y tarjetas de Producción. Ver §3.1. |

---

## 3. Cambios al modelo de datos (Prisma)

Todas las migraciones son **aditivas** (columnas nuevas con default o nullable, modelos nuevos, `ALTER TYPE … ADD VALUE`), con el patrón manual del repo (timestamp mayor que `20260803120000`). Nada se renombra ni se borra. Los modelos nuevos llevan soft delete (`eliminado/fechaEliminacion/eliminadoPor`) y se agregan a `MODELOS_SOFT_DELETE`, salvo los ledgers append-only. Dinero en `Decimal(14,2)`.

### 3.1 Cliente (extender)

| Campo | Tipo | Por qué |
|---|---|---|
| `preferenciaFactura` | enum `PreferenciaFactura { SI NO POR_CONFIRMAR }` default `POR_CONFIRMAR` | Factura Sí / No / Por confirmar. «No» ⇒ sus cuentas nacen «Sin factura»; IVA contenido solo a SI y POR_CONFIRMAR |
| `diasCredito` | `Int?` | Días de crédito. `null` ⇒ parámetro `diasCreditoDefault` (5). **0 = contado** (corrige el bug) |
| `paquete` | `String?` | Descripción libre del paquete contratado |
| `contenidoMensual` | `Json @default("[]")` | `[{ tipo: "Reels", cantidad: 10 }, …]` |
| `notaPendiente` | `String?` | Dato por aclarar (aparece en Bandeja) |
| `notaResuelta` | `Boolean @default(false)` | okNota |
| `instagram` | `String?` | Usuario de Instagram |
| `colorMarca1/2/3` | `String?` (#rrggbb, validado) | Colores para la imagen de cobro |
| `estiloCobro` | enum `EstiloCobro { MODERNO ELEGANTE DIVERTIDO MINIMAL }` default `MINIMAL` | Estilo de la imagen de cobro |
| `logo` | `String?` (clave R2) | Logo (PNG/JPG/WebP ≤ 3 MB) |

**«Pausar» (moroso) NO se almacena**: se deriva al leer (`tiene alguna cuenta con saldo > 0 y vencida hace > 30 días`), igual que `VENCIDA`. El Backoffice lo guarda pero lo pone y quita solo, sin acción manual; derivarlo da el mismo comportamiento sin desincronizarse. La regla a5 solo notifica cuando un cliente entra en mora.

### 3.2 CuotaPago = cuenta por cobrar (extender)

| Campo | Tipo | Por qué |
|---|---|---|
| `clienteId` | `Int?` FK → Cliente | Acceso directo al cliente (hoy se llega vía proyecto). Backfill desde el proyecto en la migración |
| `fechaEmision` | `DateTime?` | Emisión; base del vencimiento y de «días para cobrar». Backfill: `fechaEnvio` o `fechaVencimiento` |
| `masIva` | `Boolean @default(false)` | Se le agregó IVA 12 % |
| `base` | `Decimal(14,2)?` | Monto sin IVA cuando `masIva` |
| `sinFactura` | `Boolean @default(false)` | Cuenta sin factura FEL (nace así si el cliente es «No») |
| `facturaEmitida` | `Boolean @default(false)` | FEL emitida (se emite en VentamaticFEL; aquí solo se marca). `numeroFactura` existente guarda serie/número |
| `fechaFacturaEmitida` | `DateTime?` | Cuándo se marcó |
| `origen` | `String?` (`FEE_RECURRENTE` / `MANUAL` / `PROYECTO_TERMINADO` / `PLAN_PAGOS` / `IMPORTACION`) | De dónde salió |
| `reembolso` | `Boolean @default(false)` | Reembolso de pauta: es cuenta por cobrar pero **no ingreso** |

- **Cobrado y saldo se derivan** de `CobroCuota`: `cobrado = Σ cobros`, `saldo = round(total − cobrado, 2)`. `estado = PAGADA` y `fechaPago` (último cobro) se siguen escribiendo al saldar, para que todo lo que hoy lee `estado/fechaPago` (reportes, reglas, MCP) siga funcionando. La migración crea un `CobroCuota` por cada cuota ya PAGADA (monto total, en su `fechaPago`), así el saldo derivado coincide desde el día uno.
- **Etapas de recordatorio** no van en columna: viven en el ledger `AutomatizacionEjecucion` (`reglaKey = 'recordatorio-cobro'`, `periodo = 'etapa:-3' | 'etapa:0' | …`), que ya garantiza idempotencia (principio 7). La pantalla Cobranza lee de ahí.
- «Cuota única» se deriva: cuota de un proyecto tipo PROYECTO.
- «Abonada» se deriva: `0 < cobrado < total`.

**Nuevo `CobroCuota`** (cobros parciales, historial permanente):

```prisma
model CobroCuota {
  id           Int       @id @default(autoincrement())
  cuotaId      Int
  cuota        CuotaPago @relation(fields: [cuotaId], references: [id])
  monto        Decimal   @db.Decimal(14, 2)   // ≤ saldo (validado en server)
  fecha        DateTime
  forma        String    // Transferencia / Depósito / Efectivo / Cheque / Tarjeta
  referencia   String?
  movimientoId Int?      // si salió de la conciliación bancaria
  registradoPor String
  creadoEn     DateTime  @default(now())
  // + soft delete (anular un cobro = soft delete con log; recalcula estado)
}
```

### 3.3 Proyecto (extender) — fees recurrentes y a1

| Campo | Tipo | Por qué |
|---|---|---|
| `proximoCobro` | `DateTime?` | `prox` del fee: fecha de la próxima cuenta a generar (a3) |
| `esReembolso` | `Boolean @default(false)` | Fee de reembolso de pauta (no cuenta como ingreso); sus cuotas heredan `reembolso` |
| `clickupId` | `String?` | ID de la tarea en ClickUp (referencia) |
| `horas` | `Decimal(8,2)?` | Horas registradas |

`valorTotal` sigue siendo el monto mensual del fee. «Desde» = `fechaInicio`. Activo/pausado = `estado` ACTIVO/PAUSADO existente.

### 3.4 Proveedores = Colaborador tipo PROVEEDOR (extender)

| Campo | Tipo | Por qué |
|---|---|---|
| `nit` | `String?` | NIT del proveedor |
| `retieneIsr` | `Boolean @default(false)` | Se le retiene ISR 5 % sobre total/1.12 |
| `tipoProveedor` | `String?` (Servicio / Suscripción en dólares / otro) | Clasificación del Backoffice |

### 3.5 Costo = cuenta por pagar (extender) + `GastoFijo` (nuevo)

| Campo en `Costo` | Tipo | Por qué |
|---|---|---|
| `estadoPago` | enum `EstadoPago { POR_APROBAR APROBADA RECHAZADA PAGADA }?` | Flujo de aprobación. `null` = costo heredado sin flujo (backfill a `PAGADA` con `fechaPago = fecha`, ver D11) |
| `numeroFactura` | `String?` | Factura del proveedor («Recurrente» para fijos, como el Backoffice) |
| `fechaVencimiento` | `DateTime?` | Cuándo se paga |
| `montoPagado` | `Decimal(14,2)?` | Pagado |
| `fechaPago` | `DateTime?` | |
| `facturaPedida` | `Boolean @default(false)` | Ya se preparó el pedido de factura (además del ledger de a9) |
| `gastoFijoId` | `Int?` FK → GastoFijo | Lo generó un gasto fijo |
| `mes` | `String?` (`AAAA-MM`) | Mes del gasto fijo; `@@unique([gastoFijoId, mes])` = idempotencia de a10 |
| `montoOriginal` / `monedaOriginal` / `tipoCambioAplicado` | `Decimal?` / `Moneda?` / `Decimal(10,4)?` | Fijos en USD: se guarda en GTQ convertido al `tc` del día de generación (fidelidad) sin perder el original |

La retención ISR estimada **no se guarda**: se calcula con `fiscal.retencionIsr(total)` cuando el proveedor tiene la marca.

```prisma
model GastoFijo {
  id          Int      @id @default(autoincrement())
  nombre      String
  proveedorId Int?     // Colaborador tipo PROVEEDOR (se crea con él, como nuevoFijo)
  monto       Decimal  @db.Decimal(14, 2)   // 0 = «falta monto»: no genera CxP
  moneda      Moneda   @default(GTQ)
  diasPago    Int[]    // días del mes (máx 28); vacío = sin fecha → día 1
  conFactura  Boolean  @default(true)       // para el crédito fiscal del Calendario
  nota        String?
  activo      Boolean  @default(true)
  // + soft delete
}
```

### 3.6 Tesorería (nuevos)

```prisma
model CuentaBancaria {
  id          Int      @id @default(autoincrement())
  nombre      String
  banco       String
  tipo        String           // Monetaria / Ahorro
  numero      String?          // SENSIBLE: solo capacidad cobrar/config; nunca al MCP
  aNombreDe   String?
  moneda      Moneda   @default(GTQ)
  saldo       Decimal  @db.Decimal(14, 2)   // a mano; se ajusta con cada movimiento
  saldoFecha  DateTime?
  principal   Boolean  @default(false)      // la que sale en la imagen de cobro
  // + soft delete
}

model MovimientoBancario {
  id          Int      @id @default(autoincrement())
  cuentaId    Int
  fecha       DateTime
  descripcion String
  monto       Decimal  @db.Decimal(14, 2)   // + entra, − sale
  estado      EstadoMovimiento @default(NUEVO) // NUEVO SUGERIDO CONCILIADO ALERTA SIN_COINCIDENCIA
  cuotaId     Int?     // conciliado/sugerido con una CxC
  costoId     Int?     // conciliado/sugerido con una CxP
  clasificacion String? // nota cuando no hay coincidencia (clasMov)
  registradoPor String
  // + soft delete
}

model EstadoCuentaTarjeta {
  id        Int      @id @default(autoincrement())
  mes       String   // AAAA-MM
  nombre    String   // nombre original
  clave     String   // objeto en R2
  tipo      String   // pdf csv xlsx xls png jpg
  tamano    Int
  nota      String?
  revisado  Boolean  @default(false)
  subidoPor String
  creadoEn  DateTime @default(now())
  // + soft delete
}
```

### 3.7 Mensajes, alertas, parámetros, importación

```prisma
model MensajePreparado {
  id          Int      @id @default(autoincrement())
  tipo        String   // RECORDATORIO ESTADO_CUENTA PEDIR_FACTURA MANUAL
  entidadTipo String   // FACTURA (CuotaPago) | COSTO | CLIENTE
  entidadId   Int
  para        String
  canal       String   // WHATSAPP CORREO WHATSAPP_CORREO PROVEEDOR
  etapa       String?  // -3 0 7 15 30 manual estado
  texto       String
  creadoEn    DateTime @default(now())
  enviadoEn   DateTime?
  enviadoPor  String?
  // + soft delete
  @@index([entidadTipo, entidadId])
}
```

- **`Alerta`** (extender): `resuelta Boolean @default(false)`, `resueltaPor String?`, `resueltaEn DateTime?`, `movimientoId Int?`. Tipos nuevos: `pago_sin_aprobacion`, `flujo_bajo_minimo`, `cliente_moroso`.
- **`Configuracion`** (claves nuevas, sin cambio de esquema): `umbralAprobacion`, `minimoCaja`, `diasCreditoDefault` (5), `cobroWhatsapp`, `mensajeEquipo`. `tipoCambio` ya existe (se deja de usar el 7.8 de respaldo en código: si no hay valor configurado, se muestra el faltante en Bandeja). `umbralCaja` y `minimoCaja` se unifican (D9).
- **`MapeoImportacion`** (nuevo, solo para la Fase 6): `origenTabla`, `origenId`, `modelo`, `destinoId`, `huella` (hash de la fila), `@@unique([origenTabla, origenId])`. Hace el import idempotente y conserva el número de cuenta del Backoffice (para referencias en mensajes viejos) sin agregar columnas al dominio.
- **`Rol`** (enum): `ALTER TYPE "Rol" ADD VALUE 'CONTABILIDAD'`, `'EJECUTIVO'`.

### 3.8 Qué se reutiliza (y no se duplica)

| Concepto Backoffice | Se reutiliza | Cómo |
|---|---|---|
| CxC | `CuotaPago` («Facturas») | Extendido; un solo concepto de cuenta por cobrar |
| Fee recurrente | `Proyecto` RECURRENTE | Extendido con `proximoCobro`/`esReembolso`; generación por a3 |
| Cuota única / producción | `Proyecto` PROYECTO + `CuotaPago` | D2 |
| CxP / gasto | `Costo` | Extendido con estado de pago; los costos directos por proyecto siguen igual |
| Proveedor | `Colaborador` tipo PROVEEDOR | Extendido |
| Flujo de caja | `reportes.flujoCaja` (mensual) | Se mantiene; la proyección de 8 semanas es un servicio nuevo que usa bancos |
| Reglas / autolog / contador | Motor de automatizaciones + ledger + `Automatizacion` | Reglas nuevas en `reglas/`; contador = ejecuciones SUCCESS; on/off = `Automatizacion.activa` |
| Alertas | `Alerta` | Extendida |
| Bitácora / eventos | `LogActividad` + `Nota` | D14 |
| cfg | `Configuracion` + `Empresa` (datos de Toro) | Claves nuevas |
| Imagen de cobro | R2 (logos) + utilidades de exportación del cliente | Canvas en el navegador |

---

## 4. Roles y permisos

### 4.1 Mapeo

| Backoffice | Sistema Toro | Notas |
|---|---|---|
| Gerencia | **ADMIN** | Bypass total hard-coded (anti-lockout). El usuario actual de Gerencia se asocia al admin existente; no se migran contraseñas |
| Contabilidad | **CONTABILIDAD** (rol nuevo) | Sin restricción financiera |
| Ejecutivo de cuentas | **EJECUTIVO** (rol nuevo) | Ve montos (crea CxC y gastos), pero no cobra, no paga, no aprueba, no configura. **No ve el número de cuenta bancaria** (corrige el hallazgo de seguridad #3) |
| — | EDITOR / LECTOR | Se conservan tal cual (D9 sobre su alcance en lo nuevo) |

### 4.2 Capacidades (los 7 permisos del Backoffice)

Se agregan como **capacidades de acción** en `permisos/matriz.js` (junto a los `flags` existentes), declaradas por rol en código y resueltas una vez por request. Middleware nuevo `requiereCapacidad('cobrar')` para los endpoints financieros nuevos; las pantallas ocultan lo que no corresponde, el server rechaza con 403 y mensaje.

| Capacidad | Qué permite | ADMIN | CONTABILIDAD | EJECUTIVO | EDITOR | LECTOR |
|---|---|:-:|:-:|:-:|:-:|:-:|
| `crear` | Crear CxC, gastos, cotizaciones, proyectos | ✓ | ✓ | ✓ | ✓ | — |
| `clientes` | Crear clientes; logo, estilo, contenido | ✓ | — | ✓ | ✓ | — |
| `cobrar` | Cobros, +IVA, factura emitida, recordatorios, mensajes, confirmar conciliación de ingresos | ✓ | ✓ | — | ✓¹ | — |
| `pagar` | Pagos, factura de proveedor, bancos, proveedores, tarjeta | ✓ | ✓ | — | — | — |
| `ciclo` | Ejecutar el ciclo automático | ✓ | ✓ | — | — | — |
| `aprobar` | Aprobar / rechazar gastos, resolver alertas | ✓ | — | — | — | — |
| `config` | Parámetros, editar cliente y totales, fees, reglas, gastos fijos, usuarios | ✓ | — | — | — | — |

¹ EDITOR hoy puede marcar facturas pagadas; conservarle `cobrar` evita romper ese flujo (D9).

Object-level para los objetos nuevos (`bandeja`, `cobranza`, `fee`, `aprobacion`, `proveedor`, `gastoFijo`, `banco`, `tarjeta`, `presupuesto`, `calendarioFiscal`, `ingresosCliente`) se agrega a `OBJETOS` y `OBJETO_POR_RUTA`; lo no declarado es NADA (fail-closed). Field-level: se suman a `CAMPOS_FINANCIEROS` los campos nuevos con dinero (`saldo`, `base`, `montoPagado`, `montoOriginal`, `retencionIsr`, `porCobrar`, `vencido`, …) y `numero` de cuenta bancaria se excluye explícitamente de toda respuesta sin capacidad `cobrar`/`config` y de todas las tools del MCP.

---

## 5. Riesgos y decisiones que necesito que tomes

1. **D1 — Semántica de los fees recurrentes.** Hoy Sistema Toro pregenera todas las cuotas del año (hasta el 31 dic) con vencimiento al último día del mes. El Backoffice genera cada cuenta **justo en su fecha** (`proximoCobro ≤ hoy`) con `vence = emisión + días de crédito`. **Recomiendo** adoptar la del Backoffice para todos los proyectos RECURRENTE, detrás del flag `FINANZAS_CICLO_ENABLED` (default OFF); al encenderlo, las cuotas futuras pregeneradas y sin cobros se pasan a la papelera (revisable) y la proyección se calcula sin guardar cuotas futuras. Mientras el flag esté apagado, `cuotas-recurrentes` sigue como hoy.
2. **D2 — Cuentas por cobrar sin proyecto.** `CuotaPago.proyectoId` es obligatorio. **Recomiendo** no tocarlo: «Nueva CxC» sin proyecto crea en un paso un `Proyecto` tipo PROYECTO con el concepto (una cuota única de arranque o de producción ES un proyecto) y su cuota. Alternativa: volver `proyectoId` opcional (más invasivo: muchas consultas asumen el proyecto).
3. **D3 — Nombres en la UI.** **Recomiendo** renombrar las etiquetas «Facturas» → «Cuentas por cobrar» y «Costos» → «Cuentas por pagar» (rutas sin cambio). Con «Factura emitida» como concepto propio, llamar «factura» a una cuenta «sin factura» confunde. Actualizar CLAUDE.md y DESIGN.md.
4. **D4 — Régimen fiscal de Toro.** `fiscal.js` asume ISR 5 % sobre la base del ingreso (régimen opcional simplificado). El Backoffice muestra **ISR trimestral sobre utilidades** y actúa como **agente de retención** (5 % a proveedores marcados), lo que apunta al régimen sobre utilidades. Hay que confirmarlo con el contador. **Recomiendo** parametrizar el régimen en `Empresa.regimenFiscal` y que `fiscal.js` decida; mientras no se confirme, los reportes actuales no cambian y el Calendario muestra el ISR trimestral sin monto, como el Backoffice.
5. **D5 — IVA solo para clientes con factura en los reportes existentes.** Hoy Reportes, utilidad y flujo calculan IVA sobre todo lo cobrado. **Recomiendo** que `fiscal.js` exponga `ivaContenido(monto, conFactura)` y que todos los reportes lo usen (POR_CONFIRMAR cuenta como con factura, igual que el Backoffice). Las cuentas existentes nacen `sinFactura = false`, así que los números de hoy no cambian hasta marcar un cliente como «No».
6. **D6 — Bugs documentados del Backoffice: los corrijo y lo marco en el código.** (a) Crédito 0 ⇒ 5 días: 0 = contado, solo `null` usa el default. (b) Conciliación con la primera coincidencia: concilio automático solo si hay **exactamente un** candidato; con varios, queda «Sugerido». (c) Una sola cuenta bancaria fija: multi-cuenta. (d) No se puede borrar nada: soft delete + papelera. (e) Edición limitada de proveedores/gastos/proyectos: edición general con log. (f) Número de cuenta visible a todos los roles: solo con `cobrar`/`config`. (g) Sesiones sin limpieza, respaldos sin rotación, CSRF casero, HTTP sin TLS: no aplican (JWT, backups en R2, HTTPS). ¿De acuerdo con corregir las 6?
7. **D7 — Quitar el IVA con cobros mayores a la base.** El Backoffice lo impide en silencio. **Recomiendo** rechazo explícito con mensaje (principio 10).
8. **D8 — Envío de mensajes.** El Backoffice nunca envía: prepara y una persona copia. **Recomiendo** mantener eso como flujo principal (paridad) y agregar dos atajos manuales por mensaje: abrir `wa.me` con el texto y «Enviar por correo» 1‑a‑1 vía Resend (transaccional, no se gatea). Nada se envía solo.
9. **D9 — Roles y flag de permisos.** Las capacidades nuevas (§4.2) **recomiendo** resolverlas desde el rol **siempre**, también con `PERMISOS_GRANULARES_ENABLED` apagado (son endpoints nuevos: no hay paridad que romper y la separación aprobar/pagar es el punto del módulo). El flag sigue gobernando lo heredado. Y: ¿EDITOR conserva `cobrar` (recomendado, paridad) o se migran los EDITOR actuales a CONTABILIDAD/EJECUTIVO? También: unificar `umbralCaja` (regla `caja-umbral`, sobre caja contable) con el «mínimo de caja» del Backoffice (sobre saldo bancario proyectado). **Recomiendo** un solo parámetro y que `caja-umbral` use la proyección de 8 semanas cuando exista saldo bancario cargado.
10. **D10 — Proveedores.** **Recomiendo** reutilizar `Colaborador` tipo PROVEEDOR (los costos ya cuelgan de `colaboradorId`) y separar pantallas (Equipo vs Proveedores). Alternativa: modelo `Proveedor` propio (más limpio, pero duplica relaciones con `Costo`).
11. **D11 — Gastos fijos actuales.** Los `Costo` tipo FIJO con periodicidad MENSUAL/ANUAL se prorratean hoy en reportes; si además se generan CxP mensuales desde `GastoFijo`, se contaría doble. **Recomiendo** que `GastoFijo` sea la única fuente de gastos fijos: en la Fase 3, un script revisado convierte cada `Costo` FIJO recurrente en `GastoFijo` (el costo original queda como histórico pagado) y los reportes leen los gastos fijos desde las CxP generadas (real) y `GastoFijo` (proyección). Necesito ver cuántos hay en producción antes de ejecutarlo.
12. **D12 — Inicio y Dashboard.** **Recomiendo** que `/` sea el Inicio «dossier» para todos los roles (contenido según capacidades) y que el Dashboard actual pase a `/tablero` sumando los indicadores del Backoffice.
13. **D13 — Resumen de grupos de WhatsApp.** Viene de un archivo local que escribe una tarea programada en la Mac; Sistema Toro corre en Railway y no lo ve. **Recomiendo** diferirlo: la tarjeta no aparece mientras no haya datos; si se quiere, más adelante un endpoint de escritura con una key dedicada (el MCP es solo lectura y no debe cambiar).
14. **D14 — Histórico de bitácora y eventos.** `LogActividad` se purga a los 6 meses. **Recomiendo**: cobros de `eventos` → `CobroCuota` (permanente, parseando «Cobro Q… · forma · referencia»); recordatorios → ledger + `MensajePreparado`; el resto del historial de cada cuenta → una `Nota` fijada «Historial del Backoffice»; `bitacora` y `autolog` completos → archivo JSON en R2 (respaldo de auditoría), no a `LogActividad`.
15. **D15 — Numeración de cuentas.** El Backoffice usa «cuenta 12», «G-5», «R-3». **Recomiendo** mostrar el `id` propio como Nº y guardar el número original en `MapeoImportacion` (visible en el detalle como «Nº en Backoffice»). Alternativa: folio global nuevo.
16. **D16 — Gastos en USD.** El Backoffice convierte al `tc` al generar el pago y guarda quetzales. **Recomiendo** lo mismo (fidelidad, el monto de ese mes queda fijo) guardando el original en USD y el tipo de cambio aplicado.
17. **D17 — Imagen de cobro sin el código fuente.** Sin `~/torito-codigo` replico estructura y contenido desde la captura, en el lenguaje Toro Glass. Si quieres fidelidad visual exacta, necesito el código o capturas de los 4 estilos.
18. **D18 — Operación en paralelo y corte.** Doble captura = datos divergentes. **Recomiendo**: durante la Fase 7 el Backoffice sigue siendo la fuente; Sistema Toro se re-importa (idempotente) cada día con `FINANZAS_CICLO_ENABLED` apagado (no genera cuentas, ni recordatorios, ni pagos), y se comparan saldos. Día de corte: último import, Backoffice queda solo lectura (se descarga el LaunchAgent) y se enciende el flag.
19. **D19 — Retención ISR en el pago.** El Backoffice la muestra como «estimada»; no está claro si el monto pagado descuenta la retención ni si se genera constancia. **[FIDELIDAD]** Recomiendo mostrarla y descontarla del «a pagar» solo si me lo confirmas.
20. **D20 — Ciclo del Backoffice en Railway.** El Backoffice corre «cada 5 min, desde las 6:00» en una Mac que puede estar apagada. Aquí corre por cron a las 06:00 GT (12:00 UTC) en `scheduler.js`, más el botón manual. Sin cambios de comportamiento esperados; lo marco por si dependían de que corriera al encender la Mac.

---

## 6. Plan por fases

Reglas comunes a todas las fases: migraciones solo aditivas con el patrón manual; lógica fiscal solo en `fiscal.js` (+ espejo en el cliente y tests); timezone con los helpers de `automatizaciones/types.js`; soft delete explícito en código nuevo; capacidades en el server; UI con Toro Glass (`.boton`, `.campo`, `.tarjeta`, `Tabla`, `Modal`, `Badge`, `KpiCard`, capas en `Portal`/`Flotante`), AA en ambos temas; un commit por fase lógica, en español, sin push. Verificación en base desechable, nunca en producción. «Terminado» siempre incluye `npm test` y `npm run build` verdes y `graphify update .`.

### Fase 1 — Lógica fiscal y datos maestros

**Alcance**
- `fiscal.js` (+ `client/src/utils/fiscal.js` + tests): `agregarIva(base)`, `quitarIva(cuenta)` (con validación cobrado ≤ base), `ivaContenido(monto, conFactura)`, `retencionIsr(total)`, `vencimiento(emision, diasCredito, diasDefault)`, `saldo(total, cobrado)`, conversión USD con `aGTQ`. Régimen parametrizable (D4).
- Migración: Cliente (§3.1), Colaborador proveedor (§3.4), Proyecto (§3.3), enum `Rol` + `PreferenciaFactura` + `EstiloCobro`, claves de `Configuracion`.
- Permisos: roles CONTABILIDAD/EJECUTIVO, capacidades y `requiereCapacidad`, objetos nuevos, campos financieros nuevos; tests.
- UI: ficha de cliente con los campos nuevos (logo a R2, colores, estilo, contenido por mes, nota pendiente, crédito, factura), pantalla Proveedores, sección «Finanzas» en Configuración, selector de rol nuevo en usuarios, reordenamiento del sidebar (§2.1).

**Archivos principales:** `server/prisma/schema.prisma`, `server/prisma/migrations/<ts>_backoffice_maestros/`, `server/src/services/fiscal.js`, `server/src/tests/fiscal.test.js`, `client/src/utils/fiscal.js`, `server/src/permisos/{matriz,campos,resolver,middleware}.js` (+ `__tests__`), `server/src/routes/{clientes,colaboradores,config}.js`, `client/src/pages/{ClienteFicha,Clientes,Configuracion}.jsx`, `client/src/pages/Proveedores.jsx` (nuevo), `client/src/components/layout/Layout.jsx`, `client/src/theme/modulos.js`.

**Terminado cuando:** las fórmulas de §1.4 tienen tests con casos borde (crédito 0, quitar IVA con cobros > base, redondeos a 2 decimales, USD); un usuario de cada rol recibe 403 por curl en lo que no le toca; ADMIN sigue entrando con el flag roto; el cliente se edita completo desde la UI; ninguna pantalla existente cambia su comportamiento.

### Fase 2 — Cobranza

**Alcance**
- Migración: CuotaPago (§3.2) + backfill (`clienteId`, `fechaEmision`, un `CobroCuota` por cuota PAGADA), `CobroCuota`, `MensajePreparado`.
- Servicio de cuentas por cobrar: registrar cobro (≤ saldo), anular cobro, +IVA / quitar IVA, factura emitida, saldo/estado derivados; `/pagar` existente reimplementado como «cobrar el saldo» (compatibilidad).
- Reglas: `fee-recurrente` (a3, gated por `FINANZAS_CICLO_ENABLED`; reemplaza la semántica de `cuotas-recurrentes` según D1), `recordatorio-cobro` (a4, ledger `etapa:n`), `cliente-moroso` (a5, campana), `proyecto-terminado-cxc` (a1, evento nuevo `proyecto.terminado` + barrido); orquestador `ciclo-financiero` (cron 06:00 GT, orden a1 → a3 → a4 → a5 → a10 → a9 → a7 → a8, cada una con su on/off) y `POST /api/automatizaciones/ciclo`.
- Pantallas: Cuentas por cobrar rediseñada (filtros, cifras, gráfica, panel lateral con historial, «Nueva CxC» según D2), Fees recurrentes, Cobranza (secuencia, recordar ahora, estados de cuenta, mensajes), Imágenes de cobro, vista «Pagos» de Clientes, Bandeja v1 (mensajes + notas), pantalla Automatizaciones.

**Archivos principales:** `schema.prisma` + migración `<ts>_backoffice_cobranza`, `server/src/services/cuentasCobrar.js` (nuevo), `server/src/services/recurrentes.js`, `server/src/routes/{cuotas,facturas,cobranza,mensajes,fees}.js`, `server/src/automatizaciones/reglas/{fee-recurrente,recordatorio-cobro,cliente-moroso,proyecto-terminado-cxc,ciclo-financiero}.js` + `reglas/index.js` + `acciones/` (preparar-mensaje), `server/src/automatizaciones/flags.js`, `server/src/routes/proyectos.js` (evento), `client/src/pages/{Facturas,Fees,Cobranza,ImagenesCobro,Bandeja,Automatizaciones,Clientes}.jsx`, `client/src/components/cobro/` (canvas de la imagen).

**Terminado cuando:** con datos de prueba, el ciclo genera la cuenta del fee en su fecha con el vencimiento correcto por crédito (incluido 0), prepara solo la etapa más reciente no hecha y no repite al re-ejecutarse, el cliente con > 30 días vencido aparece «Pausar» y deja de aparecer al saldar; los cobros parciales cuadran saldo; +IVA y quitar IVA siguen la fórmula exacta; reportes existentes dan los mismos números que antes para las cuotas ya pagadas; la imagen de cobro se copia al portapapeles en Chrome y Safari.

### Fase 3 — Pagos

**Alcance**
- Migración: Costo (§3.5), `GastoFijo`, `@@unique([gastoFijoId, mes])`; backfill de costos existentes a `PAGADA`; script revisado de conversión de `Costo` FIJO recurrentes a `GastoFijo` (D11).
- Servicio de cuentas por pagar: registrar gasto, anotar factura, aprobar / rechazar, pagar (exige factura y estado APROBADA), retención ISR estimada.
- Reglas: `auto-aprobar-gasto` (a6, al registrar o anotar factura, respetando su on/off), `gastos-fijos-mes` (a10, día 1 06:00 GT), `pedir-factura` (a9, diario).
- Pantallas: Cuentas por pagar extendida, Aprobaciones (con bitácora), Gastos fijos; Bandeja suma gastos por aprobar.

**Archivos principales:** migración `<ts>_backoffice_pagos`, `server/src/services/cuentasPagar.js` (nuevo), `server/src/routes/{costos,aprobaciones,gastos-fijos}.js`, `server/src/automatizaciones/reglas/{auto-aprobar-gasto,gastos-fijos-mes,pedir-factura}.js`, `server/src/services/reportes.js` (gastos fijos sin doble conteo), `client/src/pages/{Costos,Aprobaciones,GastosFijos,Bandeja}.jsx`, `server/scripts/convertir-fijos.js`.

**Terminado cuando:** un gasto con factura bajo el umbral queda aprobado solo y uno sin factura no se puede pagar; el día 1 se generan las CxP de los fijos con monto > 0 una sola vez (re-ejecutar no duplica), USD convertido al tc y original guardado; a los 3 días sin factura aparece el mensaje al proveedor; CONTABILIDAD no puede aprobar y EJECUTIVO no puede pagar (403); los reportes no cuentan doble los gastos fijos.

### Fase 4 — Tesorería

**Alcance**
- Migración: `CuentaBancaria`, `MovimientoBancario`, `EstadoCuentaTarjeta`, extensión de `Alerta`.
- Servicios: movimiento ajusta saldo; conciliación (a7) con la corrección de D6(b); confirmar / clasificar; resolver alerta (aprueba y concilia); proyección de flujo de 8 semanas con la fórmula exacta (servicio puro, testeado).
- Reglas: `conciliacion-bancaria` (a7), `flujo-caja-8-semanas` (a8); `caja-umbral` según D9.
- Pantallas: Bancos y conciliación, Tarjeta empresarial (subida a R2 validando extensión, tamaño y firma), Bandeja suma alertas y saldo bancario faltante.

**Archivos principales:** migración `<ts>_backoffice_tesoreria`, `server/src/services/{tesoreria,flujoSemanal}.js` (nuevos), `server/src/routes/{bancos,tarjeta,alertas}.js`, `server/src/automatizaciones/reglas/{conciliacion-bancaria,flujo-caja-8-semanas,caja-umbral}.js`, `client/src/pages/{Bancos,Tarjeta,Bandeja}.jsx`.

**Terminado cuando:** un ingreso con monto y nombre únicos se concilia y cobra solo; dos candidatos con el mismo monto quedan «Sugerido»; un egreso que solo coincide con un gasto «Por aprobar» genera alerta y resolverla aprueba y concilia; la proyección de 8 semanas cuadra contra un caso calculado a mano en el test; el número de cuenta no sale en respuestas de EJECUTIVO ni en el MCP.

### Fase 5 — Inicio, Tablero, Presupuesto, Calendario fiscal e Ingresos por cliente

**Alcance**
- Servicios: `dossier` (frase de situación, cifras, pendientes priorizados Urgente / Esta semana / Cuando puedas, próximos 7 días), `presupuesto3Meses`, `calendarioFiscal`, `ingresosPorCliente`, `ingresoMensual`, `diasParaCobrar`, antigüedad de cartera. Todos usan `fiscal.js`.
- Pantallas: Inicio (`/`), Tablero (`/tablero`, Dashboard extendido), Presupuesto, Calendario fiscal, Ingresos por cliente; Bandeja completa.
- MCP: tools nuevas de solo lectura (cartera, por pagar, flujo 8 semanas, presupuesto) bajo el objeto `bi`, sin datos bancarios.

**Archivos principales:** `server/src/services/{dossier,presupuesto,calendarioFiscal,ingresosCliente}.js` (nuevos), `server/src/routes/{inicio,presupuesto,calendario-fiscal,ingresos}.js`, `server/src/mcp/tools/` + `tools/index.js`, `client/src/pages/{Inicio,Tablero,Presupuesto,CalendarioFiscal,IngresosCliente}.jsx`, `client/src/App.jsx`.

**Terminado cuando:** cada cifra del Inicio y del Tablero coincide con su fórmula de §1.4 en tests con datos sembrados; el contenido del Inicio cambia por rol; ingreso mensual excluye reembolsos de pauta; presupuesto descuenta IVA solo a con factura / por confirmar; el Dashboard actual sigue disponible en el Tablero sin pérdida.

### Fase 6 — Importación de datos

**Alcance**
- Script `server/scripts/importar-backoffice.js`: lee `toro.db` en solo lectura (o los JSON), ruta por argumento (nunca dentro del repo), modo `--simulacro` (no escribe, reporta) y modo real, idempotente vía `MapeoImportacion` (upsert por `origenTabla+origenId` con huella; re-ejecutar no duplica ni pisa ediciones posteriores sin avisar).
- Mapeo: clientes → Cliente (+ ContactoCliente, logos a R2); proveedores/fijos → Colaborador PROVEEDOR + GastoFijo; recurrentes → Proyecto RECURRENTE (`proximoCobro`, `esReembolso`); cxc → CuotaPago (+ Proyecto PROYECTO para cuotas únicas, D2) con `cobrado` reconstruido como `CobroCuota` desde `eventos` (y una línea de ajuste si la suma del texto no coincide con `cxc.cobrado`, reportada); etapas `rem` → ledger; cxp → Costo con estado; mensajes → MensajePreparado; cuentas/movs/alertas/tarjeta (vacías salvo la cuenta) → tesorería; cfg → Configuracion/CuentaBancaria (número de cuenta solo desde el respaldo nativo, nunca impreso en logs); reglas on/off → `Automatizacion`; bitácora/autolog/eventos → D14; usuarios → invitaciones, sin contraseñas.
- Verificación automática: conteos por tabla contra `MANIFIESTO.txt`, saldo por cliente (Backoffice vs Sistema Toro, al centavo), total por cobrar, vencido, cobrado del mes, CxP por estado, ingreso mensual.
- Orden: (1) base desechable local, (2) staging, (3) producción **con backup previo verificado** y limpieza de registros de prueba que hayan quedado.

**Terminado cuando:** dos corridas seguidas en base desechable dan cero cambios en la segunda; todos los conteos y el saldo de cada cliente cuadran; en producción hay respaldo previo descargado y verificado, y el reporte de verificación queda guardado fuera del repo.

### Fase 7 — Operación en paralelo y retiro

**Alcance:** 2–4 semanas con el Backoffice como fuente (D18): re-import diario idempotente, `FINANZAS_CICLO_ENABLED` apagado, comparación diaria automática de saldos y de lo que el ciclo **habría** hecho (modo simulacro de las reglas). Capacitación por rol. Corte: import final, Backoffice en solo lectura (LaunchAgent descargado, respaldo final archivado en R2), flag encendido, `PERMISOS_GRANULARES_ENABLED` según D9. Documentación: CLAUDE.md, DESIGN.md (pantallas nuevas), README.

**Terminado cuando:** 10 días hábiles seguidos sin diferencias en la comparación; Gerencia, Contabilidad y Ejecutivo operaron su día completo en Sistema Toro; el primer ciclo real generó fees, recordatorios y gastos fijos correctos; el Backoffice queda apagado con su respaldo final guardado.

---

## 7. Datos y seguridad durante el trabajo

- Las fuentes del Backoffice viven fuera del repo (`~/toro-backoffice-export/`) y se leen en solo lectura (`sqlite3 -readonly`). `.gitignore` excluye `toro-backoffice-export/`, `torito-codigo/` y archivos de datos (`*.db`, `*.sqlite*`, `dump.sql`, `importacion-*`), por si alguna copia cae dentro del repo.
- Ningún dato real (clientes, montos, números de cuenta) entra a código, tests, fixtures, commits ni a este documento: los tests usan datos inventados.
- El respaldo nativo contiene hashes, token y número de cuenta: no se copia, no se imprime en logs y no se sube a servicios externos.
