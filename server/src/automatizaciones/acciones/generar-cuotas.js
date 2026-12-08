// Acción: auto-generación de cuotas de proyectos RECURRENTES.
// Delegada a services/recurrentes.js, que ya es idempotente por su propio
// @@unique(proyectoId, periodo) — por eso la regla corre con idempotente:false.
import { generarCuotasRecurrentes } from '../../services/recurrentes.js';

export default async function generarCuotas({ deps }) {
  const generar = deps?.generarCuotasRecurrentes || generarCuotasRecurrentes;
  await generar();
  return { ok: true };
}
