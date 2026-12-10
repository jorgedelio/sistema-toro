// Acción del orquestador ciclo-financiero: corre las reglas de ORDEN_CICLO,
// una tras otra, por el motor (cada una con su interruptor e idempotencia).
// Una regla que falla no frena a las siguientes (paridad con el motor).
import { obtenerRegla } from '../registry.js';
import { ejecutarRegla } from '../motor.js';
import { ORDEN_CICLO } from '../reglas/ciclo-financiero.js';

export default async function ejecutarCiclo({ db, ahora, deps }) {
  let acciones = 0;
  let fallidas = 0;
  const detalle = [];
  for (const key of ORDEN_CICLO) {
    const regla = obtenerRegla(key);
    if (!regla) continue;
    const r = await ejecutarRegla(regla, { ahora }, { db, deps, log: deps?.log });
    acciones += r.disparadas;
    fallidas += r.fallidas;
    detalle.push({ key, disparadas: r.disparadas, fallidas: r.fallidas, apagada: r.saltadasGate > 0 });
  }
  // El ciclo cuenta como hecho aunque una regla falle: sus fallas quedan FAILED
  // en el ledger de esa regla y se reintentan en el próximo ciclo.
  return { ok: true, acciones, fallidas, detalle };
}
