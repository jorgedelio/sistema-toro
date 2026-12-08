// Acción: escribir una entrada en LogActividad como "Sistema".
// El motor ya deja rastro de cada disparo; esta acción existe para reglas cuyo
// único efecto es registrar (o para encadenar vía eventos).
import { registrarAccion } from '../../services/log.js';

/** payload: { accion, entidadTipo, entidadId, entidadNombre, valorAntes, valorDespues } */
export default async function registrarLog({ payload, deps }) {
  const log = deps?.log || registrarAccion;
  log({ usuarioNombre: 'Sistema', ...payload });
  return { ok: true };
}
