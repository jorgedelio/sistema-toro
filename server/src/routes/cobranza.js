// Cobranza (TORO Backoffice): secuencia de recordatorios, recordatorio manual,
// estados de cuenta e imágenes de cobro. Todo exige la capacidad `cobrar`:
// son vistas y acciones sobre el dinero por cobrar.
import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { requiereCapacidad } from '../permisos/capacidades.js';
import { logDesdeReq } from '../services/log.js';
import { ahoraGT } from '../automatizaciones/types.js';
import {
  cuentasAbiertas, etapasMarcadas, diasDeAtraso, secuenciaDe, textoRecordatorio, textoEstadoCuenta,
} from '../services/mensajes.js';

const r = Router();
r.use(requiereCapacidad('cobrar'));

const nombreUsuario = (req) => req.usuario?.nombre || req.usuario?.email || 'Usuario';

// Cuentas abiertas por vencimiento, con la secuencia (relleno = preparada,
// resaltada = debida) y el siguiente paso, como la tabla del Backoffice.
r.get('/secuencia', ah(async (req, res) => {
  const ahora = ahoraGT();
  const cuentas = await cuentasAbiertas(prisma);
  const marcadas = await etapasMarcadas(prisma, cuentas.map((c) => c.id));
  res.json(cuentas.map((c) => {
    const late = diasDeAtraso(c.fechaVencimiento, ahora);
    return {
      id: c.id,
      concepto: c.concepto,
      cliente: c.cliente,
      fechaVencimiento: c.fechaVencimiento,
      moneda: c.moneda,
      saldo: c.saldo,
      late,
      ...secuenciaDe({ fechaVencimiento: c.fechaVencimiento, late, marcadas: marcadas.get(c.id) }),
    };
  }));
}));

// «Recordar ahora» (acción `recordar`): mensaje por WhatsApp, etapa «manual».
// No toca la secuencia (F5).
r.post('/cuentas/:id/recordar', ah(async (req, res) => {
  const [cuenta] = await cuentasAbiertas(prisma, { cuotaId: req.params.id });
  if (!cuenta) {
    const existe = await prisma.cuotaPago.findFirst({ where: { id: Number(req.params.id), eliminado: false }, select: { id: true } });
    return res.status(existe ? 400 : 404).json({ error: existe ? 'Esta cuenta ya está cobrada.' : 'Cuenta por cobrar no encontrada' });
  }
  const late = diasDeAtraso(cuenta.fechaVencimiento, ahoraGT());
  const mensaje = await prisma.mensajePreparado.create({
    data: {
      tipo: 'MANUAL', entidadTipo: 'FACTURA', entidadId: cuenta.id, clienteId: cuenta.cliente.id,
      para: cuenta.cliente.nombre, canal: 'WHATSAPP', etapa: 'manual',
      texto: textoRecordatorio({ cliente: cuenta.cliente, cuenta, late }),
      creadoPor: nombreUsuario(req),
    },
  });
  logDesdeReq(req, { accion: 'RECORDAR', entidadTipo: 'FACTURA', entidadId: cuenta.id, entidadNombre: cuenta.concepto, valorDespues: { mensajeId: mensaje.id } });
  res.status(201).json({ mensaje, aviso: 'Mensaje listo para copiar y enviar' });
}));

// «Preparar estados de cuenta» (acción `estados`): uno por cliente con saldo.
r.post('/estados-cuenta', ah(async (req, res) => {
  const cuentas = await cuentasAbiertas(prisma);
  const porCliente = new Map();
  for (const c of cuentas) {
    if (!porCliente.has(c.cliente.id)) porCliente.set(c.cliente.id, { cliente: c.cliente, cuentas: [] });
    porCliente.get(c.cliente.id).cuentas.push(c);
  }
  const quien = nombreUsuario(req);
  const datos = [...porCliente.values()]
    .sort((a, b) => a.cliente.nombre.localeCompare(b.cliente.nombre, 'es'))
    .map(({ cliente, cuentas: suyas }) => ({
      tipo: 'ESTADO_CUENTA', entidadTipo: 'CLIENTE', entidadId: cliente.id, clienteId: cliente.id,
      para: cliente.nombre, canal: 'CORREO', etapa: 'estado',
      texto: textoEstadoCuenta({ cliente, cuentas: suyas }), creadoPor: quien,
    }));
  if (datos.length) await prisma.mensajePreparado.createMany({ data: datos });
  logDesdeReq(req, { accion: 'PREPARAR_ESTADOS', entidadTipo: 'SISTEMA', entidadNombre: 'Estados de cuenta', valorDespues: { clientes: datos.length } });
  const n = datos.length;
  res.status(201).json({ n, aviso: n ? `${n} ${n === 1 ? 'estado de cuenta listo' : 'estados de cuenta listos'} para enviar` : 'Ningún cliente tiene saldo pendiente' });
}));

// Clientes con saldo pendiente y sus cuentas abiertas (saldo > 0), ordenadas
// por vencimiento como cuentasCobro() del Backoffice. ?clienteId= limita a uno.
r.get('/imagenes', ah(async (req, res) => {
  const cuentas = await cuentasAbiertas(prisma, {
    clienteId: req.query.clienteId,
    selectCliente: {
      id: true, nombre: true, contacto: true, instagram: true, logo: true,
      colorMarca1: true, colorMarca2: true, colorMarca3: true, estiloCobro: true,
    },
  });
  const porCliente = new Map();
  for (const c of cuentas) {
    const cli = c.cliente;
    if (!porCliente.has(cli.id)) {
      const { logo, ...datos } = cli;
      // El logo se pide aparte (GET /clientes/:id/logo); acá solo su versión.
      porCliente.set(cli.id, { cliente: { ...datos, logoVersion: logo ? `${logo.length}-${logo.slice(-12)}` : null }, cuentas: [] });
    }
    porCliente.get(cli.id).cuentas.push({
      id: c.id,
      concepto: c.concepto,
      fechaVencimiento: c.fechaVencimiento,
      moneda: c.moneda,
      monto: c.monto,
      cobrado: c.cobrado,
      saldo: c.saldo,
      masIva: c.masIva,
      base: c.base,
      sinFactura: c.sinFactura,
    });
  }
  res.json([...porCliente.values()].sort((a, b) => a.cliente.nombre.localeCompare(b.cliente.nombre, 'es')));
}));

export default r;
