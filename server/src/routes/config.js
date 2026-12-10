import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { requiereAdmin } from '../middleware/auth.js';
import { obtenerConfig, configPublica, obtenerFinanzas, cuentaPrincipal, MENSAJE_EQUIPO_DEFAULT } from '../services/config.js';
import { tieneCapacidad, requiereCapacidad } from '../permisos/capacidades.js';
import { smtpConfigurado, sendEmailAdmin } from '../services/email.js';
import { buildEmailTemplate } from '../services/emailTemplate.js';
import { obtenerPrefs, guardarPrefs, enviarCorreoPrueba } from '../services/notificaciones.js';
import { logDesdeReq } from '../services/log.js';
import { granularesActivos } from '../permisos/flags.js';
import { empresaUnica, invalidarEmpresaUnica } from '../services/empresa.js';
import { validarNombre, cambiarNombre } from '../services/usuarios.js';

const r = Router();

const ROL_LEGIBLE = { ADMIN: 'Administrador', EDITOR: 'Editor', LECTOR: 'Lector', CONTABILIDAD: 'Contabilidad', EJECUTIVO: 'Ejecutivo de cuentas' };
const ROLES = Object.keys(ROL_LEGIBLE);
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const URL_DASH = () => process.env.DASHBOARD_URL || 'https://dash.torocontentfactory.com';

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
  res.json({ ...configPublica(await obtenerConfig()), permisosGranulares: granularesActivos() });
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
  res.json(configPublica(await obtenerConfig()));
}));

// ── Finanzas: parámetros del TORO Backoffice ──
// Lectura para cualquier sesión; los datos de depósito solo con `cobrar` o
// `config` (el resto recibe deposito: null y si están completos). Escritura
// con `config` (Gerencia).
r.get('/finanzas', ah(async (req, res) => {
  const f = await obtenerFinanzas();
  const d = f.deposito;
  const depositoCompleto = !!(d.banco && d.numeroCuenta && d.aNombreDe);
  const veDeposito = tieneCapacidad(req.usuario, 'cobrar') || tieneCapacidad(req.usuario, 'config');
  res.json({ ...f, deposito: veDeposito ? d : null, depositoCompleto, mensajeEquipoDefault: MENSAJE_EQUIPO_DEFAULT });
}));

const LIMITES_TEXTO = {
  cobroWhatsapp: 30, mensajeEquipo: 500, cobroBanco: 80, cobroTipoCuenta: 40, cobroNumeroCuenta: 40, cobroANombreDe: 120,
};

r.put('/finanzas', requiereCapacidad('config'), ah(async (req, res) => {
  const b = req.body || {};
  const escribir = {};
  const numero = (campo, clave, min, max, entero = false) => {
    if (b[campo] === undefined) return;
    const v = Number(b[campo]);
    if (b[campo] === '' || !Number.isFinite(v) || v < min || v > max || (entero && !Number.isInteger(v))) {
      throw Object.assign(new Error(`Valor inválido para ${campo}: debe estar entre ${min} y ${max}`), { status: 400 });
    }
    escribir[clave] = String(v);
  };
  numero('umbralAprobacion', 'umbralAprobacion', 0, 10_000_000);
  numero('minimoCaja', 'umbralCaja', 0, 100_000_000);
  numero('diasCreditoDefault', 'diasCreditoDefault', 0, 120, true);
  const texto = { cobroWhatsapp: b.cobroWhatsapp, mensajeEquipo: b.mensajeEquipo, ...(b.deposito ? {
    cobroBanco: b.deposito.banco, cobroTipoCuenta: b.deposito.tipoCuenta,
    cobroNumeroCuenta: b.deposito.numeroCuenta, cobroANombreDe: b.deposito.aNombreDe,
  } : {}) };
  const deposito = {};
  for (const [clave, valor] of Object.entries(texto)) {
    if (valor === undefined) continue;
    const t = String(valor ?? '').trim();
    if (t.length > LIMITES_TEXTO[clave]) {
      return res.status(400).json({ error: `Texto demasiado largo (${clave}: máximo ${LIMITES_TEXTO[clave]} caracteres)` });
    }
    if (clave.startsWith('cobro') && clave !== 'cobroWhatsapp') deposito[clave] = t;
    else escribir[clave] = t;
  }
  for (const [clave, valor] of Object.entries(escribir)) {
    await prisma.configuracion.upsert({ where: { clave }, update: { valor }, create: { clave, valor } });
  }
  // Fase 4: los datos de depósito son los de la cuenta bancaria principal
  if (Object.keys(deposito).length) {
    const datos = {
      ...(deposito.cobroBanco !== undefined && { banco: deposito.cobroBanco }),
      ...(deposito.cobroTipoCuenta !== undefined && { tipo: deposito.cobroTipoCuenta || 'Monetaria' }),
      ...(deposito.cobroNumeroCuenta !== undefined && { numero: deposito.cobroNumeroCuenta || null }),
      ...(deposito.cobroANombreDe !== undefined && { aNombreDe: deposito.cobroANombreDe || null }),
    };
    const principal = await cuentaPrincipal();
    if (principal) await prisma.cuentaBancaria.update({ where: { id: principal.id }, data: datos });
    else if (datos.banco) await prisma.cuentaBancaria.create({ data: { nombre: datos.banco, banco: datos.banco, ...datos, principal: true } });
    Object.assign(escribir, deposito);
  }
  // El número de cuenta no se escribe en la bitácora: solo que cambió.
  const registro = { ...escribir };
  if ('cobroNumeroCuenta' in registro) registro.cobroNumeroCuenta = registro.cobroNumeroCuenta ? '(actualizado)' : '(vacío)';
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'SISTEMA', entidadNombre: 'Configuración financiera', valorDespues: registro });
  const f = await obtenerFinanzas();
  res.json({ ...f, depositoCompleto: !!(f.deposito.banco && f.deposito.numeroCuenta && f.deposito.aNombreDe), mensajeEquipoDefault: MENSAJE_EQUIPO_DEFAULT });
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
// Queda asociado a la empresa única automáticamente (empresaIds del body se ignora):
// con eso la capa de permisos por empresa es inerte para él (ve todo según su rol).
r.post('/usuarios', requiereAdmin, ah(async (req, res) => {
  const { email, rol, restriccionFinanciera } = req.body;
  const correo = (email || '').toLowerCase().trim();
  if (!correo) return res.status(400).json({ error: 'El correo es obligatorio' });
  const nombre = validarNombre(req.body.nombre);
  if (!ROLES.includes(rol)) return res.status(400).json({ error: `Rol inválido: ${rol}` });

  const esAdminNuevo = rol === 'ADMIN';
  const { id: empresaId } = await empresaUnica();

  // Contraseña placeholder no usable; el usuario define la suya al activar la cuenta.
  const placeholder = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);
  const usuario = await prisma.usuario.create({
    data: {
      nombre, email: correo, passwordHash: placeholder, rol, estado: 'pendiente',
      // ADMIN nunca se restringe (normalización de backend, no solo UI)
      restriccionFinanciera: esAdminNuevo ? false : !!restriccionFinanciera,
      empresasAsignadas: { create: [{ empresaId }] },
    },
    select: SELECT_USUARIO,
  });
  await enviarTokenContrasena(usuario, {
    horas: 48,
    asunto: 'Te invitaron al Sistema Toro',
    titulo: 'Te invitaron al Sistema Toro',
    subtitulo: `Hola ${nombre}, te han dado acceso al Sistema Toro como ${ROL_LEGIBLE[rol] || rol}.`,
    cta: 'Crear mi contraseña',
  });
  res.status(201).json(usuario);
}));

r.put('/usuarios/:id', requiereAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  const { nombre, email, rol, activo } = req.body;
  if (rol !== undefined && !ROLES.includes(rol)) return res.status(400).json({ error: `Rol inválido: ${rol}` });
  // El nombre se valida antes de escribir nada y se cambia por el servicio común
  // (misma regla que el propio usuario, con log y copias del nombre en notas).
  if (nombre !== undefined) validarNombre(nombre);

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

  await prisma.usuario.update({
    where: { id },
    data: {
      email: email ? email.toLowerCase().trim() : undefined,
      rol,
      activo,
      // Normalización: al volverse ADMIN, la restricción financiera se apaga
      ...(rol === 'ADMIN' ? { restriccionFinanciera: false } : {}),
    },
  });
  if (nombre !== undefined) await cambiarNombre({ actor: req.usuario, usuarioId: id, nombre, req });
  const usuario = await prisma.usuario.findUnique({ where: { id }, select: SELECT_USUARIO });
  // Un Admin que pasa a Editor/Lector deja de tener el bypass: sin asignación a
  // la empresa única no vería datos (p. ej. el admin del seed en una base nueva).
  if (usuario.rol !== 'ADMIN') await asegurarAsignacion(id);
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
    asunto: 'Reinicio de contraseña — Sistema Toro',
    titulo: 'Reinicio de contraseña',
    subtitulo: 'El administrador ha reiniciado tu contraseña en el Sistema Toro.',
    cta: 'Crear nueva contraseña',
  });
  res.json({ ok: true, email: usuario.email });
}));

// ── Permisos por usuario (restricción financiera) ──
// La matriz rol×objeto es estructural (vive en código) y NO se edita por acá.
// Ya no hay asignación de empresas: todos quedan en la empresa única.

r.get('/usuarios/:id/permisos', requiereAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  const usuario = await prisma.usuario.findFirst({ where: { id }, select: { id: true, rol: true, restriccionFinanciera: true } });
  if (!usuario) return res.status(404).json({ error: 'Usuario no encontrado' });
  res.json({
    rol: usuario.rol,
    restriccionFinanciera: usuario.restriccionFinanciera,
  });
}));

// Guarda la restricción financiera. El rol se edita por el PUT /usuarios/:id
// existente; acá se valida contra el rol ACTUAL del usuario. De paso asegura la
// asignación a la empresa única (autorreparación: sin ella, el row-level lo
// dejaría sin ver datos).
r.put('/usuarios/:id/permisos', requiereAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  const usuario = await prisma.usuario.findFirst({ where: { id } });
  if (!usuario) return res.status(404).json({ error: 'Usuario no encontrado' });

  // ADMIN: acceso total por diseño. Se fuerza restriccionFinanciera=false.
  if (usuario.rol === 'ADMIN') {
    await prisma.usuario.update({ where: { id }, data: { restriccionFinanciera: false } });
    return res.json({ ok: true, rol: 'ADMIN', restriccionFinanciera: false, nota: 'Admin tiene acceso total; no se aplican restricciones' });
  }

  await asegurarAsignacion(id);
  const restriccionFinanciera = !!req.body.restriccionFinanciera;
  await prisma.usuario.update({ where: { id }, data: { restriccionFinanciera } });
  logDesdeReq(req, {
    accion: 'EDITAR', entidadTipo: 'SISTEMA', entidadNombre: `Permisos de ${usuario.nombre}`,
    valorDespues: { restriccionFinanciera },
  });
  res.json({ ok: true, rol: usuario.rol, restriccionFinanciera });
}));

// Asignación del usuario a la empresa única. OJO con el @@unique(usuarioId,
// empresaId) + soft delete: si existe borrada se RESTAURA, no se crea otra.
async function asegurarAsignacion(usuarioId) {
  const { id: empresaId } = await empresaUnica();
  if (await prisma.usuarioEmpresa.findFirst({ where: { usuarioId, empresaId } })) return; // activa
  const borrada = await prisma.usuarioEmpresa.findFirst({ where: { usuarioId, empresaId, eliminado: true } });
  if (borrada) {
    await prisma.usuarioEmpresa.update({ where: { id: borrada.id }, data: { eliminado: false, fechaEliminacion: null, eliminadoPor: null } });
  } else {
    await prisma.usuarioEmpresa.create({ data: { usuarioId, empresaId } });
  }
}

// ── Datos de Toro (la fila de la empresa única) ──
// Nombre, NIT, régimen y dirección: los leen los PDF (cotización, proyecto,
// pauta, flujo de caja). La moneda base es GTQ fija. Lectura para cualquier
// sesión (la vista previa de plantillas muestra el nombre); escritura Admin.
const datosToro = (e) => ({
  nombre: e.nombre, nit: e.nit || '', regimenFiscal: e.regimenFiscal || '', direccion: e.direccion || '', monedaBase: 'GTQ',
});

r.get('/toro', ah(async (req, res) => {
  res.json(datosToro(await empresaUnica()));
}));

r.put('/toro', requiereAdmin, ah(async (req, res) => {
  const nombre = String(req.body.nombre ?? '').trim();
  if (!nombre) return res.status(400).json({ error: 'El nombre es obligatorio' });
  const limpio = (v) => { const t = String(v ?? '').trim(); return t || null; };
  const antes = await empresaUnica();
  const datos = { nombre, nit: limpio(req.body.nit), regimenFiscal: limpio(req.body.regimenFiscal), direccion: limpio(req.body.direccion) };
  const despues = await prisma.empresa.update({ where: { id: antes.id }, data: { ...datos, monedaBase: 'GTQ' } });
  invalidarEmpresaUnica();
  logDesdeReq(req, {
    accion: 'EDITAR', entidadTipo: 'SISTEMA', entidadNombre: 'Datos de Toro',
    valorAntes: datosToro(antes), valorDespues: datosToro(despues),
  });
  res.json(datosToro(despues));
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
