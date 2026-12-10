// Acción: crea una alerta persistente (se queda hasta que alguien la
// resuelve; la sincronización de la campana no la borra). La clave única la
// hace idempotente: si ya existe, queda hecho en silencio.
export default async function crearAlerta({ db, payload }) {
  const { clave, tipo, mensaje, nivel = 'critica' } = payload || {};
  if (!clave || !tipo || !mensaje) return { ok: false, error: 'crear-alerta sin clave, tipo o mensaje' };
  try {
    const alerta = await db.alerta.create({ data: { clave, tipo, nivel, mensaje, persistente: true } });
    return { ok: true, alertaId: alerta.id };
  } catch (e) {
    if (e?.code === 'P2002') return { ok: true, silencioso: true };
    throw e;
  }
}
