import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { requiereAdmin } from '../middleware/auth.js';
import { obtenerConfig } from '../services/config.js';
import { smtpConfigurado, sendEmailAdmin } from '../services/email.js';
import { buildEmailTemplate } from '../services/emailTemplate.js';
import { obtenerPrefs, guardarPrefs, enviarCorreoPrueba } from '../services/notificaciones.js';
import { logDesdeReq } from '../services/log.js';
import { granularesActivos } from '../permisos/flags.js';

const r = Router();

const ROL_LEGIBLE = { ADMIN: 'Administrador', EDITOR: 'Editor', LECTOR: 'Lector' };
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const URL_DASH = () => process.env.DASHBOARD_URL || 'https://dash.delio.co';

// Genera un token (uuid), guarda su hash en invitacionToken con expiración y envía el correo.
async function enviarTokenContrasena(usuario, { horas, asunto, titulo, subtitulo, cta }) {
  const token = crypto.randomUUID() + crypto.randomBytes(16).toString('hex');
  await prisma.usuario.update({
    where: { id: usuario.id },
    data: { invitacionToken: hashToken(token), invitacionExpira: new Date(Date.now() + horas * 60 * 60 * 1000) },
  });
  const html = buildEmailTemplate({
    titulo,
    subtitulo,
    cta_texto: cta,
    cta_url: `${URL_DASH()}/crear-contrasena?token=${token}`,
    nota: `Este enlace expira en ${horas} horas.`,
  });
  await sendEmailAdmin({ to: usuario.email, subject: asunto, html });
}

// ── Notificaciones por correo ──
r.get('/notificaciones', ah(async (req, res) => {
  res.json({ prefs: await obtenerPrefs(), smtpConfigurado: smtpConfigurado() });
}));

r.put('/notificaciones', requiereAdmin, ah(async (req, res) => {
  res.json({ prefs: await guardarPrefs(req.body), smtpConfigurado: smtpConfigurado() });
}));

r.post('/notificaciones/prueba', requiereAdmin, ah(async (req, res) => {
  const resultado = await enviarCorreoPrueba(req.body.correo);
  res.json(resultado);
}));

r.get('/', ah(async (req, res) => {
  // permisosGranulares: estado del flag (booleano no sensible) para que la UI
  // muestre el aviso informativo cuando la capa granular está apagada.
  res.json({ ...(await obtenerConfig()), permisosGranulares: granularesActivos() });
}));

r.put('/', requiereAdmin, ah(async (req, res) => {
  const permitidas = ['tipoCambio', 'umbralCaja', 'logoOscuro', 'logoClaro'];
  for (const clave of permitidas) {
    if (req.body[clave] !== undefined) {
      await prisma.configuracion.upsert({
        where: { clave },
        update: { valor: String(req.body[clave]) },
        create: { clave, valor: String(req.body[clave]) },
      });
    }
  }
  res.json(await obtenerConfig());
}));

// ── Gestión de usuarios (solo admin) ──
const SELECT_USUARIO = { id: true, nombre: true, email: true, rol: true, activo: true, estado: true, creadoEn: true, restriccionFinanciera: true };

r.get('/usuarios', requiereAdmin, ah(async (req, res) => {
  const usuarios = await prisma.usuario.findMany({
    select: SELECT_USUARIO,
    orderBy: { nombre: 'asc' },
  });
  res.json(usuarios);
}));

// Crear usuario por invitación: estado "pendiente" + correo para que él cree su contraseña.
// El acceso por empresa se elige EXPLÍCITAMENTE al invitar (ni todas por default
// —falla-abierto—, ni ninguna —rompe UX—). ADMIN no usa checkboxes: ve todo.
r.post('/usuarios', requiereAdmin, ah(async (req, res) => {
  const { nombre, email, rol, empresaIds, restriccionFinanciera } = req.body;
  const correo = (email || '').toLowerCase().trim();
  if (!nombre || !correo) return res.status(400).json({ error: 'Nombre y correo son obligatorios' });

  const esAdminNuevo = rol === 'ADMIN';
  let idsValidos = [];
  if (!esAdminNuevo) {
    const ids = [...new Set((Array.isArray(empresaIds) ? empresaIds : []).map(Number).filter(Boolean))];
    if (!ids.length) return res.status(400).json({ error: 'Asigná al menos una empresa: un usuario sin empresas no vería ningún dato' });
    const existentes = await prisma.empresa.findMany({ where: { id: { in: ids } }, select: { id: true } });
    idsValidos = existentes.map((e) => e.id);
    if (!idsValidos.length) return res.status(400).json({ error: 'Ninguna de las empresas indicadas existe' });
  }

  // Contraseña placeholder no usable; el usuario define la suya al activar la cuenta.
  const placeholder = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);
  const usuario = await prisma.usuario.create({
    data: {
      nombre, email: correo, passwordHash: placeholder, rol, estado: 'pendiente',
      // ADMIN nunca se restringe (normalización de backend, no solo UI)
      restriccionFinanciera: esAdminNuevo ? false : !!restriccionFinanciera,
      empresasAsignadas: idsValidos.length
        ? { create: idsValidos.map((empresaId) => ({ empresaId })) }
        : undefined,
    },
    select: SELECT_USUARIO,
  });
  await enviarTokenContrasena(usuario, {
    horas: 48,
    asunto: 'Te invitaron al Sistema Delio',
    titulo: 'Te invitaron al Sistema Delio',
    subtitulo: `Hola ${nombre}, te han dado acceso al Sistema de Gestión Delio como ${ROL_LEGIBLE[rol] || rol}.`,
    cta: 'Crear mi contraseña',
  });
  res.status(201).json(usuario);
}));

r.put('/usuarios/:id', requiereAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  const { nombre, email, rol, activo } = req.body;

  // Anti-lockout (enforcement en backend, no solo UI): el último ADMIN activo
  // no puede perder el rol ni ser desactivado — el sistema quedaría sin admin.
  const antes = await prisma.usuario.findFirst({ where: { id } });
  if (!antes) return res.status(404).json({ error: 'Usuario no encontrado' });
  const pierdeAdmin = antes.rol === 'ADMIN' && rol !== undefined && rol !== 'ADMIN';
  const seDesactiva = antes.rol === 'ADMIN' && activo === false;
  if (pierdeAdmin || seDesactiva) {
    const otrosAdmins = await prisma.usuario.count({
      where: { rol: 'ADMIN', activo: true, id: { not: id } },
    });
    if (otrosAdmins === 0) {
      return res.status(400).json({
        error: pierdeAdmin
          ? 'No se puede quitar el rol de administrador al único Admin activo del sistema'
          : 'No se puede desactivar al único Admin activo del sistema',
      });
    }
  }

  const usuario = await prisma.usuario.update({
    where: { id },
    data: {
      nombre,
      email: email ? email.toLowerCase().trim() : undefined,
      rol,
      activo,
      // Normalización: al volverse ADMIN, la restricción financiera se apaga
      ...(rol === 'ADMIN' ? { restriccionFinanciera: false } : {}),
    },
    select: SELECT_USUARIO,
  });
  res.json(usuario);
}));

// Eliminar usuario (soft delete). El admin no puede eliminarse a sí mismo.
r.delete('/usuarios/:id', requiereAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.usuario.id) return res.status(400).json({ error: 'No puedes eliminar tu propia cuenta' });
  await prisma.usuario.update({
    where: { id },
    data: { eliminado: true, fechaEliminacion: new Date(), eliminadoPor: req.usuario.nombre },
  });
  res.json({ ok: true });
}));

// Reiniciar contraseña de cualquier usuario: invalida tokens anteriores y envía correo.
r.post('/usuarios/:id/reiniciar', requiereAdmin, ah(async (req, res) => {
  const usuario = await prisma.usuario.findUnique({ where: { id: Number(req.params.id) } });
  if (!usuario || usuario.eliminado) return res.status(404).json({ error: 'Usuario no encontrado' });
  await enviarTokenContrasena(usuario, {
    horas: 24,
    asunto: 'Reinicio de contraseña — Sistema Delio',
    titulo: 'Reinicio de contraseña',
    subtitulo: 'El administrador ha reiniciado tu contraseña en el Sistema Delio.',
    cta: 'Crear nueva contraseña',
  });
  res.json({ ok: true, email: usuario.email });
}));

// ── Permisos por usuario (empresas asignadas + restricción financiera) ──
// La matriz rol×objeto es estructural (vive en código) y NO se edita por acá;
// estos endpoints administran los ejes por-usuario que el backend ya entiende.

r.get('/usuarios/:id/permisos', requiereAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  const usuario = await prisma.usuario.findFirst({ where: { id }, select: { id: true, rol: true, restriccionFinanciera: true } });
  if (!usuario) return res.status(404).json({ error: 'Usuario no encontrado' });
  const asignadas = await prisma.usuarioEmpresa.findMany({ where: { usuarioId: id }, select: { empresaId: true } });
  res.json({
    rol: usuario.rol,
    restriccionFinanciera: usuario.restriccionFinanciera,
    empresaIds: asignadas.map((a) => a.empresaId),
  });
}));

// Guarda empresas asignadas + restricción financiera. El rol se edita por el
// PUT /usuarios/:id existente; acá se valida contra el rol ACTUAL del usuario.
r.put('/usuarios/:id/permisos', requiereAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  const usuario = await prisma.usuario.findFirst({ where: { id } });
  if (!usuario) return res.status(404).json({ error: 'Usuario no encontrado' });

  // ADMIN: acceso total por diseño. Se fuerza restriccionFinanciera=false y las
  // asignaciones quedan intactas-pero-inertes (una degradación futura las recupera).
  if (usuario.rol === 'ADMIN') {
    await prisma.usuario.update({ where: { id }, data: { restriccionFinanciera: false } });
    return res.json({ ok: true, rol: 'ADMIN', restriccionFinanciera: false, empresas: 'todas', nota: 'Admin tiene acceso total; no se aplican restricciones' });
  }

  const ids = [...new Set((Array.isArray(req.body.empresaIds) ? req.body.empresaIds : []).map(Number).filter(Boolean))];
  if (!ids.length) {
    return res.status(400).json({ error: 'Un usuario sin empresas asignadas no vería ningún dato. Asigná al menos una.' });
  }
  const empresasValidas = await prisma.empresa.findMany({ where: { id: { in: ids } }, select: { id: true, nombre: true } });
  if (empresasValidas.length !== ids.length) {
    return res.status(400).json({ error: 'Alguna de las empresas indicadas no existe' });
  }

  // Diff de asignaciones. OJO con el @@unique(usuarioId, empresaId) + soft delete:
  // re-asignar una empresa quitada debe RESTAURAR la fila (eliminado:false), no
  // crear una nueva (violaría el unique).
  const [activas, borradas] = await Promise.all([
    prisma.usuarioEmpresa.findMany({ where: { usuarioId: id } }),
    prisma.usuarioEmpresa.findMany({ where: { usuarioId: id, eliminado: true } }),
  ]);
  const idsActivas = activas.map((a) => a.empresaId);
  const agregar = ids.filter((e) => !idsActivas.includes(e));
  const quitar = activas.filter((a) => !ids.includes(a.empresaId));

  await prisma.$transaction([
    prisma.usuario.update({ where: { id }, data: { restriccionFinanciera: !!req.body.restriccionFinanciera } }),
    // Quitar = soft delete (patrón del sistema)
    ...quitar.map((a) => prisma.usuarioEmpresa.update({
      where: { id: a.id },
      data: { eliminado: true, fechaEliminacion: new Date(), eliminadoPor: req.usuario.nombre },
    })),
    // Agregar: restaurar si existe borrada; crear si no
    ...agregar.map((empresaId) => {
      const previa = borradas.find((b) => b.empresaId === empresaId);
      return previa
        ? prisma.usuarioEmpresa.update({ where: { id: previa.id }, data: { eliminado: false, fechaEliminacion: null, eliminadoPor: null } })
        : prisma.usuarioEmpresa.create({ data: { usuarioId: id, empresaId } });
    }),
  ]);

  const nombres = empresasValidas.map((e) => e.nombre);
  logDesdeReq(req, {
    accion: 'EDITAR', entidadTipo: 'SISTEMA', entidadNombre: `Permisos de ${usuario.nombre}`,
    valorDespues: { empresas: nombres, restriccionFinanciera: !!req.body.restriccionFinanciera },
  });
  res.json({ ok: true, rol: usuario.rol, restriccionFinanciera: !!req.body.restriccionFinanciera, empresas: nombres });
}));

// ── API keys del servidor MCP (BI de solo lectura) — gestión Admin-only ──
// El token se devuelve UNA sola vez al crearlo; en la DB queda su hash sha256.

r.get('/mcp-keys', requiereAdmin, ah(async (req, res) => {
  const keys = await prisma.apiKeyMcp.findMany({
    orderBy: { creadoEn: 'desc' },
    select: { id: true, nombre: true, activa: true, ultimoUso: true, creadoEn: true, usuario: { select: { id: true, nombre: true, email: true, rol: true } } },
  });
  res.json(keys);
}));

r.post('/mcp-keys', requiereAdmin, ah(async (req, res) => {
  const { usuarioId, nombre } = req.body;
  if (!usuarioId || !nombre) return res.status(400).json({ error: 'usuarioId y nombre son requeridos' });
  const usuario = await prisma.usuario.findFirst({ where: { id: Number(usuarioId), activo: true } });
  if (!usuario) return res.status(404).json({ error: 'Usuario no encontrado o inactivo' });
  const token = `mcp_${crypto.randomBytes(24).toString('hex')}`;
  const key = await prisma.apiKeyMcp.create({
    data: { usuarioId: usuario.id, nombre, tokenHash: hashToken(token) },
  });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'SISTEMA', entidadNombre: `API key MCP "${nombre}" (${usuario.email})` });
  // El token viaja SOLO en esta respuesta; no puede recuperarse después.
  res.status(201).json({ id: key.id, nombre: key.nombre, token });
}));

r.delete('/mcp-keys/:id', requiereAdmin, ah(async (req, res) => {
  const key = await prisma.apiKeyMcp.update({
    where: { id: req.params.id },
    data: { activa: false, eliminado: true, fechaEliminacion: new Date(), eliminadoPor: req.usuario.nombre },
  });
  logDesdeReq(req, { accion: 'ELIMINAR', entidadTipo: 'SISTEMA', entidadNombre: `API key MCP "${key.nombre}"` });
  res.json({ ok: true });
}));

export default r;
