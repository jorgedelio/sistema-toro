// Ciclo financiero diario (ciclo() del TORO Backoffice): corre las reglas
// financieras en el orden real del Backoffice (F1: a3 → a1 → a10 → a4 → a5 →
// a6 → a9 → a7 → a8), cada una con su interruptor y su idempotencia.
//
// Se revisa cada 10 minutos y corre una vez al día desde las 6:00 GT (el
// ledger, con periodo = día GT, evita repetirlo): si el server reinicia a las
// 6:00, el ciclo se pone al día en la siguiente revisión, como el hilo del
// Backoffice. El automático va detrás de FINANZAS_CICLO_ENABLED (apagado por
// defecto: durante el paralelo el Backoffice sigue siendo el que prepara).
// «Ejecutar ciclo ahora» (manual) corre siempre.
import { TRIGGER, ACCION, claveDiaGT } from '../types.js';
import { cicloFinancieroHabilitado } from '../flags.js';

export const CLAVE_CICLO = 'ciclo-financiero';

// Claves de las reglas en orden F1. Las que aún no existen se saltan; llegan
// en 2D (fees, proyecto terminado, moroso), 3 (fijos, aprobar, pedir factura)
// y 4 (conciliación, flujo de caja).
export const ORDEN_CICLO = [
  'fee-recurrente',          // a3 · 2D
  'proyecto-terminado-cxc',  // a1 · 2D
  'gastos-fijos',            // a10 · 3B
  'recordatorio-cobro',      // a4
  'cliente-moroso',          // a5 · 2D
  'auto-aprobar',            // a6 · 3A
  'pedir-factura',           // a9 · 3A
  'conciliacion',            // a7 · 4
  'flujo-caja',              // a8 · 4
];

const HORA_CICLO_GT = 6;

export default {
  key: CLAVE_CICLO,
  nombre: 'Ciclo financiero diario',
  descripcion: 'Corre las reglas financieras cada día desde las 6:00, en el orden del Backoffice.',
  grupo: 'finanzas',
  orquestador: true,
  trigger: TRIGGER.CRON,
  cron: '*/10 * * * *',
  accion: ACCION.EJECUTAR_CICLO,
  entidadTipo: 'SISTEMA',

  async evaluar({ ahora, manual }) {
    // Cada corrida a mano es única en el ledger (no la frena la del día);
    // las reglas que corre siguen deduplicando con su propio ledger.
    if (manual) {
      const clave = `manual:${new Date().toISOString()}:${Math.random().toString(36).slice(2, 8)}`;
      return [{ entidadId: 'ciclo', periodo: clave, entidadNombre: 'Ciclo ejecutado a mano' }];
    }
    if (!cicloFinancieroHabilitado() || ahora.getUTCHours() < HORA_CICLO_GT) return [];
    return [{ entidadId: 'ciclo', periodo: claveDiaGT(ahora), entidadNombre: 'Ciclo diario' }];
  },
};
