// Acción: sincronizar la campana (bell) por RECONCILIACIÓN — semántica original de
// services/alertas.js conservada tal cual:
//   - upsert por `clave` (no duplica y PRESERVA el estado `leida`),
//   - borra las alertas cuya condición ya no se cumple (self-resolve).
// La campana NO usa el ledger de idempotencia (guardrail F): las candidatas se
// recalculan completas en cada sincronización, aportadas por las reglas activas
// que definen bell().
import { prisma } from '../../db.js';
import { listarReglas } from '../registry.js';
import { ahoraGT } from '../types.js';

/** Reconcilia las alertas calculadas con la tabla Alerta. */
export default async function sincronizarBellAccion({ db, ahora, deps }) {
  const candidatas = await calcularCandidatas({ db, ahora, deps });
  const claves = candidatas.map((a) => a.clave);

  for (const a of candidatas) {
    const datos = {
      tipo: a.tipo,
      nivel: a.nivel,
      mensaje: a.mensaje,
      proyectoId: a.proyectoId ?? null,
      clienteId: a.clienteId ?? null,
      oportunidadId: a.oportunidadId ?? null,
      empresaId: a.empresaId ?? null,
    };
    await db.alerta.upsert({
      where: { clave: a.clave },
      update: datos, // no toca `leida`: si el usuario ya la leyó, sigue leída
      create: { clave: a.clave, ...datos },
    });
  }

  // Borra las alertas cuya condición ya no se cumple (p. ej. el proyecto terminó a tiempo).
  // Las persistentes (tesorería, Fase 4) no son de la campana: se quedan hasta resolverse.
  await db.alerta.deleteMany({ where: { persistente: false, clave: { notIn: claves.length ? claves : ['__ninguna__'] } } });
  return { ok: true };
}

// Junta las candidatas de todas las reglas activas que aportan a la campana.
// Gate default-active: sin fila en Automatizacion la regla aporta normalmente.
async function calcularCandidatas({ db, ahora, deps }) {
  const conBell = listarReglas().filter((r) => typeof r.bell === 'function');
  if (conBell.length === 0) return [];
  const filas = await db.automatizacion.findMany({
    where: { reglaKey: { in: conBell.map((r) => r.key) }, empresaId: null },
  });
  const inactivas = new Set(filas.filter((f) => !f.activa).map((f) => f.reglaKey));

  const candidatas = [];
  for (const regla of conBell) {
    if (inactivas.has(regla.key)) continue;
    try {
      const configBase = regla.configBase ? await regla.configBase({ db }) : {};
      const config = { ...configBase, ...(filas.find((f) => f.reglaKey === regla.key)?.config || {}) };
      candidatas.push(...await regla.bell({ db, ahora, config, deps }));
    } catch (e) {
      // Una regla que falla no rompe la campana de las demás
      console.error(`[automatizaciones] bell() de "${regla.key}" falló:`, e.message);
    }
  }
  return candidatas;
}

/**
 * Punto de entrada on-read (lo llama GET /api/alertas, igual que la vieja
 * sincronizarAlertas). Inyectables solo para tests.
 */
export async function sincronizarBell(inyectados = {}) {
  return sincronizarBellAccion({
    db: inyectados.db || prisma,
    ahora: inyectados.ahora || ahoraGT(),
    deps: inyectados.deps || {},
  });
}
