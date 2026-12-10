// Flags de despliegue del módulo de automatizaciones.
//
// AUTOMATIZACIONES_BARRIDO_EMAIL_ENABLED (default: false — apagado)
//   Gatea SOLO los emails de barrido que podrían dispararse EN MASA contra el
//   histórico en la primera corrida: las reglas que declaran `gateBarrido: true`
//   (recordatorio-cotizacion, factura-vencida, resumen-semanal) y el
//   comportamiento nuevo de programar recordatorio desde rutas (forzar=false).
//
//   Con el gate apagado, esos barridos evalúan, dejan rastro en LogActividad y
//   escriben el ledger (SUCCESS) pero NO envían — encenderlo después no produce
//   ráfaga retroactiva porque el ledger ya tiene las filas.
//
//   Los emails transaccionales event-driven 1-a-1 (factura-pagada,
//   proyecto-creado, alerta de backup) NO pasan por este gate: siempre activos.
//   No tienen histórico que barrer y el ledger + backfill ya los protege.
//
//   El punto de decisión es POR REGLA (propiedad `gateBarrido`), no global en
//   la acción enviar-email, para no gatear los transaccionales por error.
export const barridoEmailsHabilitados = () =>
  ['1', 'true'].includes(String(process.env.AUTOMATIZACIONES_BARRIDO_EMAIL_ENABLED || '').toLowerCase());

// FINANZAS_CICLO_ENABLED (default: false — apagado)
//   Gatea el ciclo financiero AUTOMÁTICO (06:00 GT): recordatorios de cobro y,
//   en fases siguientes, fees, gastos fijos, aprobaciones y conciliación.
//   Apagado mientras el TORO Backoffice siga operando (paralelo, Fase 7): si
//   ambos corrieran, cada cuenta tendría dos recordatorios. «Ejecutar ciclo
//   ahora» (manual, capacidad `ciclo`) funciona con el flag apagado.
//   Excepción (Fase 2D, D1): las reglas que CREAN cuentas —fee-recurrente y
//   proyecto-terminado-cxc— solo actúan con el flag, también a mano: apagado,
//   los recurrentes siguen con las cuotas pregeneradas del año
//   (services/recurrentes.js) y generar ambos duplicaría el mes.
export const cicloFinancieroHabilitado = () =>
  ['1', 'true'].includes(String(process.env.FINANZAS_CICLO_ENABLED || '').toLowerCase());
