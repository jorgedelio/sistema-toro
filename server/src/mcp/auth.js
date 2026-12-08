// Guard de autenticación del MCP: token dedicado (API key) en el header
// Authorization, validado ANTES de procesar cualquier JSON-RPC. La key mapea
// a un usuario real del sistema → de él salen los permisos. No existe token
// global sin usuario (eso evadiría la capa de permisos).
import crypto from 'node:crypto';
import { prisma } from '../db.js';

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

export async function guardMcp(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token || !token.startsWith('mcp_')) {
    return res.status(401).json({ jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Token MCP requerido (Authorization: Bearer mcp_…)' } });
  }
  const key = await prisma.apiKeyMcp.findFirst({
    where: { tokenHash: hashToken(token), activa: true, eliminado: false },
    include: { usuario: true },
  });
  if (!key || !key.usuario || key.usuario.eliminado || !key.usuario.activo) {
    return res.status(401).json({ jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Token MCP inválido o revocado' } });
  }
  req.usuarioMcp = key.usuario;
  // último uso: fire-and-forget, nunca bloquea la consulta
  prisma.apiKeyMcp.update({ where: { id: key.id }, data: { ultimoUso: new Date() } }).catch(() => {});
  next();
}
