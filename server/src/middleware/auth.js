import jwt from 'jsonwebtoken';
import { prisma } from '../db.js';

export function firmarToken(usuario) {
  return jwt.sign(
    { id: usuario.id, email: usuario.email, rol: usuario.rol, nombre: usuario.nombre },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// El server NO usa el nombre del token (requiereAuth relee al usuario de la base en
// cada request); se reemite al cambiar el nombre para que el token no quede viejo.
// Conserva el vencimiento original: cambiar el nombre no alarga la sesión.
export function refirmarToken(token, cambios) {
  const { iat, exp, ...resto } = jwt.verify(token, process.env.JWT_SECRET);
  return jwt.sign({ ...resto, ...cambios, exp }, process.env.JWT_SECRET);
}

export async function requiereAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'No autenticado' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const usuario = await prisma.usuario.findUnique({ where: { id: payload.id } });
    // El soft delete no filtra findUnique: validamos `eliminado` explícitamente para
    // revocar el acceso de inmediato en el siguiente request.
    if (!usuario || usuario.eliminado || !usuario.activo) return res.status(401).json({ error: 'Usuario inactivo' });
    req.usuario = usuario;
    next();
  } catch {
    return res.status(401).json({ error: 'Sesión expirada, inicia sesión de nuevo' });
  }
}

// LECTOR: solo lectura. EDITOR: todo menos administración. ADMIN: todo.
export function requiereEscritura(req, res, next) {
  if (req.method === 'GET') return next();
  if (req.usuario.rol === 'LECTOR') {
    return res.status(403).json({ error: 'Tu rol de Lector no permite modificar datos' });
  }
  next();
}

export function requiereAdmin(req, res, next) {
  if (req.usuario.rol !== 'ADMIN') {
    return res.status(403).json({ error: 'Solo un administrador puede hacer esto' });
  }
  next();
}
