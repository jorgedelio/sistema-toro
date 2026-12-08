// Acción: programar la fecha objetivo del recordatorio de una cotización enviada
// (persistida en Oportunidad.fechaRecordatorio; el barrido/bell la comparan después).
// Sustituye el update directo que hacía alMoverOportunidad en el kanban.
//
// payload: { oportunidadId, forzar }
//  - forzar=true  (kanban): siempre resetea la ventana de N días — paridad exacta
//    con el comportamiento previo del kanban (mover dos veces reinicia el plazo).
//  - forzar=false (cotización marcada ENVIADA por rutas): solo si la oportunidad
//    está en etapa COTIZACION_ENVIADA y aún no tiene recordatorio, para no
//    alterar el comportamiento visible previo.
import { DIA_MS } from '../types.js';
import { barridoEmailsHabilitados } from '../flags.js';

export default async function programarRecordatorio({ db, config, payload, deps }) {
  const { oportunidadId, forzar } = payload || {};
  if (!oportunidadId) return { ok: true }; // cotización sin oportunidad: nada que programar

  // El camino forzar=false (cotización marcada ENVIADA por rutas) es comportamiento
  // NUEVO — antes las rutas no tocaban fechaRecordatorio. Va detrás del gate de
  // barrido: apagado (default) = paridad estricta (no-op). El kanban (forzar=true)
  // es paridad y no depende del gate.
  const habilitado = deps?.barridoEmailsHabilitados ? deps.barridoEmailsHabilitados() : barridoEmailsHabilitados();
  if (!forzar && !habilitado) return { ok: true, suprimido: true };

  const dias = Number(config?.diasRecordatorio) || 5;
  const ahoraReal = deps?.ahoraReal ? deps.ahoraReal() : new Date();
  const objetivo = new Date(ahoraReal.getTime() + dias * DIA_MS);

  const opo = await db.oportunidad.findUnique({ where: { id: Number(oportunidadId) } });
  if (!opo) return { ok: true };

  if (!forzar && (opo.etapa !== 'COTIZACION_ENVIADA' || opo.fechaRecordatorio)) {
    return { ok: true }; // guard de paridad: no crear recordatorios donde antes no había
  }

  await db.oportunidad.update({ where: { id: opo.id }, data: { fechaRecordatorio: objetivo } });
  return { ok: true };
}
