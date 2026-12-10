// Contratos del módulo de automatizaciones (JSDoc: el server es JS puro ESM).
// Las reglas se DEFINEN en código (reglas/); la DB solo guarda estado runtime
// (activa/inactiva + config tuneable) y el ledger de idempotencia.

/** @typedef {'CRON'|'DB_EVENT'|'MANUAL'} TriggerTipo */
export const TRIGGER = Object.freeze({ CRON: 'CRON', DB_EVENT: 'DB_EVENT', MANUAL: 'MANUAL' });

/**
 * Tipos de acción disponibles en el registry. Una acción = un handler puro.
 * @typedef {'enviar-email'|'sincronizar-bell'|'registrar-log'|'generar-backup'|
 *           'generar-cuotas'|'limpiar-logs'|'programar-recordatorio'|'listar-dormidos'|
 *           'preparar-mensaje'|'ejecutar-ciclo'} AccionTipo
 */
export const ACCION = Object.freeze({
  ENVIAR_EMAIL: 'enviar-email',
  SINCRONIZAR_BELL: 'sincronizar-bell',
  REGISTRAR_LOG: 'registrar-log',
  GENERAR_BACKUP: 'generar-backup',
  GENERAR_CUOTAS: 'generar-cuotas',
  LIMPIAR_LOGS: 'limpiar-logs',
  PROGRAMAR_RECORDATORIO: 'programar-recordatorio',
  LISTAR_DORMIDOS: 'listar-dormidos',
  PREPARAR_MENSAJE: 'preparar-mensaje',
  EJECUTAR_CICLO: 'ejecutar-ciclo',
  GENERAR_FEE: 'generar-fee',
  CREAR_CUENTA: 'crear-cuenta',
  APROBAR_GASTO: 'aprobar-gasto',
  PEDIR_FACTURA: 'pedir-factura',
  GENERAR_FIJO: 'generar-fijo',
  CONCILIAR_MOVIMIENTO: 'conciliar-movimiento',
  CREAR_ALERTA: 'crear-alerta',
});

/**
 * @typedef {Object} Target Entidad a procesar, la produce Regla.evaluar()
 * @property {string} entidadId  id de la entidad afectada (String; los PK Int se serializan)
 * @property {string} periodo    clave semántica de dedupe (la define la regla)
 * @property {number} [empresaId] empresa del registro (se guarda en la Alerta; con la empresa única ya no hay gate por empresa)
 * @property {Object} [payload]  datos que la acción necesita (subject/items del email, etc.)
 * @property {string} [entidadNombre] para LogActividad
 */

/**
 * @typedef {Object} AccionContext
 * @property {import('@prisma/client').PrismaClient} db
 * @property {Date} ahora        fecha ya normalizada a UTC-6 (ver ahoraGT)
 * @property {Object} config     Configuracion + overrides de Automatizacion.config
 * @property {Target} entidad
 * @property {Object} [payload]
 * @property {Object} [deps]     efectos externos inyectables (email, bell) para tests
 */

/**
 * @typedef {Object} AccionResultado
 * @property {boolean} ok
 * @property {string} [error]
 * @property {{nombre: string, payload: Object}[]} [eventosAEmitir]
 */

/**
 * @typedef {Object} Regla
 * @property {string} key                clave estable (matchea Automatizacion.reglaKey)
 * @property {TriggerTipo} trigger       1 trigger → 1 acción (sin grafo de pasos)
 * @property {AccionTipo} accion
 * @property {string} [evento]           nombre del evento (solo trigger DB_EVENT)
 * @property {string} [cron]             expresión node-cron en UTC (solo trigger CRON)
 * @property {boolean} [idempotente]     default true; false = sin ledger (bell/listados/inmediatos)
 * @property {boolean} [gateBarrido]     true = sus emails van detrás de AUTOMATIZACIONES_BARRIDO_EMAIL_ENABLED
 *   (solo reglas que pueden disparar en masa contra histórico; los transaccionales 1-a-1 NO lo declaran)
 * @property {string} [entidadTipo]      para LogActividad
 * @property {string} [nombre]           nombre visible en la pantalla Automatizaciones
 * @property {string} [descripcion]      qué hace, en una o dos frases
 * @property {'finanzas'|'ventas'|'sistema'} [grupo]
 * @property {boolean} [orquestador]     corre otras reglas (ciclo-financiero): sin interruptor
 * @property {(ctx: Object) => Promise<number>} [contar]  contador propio (default: SUCCESS del ledger)
 * @property {(ctx: Object) => Promise<Target[]>} evaluar   condición: qué entidades procesar
 * @property {(ctx: Object) => Promise<Object[]>} [bell]    candidatas de alerta para la campana
 *   (reconciliación on-read: la campana se auto-resuelve y preserva `leida`; NO usa el ledger)
 */

// ── Fechas en zona Guatemala (UTC-6, sin DST) ──
// Convención (la misma de services/backup.js): una "fecha GT" es un Date cuyos
// campos UTC representan la hora de pared de Guatemala. Evita el off-by-one al
// derivar día/mes/semana cerca de medianoche GT (18:00 UTC).

export const DIA_MS = 24 * 60 * 60 * 1000;
const OFFSET_GT_MS = 6 * 60 * 60 * 1000;

/** Ahora, normalizado a hora de pared de Guatemala. @returns {Date} */
export const ahoraGT = () => new Date(Date.now() - OFFSET_GT_MS);

/** Normaliza cualquier Date real a hora de pared GT. */
export const aGT = (fecha) => new Date(new Date(fecha).getTime() - OFFSET_GT_MS);

/** Inversa de aGT: recupera el instante real desde una fecha GT-normalizada.
 *  Para comparar contra timestamps reales guardados en la DB (p. ej. fechaRecordatorio). */
export const aReal = (fechaGT) => new Date(fechaGT.getTime() + OFFSET_GT_MS);

/** Clave YYYY-MM-DD del día GT. */
export const claveDiaGT = (fechaGT) => fechaGT.toISOString().slice(0, 10);

/** Clave YYYY-MM del mes GT. */
export const claveMesGT = (fechaGT) => fechaGT.toISOString().slice(0, 7);

/** Clave YYYY-Wnn de la semana ISO del año GT (para dedupe semanal). */
export function claveSemanaGT(fechaGT) {
  const d = new Date(Date.UTC(fechaGT.getUTCFullYear(), fechaGT.getUTCMonth(), fechaGT.getUTCDate()));
  const dia = d.getUTCDay() || 7; // lunes=1 … domingo=7
  d.setUTCDate(d.getUTCDate() + 4 - dia); // jueves de la semana ISO
  const inicioAnio = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const semana = Math.ceil(((d - inicioAnio) / DIA_MS + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(semana).padStart(2, '0')}`;
}

/**
 * Último día REAL del mes (no día 30 fijo), como medianoche GT.
 * @param {number} anio @param {number} mesIdx 0-based
 * @returns {Date} instante real (UTC) que corresponde a las 00:00 GT del último día
 */
export const ultimoDiaMesGT = (anio, mesIdx) => new Date(Date.UTC(anio, mesIdx + 1, 0, 6, 0, 0));

/**
 * Días (enteros, ceil) entre `fecha` y `ahora`. Misma fórmula que el código
 * previo (paridad): positivo = futuro, negativo = pasado.
 */
export const diasHasta = (fecha, ahora) => Math.ceil((new Date(fecha) - ahora) / DIA_MS);

/** Días completos (floor) transcurridos desde `fecha` hasta `ahora`. */
export const diasDesde = (fecha, ahora) => Math.floor((ahora - new Date(fecha)) / DIA_MS);
