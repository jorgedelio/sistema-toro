import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../db.js';
import { firmarToken, refirmarToken, requiereAuth } from '../middleware/auth.js';
import { ah } from '../middleware/errores.js';
import { registrarAccion } from '../services/log.js';
import { sendEmailAdmin } from '../services/email.js';
import { buildEmailTemplate } from '../services/emailTemplate.js';
import { capacidadesDe } from '../permisos/capacidades.js';
import { cambiarNombre } from '../services/usuarios.js';

const r = Router();

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

r.post('/login', ah(async (req, res) => {
  const { email, password } = req.body;
  const usuario = await prisma.usuario.findUnique({ where: { email: (email || '').toLowerCase().trim() } });
  if (!usuario || usuario.eliminado || !usuario.activo || !bcrypt.compareSync(password || '', usuario.passwordHash)) {
    return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
  }
  registrarAccion({ usuarioId: usuario.id, usuarioNombre: usuario.nombre, accion: 'LOGIN', entidadTipo: 'USUARIO', entidadId: usuario.id, entidadNombre: usuario.nombre, req });
  res.json({
    token: firmarToken(usuario),
    usuario: { id: usuario.id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol, capacidades: capacidadesDe(usuario.rol), temaOscuro: usuario.temaOscuro, tieneFoto: !!usuario.fotoPerfil },
  });
}));

// Logout: JWT es sin estado (el cliente descarta el token), pero registramos la acción.
r.post('/logout', requiereAuth, ah(async (req, res) => {
  registrarAccion({ usuarioId: req.usuario.id, usuarioNombre: req.usuario.nombre, accion: 'LOGOUT', entidadTipo: 'USUARIO', entidadId: req.usuario.id, entidadNombre: req.usuario.nombre, req });
  res.json({ ok: true });
}));

// Solicitar restablecer contraseña. Respuesta uniforme (no revela si el correo existe).
r.post('/forgot-password', ah(async (req, res) => {
  const email = (req.body.email || '').toLowerCase().trim();
  const respuesta = { message: 'Si el correo existe, recibirás instrucciones en breve' };
  if (!email) return res.json(respuesta);

  const usuario = await prisma.usuario.findUnique({ where: { email } });
  if (!usuario || !usuario.activo) return res.json(respuesta);

  // Token en claro para el correo; en BD se guarda hasheado (sha256) y expira en 1 hora.
  const token = crypto.randomBytes(32).toString('hex');
  await prisma.usuario.update({
    where: { id: usuario.id },
    data: { resetToken: hashToken(token), resetTokenExpira: new Date(Date.now() + 60 * 60 * 1000) },
  });

  const dash = process.env.DASHBOARD_URL || 'https://dash.torocontentfactory.com';
  const html = buildEmailTemplate({
    titulo: 'Recupera tu contraseña',
    subtitulo: 'Recibimos una solicitud para restablecer la contraseña de tu cuenta en Sistema Toro.',
    items: [{ icono: '⏱️', texto: 'Este link expira en 1 hora', valor: '' }],
    cta_texto: 'Restablecer contraseña',
    cta_url: `${dash}/reset-password?token=${token}`,
    nota: 'Si no solicitaste esto, ignora este correo.',
  });
  await sendEmailAdmin({ to: usuario.email, subject: 'Recupera tu contraseña — Sistema Toro', html });
  res.json(respuesta);
}));

// Restablecer la contraseña con el token recibido por correo.
r.post('/reset-password', ah(async (req, res) => {
  const { token, nuevaPassword } = req.body;
  if (!token || !nuevaPassword) return res.status(400).json({ error: 'Token inválido o expirado' });
  if (String(nuevaPassword).length < 8) return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres' });

  const usuario = await prisma.usuario.findFirst({
    where: { resetToken: hashToken(token), resetTokenExpira: { gt: new Date() } },
  });
  if (!usuario) return res.status(400).json({ error: 'Token inválido o expirado' });

  await prisma.usuario.update({
    where: { id: usuario.id },
    data: { passwordHash: bcrypt.hashSync(nuevaPassword, 10), resetToken: null, resetTokenExpira: null },
  });
  registrarAccion({ usuarioId: usuario.id, usuarioNombre: usuario.nombre, accion: 'EDITAR', entidadTipo: 'USUARIO', entidadId: usuario.id, entidadNombre: usuario.nombre, valorDespues: { contraseña: 'restablecida' }, req });
  res.json({ message: 'Contraseña actualizada correctamente' });
}));

// Activar cuenta (invitación) o aplicar reinicio de contraseña hecho por un admin.
// Usa el invitacionToken (hasheado en BD); deja la cuenta en estado "activo".
r.post('/activar-cuenta', ah(async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password) return res.status(400).json({ error: 'Token inválido o expirado' });
  if (String(password).length < 8) return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres' });

  const usuario = await prisma.usuario.findFirst({
    where: { invitacionToken: hashToken(token), invitacionExpira: { gt: new Date() } },
  });
  if (!usuario) return res.status(400).json({ error: 'Token inválido o expirado' });

  await prisma.usuario.update({
    where: { id: usuario.id },
    data: { passwordHash: bcrypt.hashSync(password, 10), estado: 'activo', invitacionToken: null, invitacionExpira: null },
  });
  res.json({ message: 'Cuenta activada' });
}));

// Público: logos de la marca (la pantalla de login los necesita antes de autenticar)
r.get('/logos', ah(async (req, res) => {
  const filas = await prisma.configuracion.findMany({
    where: { clave: { in: ['logoOscuro', 'logoClaro'] } },
  });
  const logos = Object.fromEntries(filas.map((f) => [f.clave, f.valor]));
  res.json({ logoOscuro: logos.logoOscuro || null, logoClaro: logos.logoClaro || null });
}));

r.get('/yo', requiereAuth, (req, res) => {
  const { id, nombre, email, rol, temaOscuro, fotoPerfil } = req.usuario;
  res.json({ id, nombre, email, rol, capacidades: capacidadesDe(rol), temaOscuro, tieneFoto: !!fotoPerfil });
});

// Cambiar el propio nombre. Vive en /auth (fuera de requiereEscritura) para que
// también un Lector pueda; solo toca el nombre del usuario autenticado.
r.put('/nombre', requiereAuth, ah(async (req, res) => {
  const { nombre } = await cambiarNombre({ actor: req.usuario, usuarioId: req.usuario.id, nombre: req.body?.nombre, req });
  const token = refirmarToken(req.headers.authorization.slice(7), { nombre });
  res.json({ nombre, token });
}));

// Persistir preferencia de tema del usuario
r.put('/tema', requiereAuth, ah(async (req, res) => {
  await prisma.usuario.update({ where: { id: req.usuario.id }, data: { temaOscuro: !!req.body.temaOscuro } });
  res.json({ ok: true });
}));

export default r;
