// Motor de ejecución: gate (activa/inactiva) + idempotencia + acción + logging.
// Una regla que falla no frena a las demás; un target que falla no frena al resto.
import { prisma } from '../db.js';
import { registrarAccion as logActividad } from '../services/log.js';
import { obtenerAccion } from './registry.js';
import { ahoraGT } from './types.js';

const MAX_PROFUNDIDAD_EVENTOS = 3; // corta cadenas de eventos que se retroalimentan

/**
 * Ejecuta una regla contra sus targets.
 *
 * Gate default-active: si NO existe fila en Automatizacion para la reglaKey, la
 * regla se considera ACTIVA (paridad: hoy todo dispara incondicionalmente).
 * Config: Configuracion sigue siendo la fuente de los tunables; Automatizacion.config
 * es un override opcional ADITIVO por regla/empresa, nunca un reemplazo.
 *
 * Idempotencia (solo reglas con idempotente !== false): un SUCCESS previo en
 * AutomatizacionEjecucion para [reglaKey, entidadId, periodo] hace skip. Un FAILED
 * previo permite reintentar (se sobreescribe la fila del ledger).
 *
 * @param {import('./types.js').Regla} regla
 * @param {{ payload?: Object, ahora?: Date, profundidad?: number, manual?: boolean }} [ctxBase]
 * @param {{ db?: Object, log?: Function, deps?: Object }} [inyectados] para tests
 * @returns {Promise<{ok: boolean, disparadas: number, saltadasIdempotencia: number,
 *                    saltadasGate: number, fallidas: number, resultados: Array}>}
 */
export async function ejecutarRegla(regla, ctxBase = {}, inyectados = {}) {
  const db = inyectados.db || prisma;
  const log = inyectados.log || logActividad;
  const deps = inyectados.deps || {};
  const ahora = ctxBase.ahora || ahoraGT();
  const profundidad = ctxBase.profundidad || 0;

  const resumen = { ok: true, disparadas: 0, saltadasIdempotencia: 0, saltadasGate: 0, fallidas: 0, resultados: [] };

  // ── Gate global de la regla ──
  const filas = await db.automatizacion.findMany({ where: { reglaKey: regla.key } });
  const filaGlobal = filas.find((f) => f.empresaId == null);
  if (filaGlobal && !filaGlobal.activa) {
    resumen.saltadasGate = 1;
    return resumen;
  }

  // Config: base de la regla (leída de Configuracion) + override global aditivo
  const configBase = regla.configBase ? await regla.configBase({ db }) : {};
  const config = { ...configBase, ...(filaGlobal?.config || {}) };

  // ── Evaluar condición → targets ──
  let targets;
  try {
    targets = await regla.evaluar({ db, ahora, config, payload: ctxBase.payload, deps, manual: ctxBase.manual });
  } catch (e) {
    console.error(`[automatizaciones] evaluar() de "${regla.key}" falló:`, e.message);
    return { ...resumen, ok: false, fallidas: 1, resultados: [{ error: e.message }] };
  }

  const idempotente = regla.idempotente !== false;
  const handler = obtenerAccion(regla.accion);

  for (const target of targets || []) {
    const claveLedger = { reglaKey: regla.key, entidadId: String(target.entidadId), periodo: target.periodo };
    try {
      // Gate por empresa: fila específica de esa empresa con activa=false
      if (target.empresaId != null) {
        const filaEmpresa = filas.find((f) => f.empresaId === target.empresaId);
        if (filaEmpresa && !filaEmpresa.activa) { resumen.saltadasGate++; continue; }
      }
      const configTarget = target.empresaId != null
        ? { ...config, ...(filas.find((f) => f.empresaId === target.empresaId)?.config || {}) }
        : config;

      // Idempotencia contra el ledger
      if (idempotente) {
        const previa = await db.automatizacionEjecucion.findUnique({
          where: { reglaKey_entidadId_periodo: claveLedger },
        });
        if (previa?.status === 'SUCCESS') { resumen.saltadasIdempotencia++; continue; }
      }

      // Ejecutar la acción (recibe la regla: ahí viven propiedades como gateBarrido)
      const resultado = await handler({ db, ahora, config: configTarget, entidad: target, payload: target.payload, deps, regla });

      // El ledger se escribe DESPUÉS de que el efecto resolvió — nunca antes:
      // un SUCCESS anticipado registraría como enviado un email que falló.
      if (idempotente) {
        try {
          await db.automatizacionEjecucion.upsert({
            where: { reglaKey_entidadId_periodo: claveLedger },
            update: { status: resultado.ok ? 'SUCCESS' : 'FAILED', error: resultado.error || null },
            create: { ...claveLedger, status: resultado.ok ? 'SUCCESS' : 'FAILED', error: resultado.error || null },
          });
        } catch (e) {
          // Carrera con otro proceso (violación del @@unique): el efecto ya corrió
          // y otro escritor dejó su fila. No relanzar ni marcar FAILED.
          console.warn(`[automatizaciones] ledger de "${regla.key}" ${claveLedger.entidadId}/${claveLedger.periodo} no se pudo escribir:`, e.message);
        }
      }

      if (resultado.ok) {
        resumen.disparadas++;
        // Rastro en LogActividad (usuario "Sistema")
        const entidadIdNum = Number(target.entidadId);
        log({
          usuarioNombre: 'Sistema',
          accion: 'AUTOMATIZACION',
          entidadTipo: regla.entidadTipo || 'SISTEMA',
          entidadId: Number.isFinite(entidadIdNum) ? entidadIdNum : null,
          entidadNombre: target.entidadNombre || regla.key,
          valorDespues: { regla: regla.key, periodo: target.periodo },
        });
      } else {
        resumen.fallidas++;
        resumen.ok = false;
      }
      resumen.resultados.push({ entidadId: target.entidadId, periodo: target.periodo, ...resultado });

      // Encadenamiento por eventos (sin grafo de pasos): profundidad acotada
      for (const ev of resultado.eventosAEmitir || []) {
        if (profundidad + 1 >= MAX_PROFUNDIDAD_EVENTOS) {
          console.warn(`[automatizaciones] evento "${ev.nombre}" descartado: profundidad máxima alcanzada`);
          continue;
        }
        const { emitirEvento } = await import('./eventos.js'); // import dinámico: evita ciclo motor↔eventos
        await emitirEvento(ev.nombre, ev.payload, { profundidad: profundidad + 1 }, inyectados);
      }
    } catch (e) {
      // Un target que falla no frena el barrido
      resumen.fallidas++;
      resumen.ok = false;
      resumen.resultados.push({ entidadId: target.entidadId, periodo: target.periodo, ok: false, error: e.message });
      if (idempotente) {
        try {
          // Nunca pisar un SUCCESS ya escrito (p. ej. por un barrido concurrente)
          const previa = await db.automatizacionEjecucion.findUnique({ where: { reglaKey_entidadId_periodo: claveLedger } });
          if (previa?.status !== 'SUCCESS') {
            await db.automatizacionEjecucion.upsert({
              where: { reglaKey_entidadId_periodo: claveLedger },
              update: { status: 'FAILED', error: e.message },
              create: { ...claveLedger, status: 'FAILED', error: e.message },
            });
          }
        } catch { /* el ledger nunca tumba el barrido */ }
      }
      console.error(`[automatizaciones] "${regla.key}" falló para ${target.entidadId}/${target.periodo}:`, e.message);
    }
  }

  return resumen;
}
