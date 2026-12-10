// Mensajes preparados (TORO Backoffice, Fase 2B). Se copian y se envían a mano;
// «Ya lo envié» los marca (D8). Atajo opcional: enviarlo por correo 1-a-1 desde
// Resend al correo del cliente. Capacidad `cobrar` (msgEnviado del Backoffice).
import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { requiereCapacidad } from '../permisos/capacidades.js';
import { logDesdeReq } from '../services/log.js';
import { sendEmail } from '../services/email.js';

const r = Router();
r.use(requiereCapacidad('cobrar'));

const SELECT_CLIENTE = { id: true, nombre: true, contacto: true, email: true, telefono: true };
const nombreUsuario = (req) => req.usuario?.nombre || req.usuario?.email || 'Usuario';

async function buscar(id) {
  const mensaje = await prisma.mensajePreparado.findFirst({
    where: { id: Number(id), eliminado: false }, include: { cliente: { select: SELECT_CLIENTE } },
  });
  if (!mensaje) throw Object.assign(new Error('Mensaje no encontrado'), { status: 404 });
  return mensaje;
}

// Últimos mensajes (40 por defecto, como el Backoffice). Filtros: ?pendientes=1,
// ?clienteId=, ?entidadTipo=&entidadId=.
r.get('/', ah(async (req, res) => {
  const where = { eliminado: false };
  if (req.query.pendientes === '1') where.enviadoEn = null;
  if (req.query.clienteId) where.clienteId = Number(req.query.clienteId);
  if (req.query.entidadTipo) where.entidadTipo = String(req.query.entidadTipo);
  if (req.query.entidadId) where.entidadId = Number(req.query.entidadId);
  const limite = Math.min(Number(req.query.limite) || 40, 200);
  const mensajes = await prisma.mensajePreparado.findMany({
    where, orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }], take: limite,
    include: { cliente: { select: SELECT_CLIENTE } },
  });
  res.json(mensajes);
}));

async function marcarEnviado(req, mensaje, via) {
  if (mensaje.enviadoEn) return mensaje; // ya estaba: se conserva quién y cuándo
  const actualizado = await prisma.mensajePreparado.update({
    where: { id: mensaje.id },
    data: { enviadoEn: new Date(), enviadoPor: nombreUsuario(req) },
    include: { cliente: { select: SELECT_CLIENTE } },
  });
  logDesdeReq(req, {
    accion: 'MENSAJE_ENVIADO', entidadTipo: mensaje.entidadTipo, entidadId: mensaje.entidadId,
    entidadNombre: `Mensaje N.º ${mensaje.id} a ${mensaje.para}`, valorDespues: { via },
  });
  return actualizado;
}

// «Ya lo envié»
r.post('/:id/enviado', ah(async (req, res) => {
  res.json(await marcarEnviado(req, await buscar(req.params.id), 'manual'));
}));

const ASUNTOS = {
  ESTADO_CUENTA: 'Estado de cuenta — TORO Content Factory',
  RECORDATORIO: 'Recordatorio de pago — TORO Content Factory',
  MANUAL: 'Recordatorio de pago — TORO Content Factory',
};
const escapar = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// «Enviar por correo»: 1-a-1 al correo del cliente, con el texto tal cual, y
// lo marca enviado solo si Resend lo aceptó.
r.post('/:id/correo', ah(async (req, res) => {
  const mensaje = await buscar(req.params.id);
  const para = mensaje.cliente?.email?.trim();
  if (!para) return res.status(400).json({ error: 'El cliente no tiene correo. Agrégalo en su ficha o envíalo a mano.' });
  const envio = await sendEmail({
    to: para,
    subject: ASUNTOS[mensaje.tipo] || 'TORO Content Factory',
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1f1f1f">${escapar(mensaje.texto)}</div>`,
  });
  if (!envio.enviado) {
    return res.status(envio.ok ? 503 : 502).json({
      error: envio.ok
        ? 'El correo no está configurado en este servidor. Copia el mensaje y envíalo a mano.'
        : `No se pudo enviar el correo: ${envio.motivo}`,
    });
  }
  res.json(await marcarEnviado(req, mensaje, `correo a ${para}`));
}));

export default r;
