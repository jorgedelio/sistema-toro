// Middleware de permisos granulares. Con el flag OFF es un no-op absoluto
// (paridad con el modelo plano actual). Con ON:
//   1. resuelve UNA vez el objeto de permisos efectivos → req.permisos
//   2. ADMIN: bypass total inmediato (sin checks, sin ALS)
//   3. object-level: capacidad CRUD por objeto según la ruta y el método
//   4. field-level: rechaza escrituras con campos financieros protegidos y
//      limpia las respuestas para usuarios con restricción financiera
//   5. row-level: guard anti-spoof de empresaId + scope de empresas en el ALS
//      (la extensión de Prisma en db.js lo inyecta en las queries)
import { granularesActivos } from './flags.js';
import { resolverPermisos } from './resolver.js';
import { PERMISOS_ADMIN, OBJETO_POR_RUTA } from './matriz.js';
import { contextoPermisos } from './contexto.js';
import { capacidadDeMetodo, verificarObjeto } from './objetos.js';
import { rechazarEscrituraProtegida, limpiarRespuesta } from './campos.js';
import { verificarEmpresaSolicitada } from './empresas.js';

export async function permisosGranulares(req, res, next) {
  if (!granularesActivos()) return next(); // flag OFF: comportamiento actual intacto

  // ── Resolución única por request ──
  try {
    req.permisos = await resolverPermisos(req.usuario);
  } catch (e) {
    // Anti-lockout: si la resolución explota, ADMIN entra igual (fail-open
    // exclusivo de él); el resto queda fail-closed.
    if (req.usuario?.rol === 'ADMIN') {
      req.permisos = PERMISOS_ADMIN;
    } else {
      console.error('[permisos] error resolviendo permisos:', e.message);
      return res.status(403).json({ error: 'No se pudieron resolver tus permisos' });
    }
  }

  if (req.permisos.admin) return next(); // ADMIN: sin restricciones, sin ALS

  // ── Object-level (fail-closed: ruta sin mapeo u objeto sin permiso → 403) ──
  const objeto = OBJETO_POR_RUTA[(req.path.split('/')[1] || '').toLowerCase()];
  const capacidad = capacidadDeMetodo(req.method, req.path);
  const veredicto = verificarObjeto(req.permisos, objeto, capacidad);
  if (!veredicto.ok) return res.status(403).json({ error: veredicto.error });

  // ── Row-level: guard anti-spoof (?empresaId= / body.empresaId) ──
  const guardEmpresa = verificarEmpresaSolicitada(req);
  if (!guardEmpresa.ok) return res.status(403).json({ error: guardEmpresa.error });

  // ── Field-level ──
  const escritura = rechazarEscrituraProtegida(req);
  if (!escritura.ok) return res.status(403).json({ error: escritura.error });
  limpiarRespuesta(req, res);

  // ── Row-level: scope de empresas para la extensión de Prisma ──
  if (req.permisos.empresaIds) {
    return contextoPermisos.run({ empresaIds: req.permisos.empresaIds }, next);
  }
  next();
}
