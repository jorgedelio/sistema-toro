// Acción: purga de LogActividad de más de 6 meses (paridad con services/log.js).
import { limpiarLogsAntiguos } from '../../services/log.js';

export default async function limpiarLogs({ deps }) {
  const limpiar = deps?.limpiarLogsAntiguos || limpiarLogsAntiguos;
  await limpiar();
  return { ok: true };
}
