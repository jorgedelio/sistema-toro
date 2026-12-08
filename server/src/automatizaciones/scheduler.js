// Scheduler central del módulo: registra UN cron por cada regla CRON activa.
// node-cron in-process (sin pg-boss: no hay Redis ni dependencia nueva; la
// precisión sub-día no es necesaria — los "jobs diferidos" son fechas objetivo
// persistidas que el barrido idempotente compara, y sobreviven reinicios igual).
// La idempotencia del ledger garantiza que correr un barrido dos veces no duplica.
import cron from 'node-cron';
import { listarReglas } from './registry.js';
import { ejecutarRegla } from './motor.js';
import { TRIGGER } from './types.js';

export function iniciarScheduler() {
  const programadas = [];
  for (const regla of listarReglas()) {
    if (regla.trigger !== TRIGGER.CRON || !regla.cron) continue;
    cron.schedule(regla.cron, async () => {
      try {
        const resumen = await ejecutarRegla(regla);
        if (resumen.disparadas || resumen.fallidas) {
          console.log(`[automatizaciones] ${regla.key}: ${resumen.disparadas} disparadas, ${resumen.saltadasIdempotencia} saltadas, ${resumen.fallidas} fallidas`);
        }
      } catch (e) {
        // Una regla que falla no tumba el proceso ni las demás
        console.error(`[automatizaciones cron] ${regla.key}:`, e.message);
      }
    }, { timezone: 'UTC' }); // expresiones en UTC (14:00 UTC = 08:00 GT), como antes
    programadas.push(`${regla.key} (${regla.cron})`);
  }
  console.log(`[automatizaciones] scheduler: ${programadas.length} reglas CRON registradas — ${programadas.join(', ')}`);
}
