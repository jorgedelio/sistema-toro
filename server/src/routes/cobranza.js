// Cobranza (TORO Backoffice): datos para las imágenes de cobro.
// Requiere la capacidad `cobrar`: la imagen lleva los datos de depósito.
import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { requiereCapacidad } from '../permisos/capacidades.js';
import { INCLUDE_COBROS, conSaldo } from '../services/cuentasCobrar.js';

const r = Router();

// Clientes con saldo pendiente y sus cuentas abiertas (saldo > 0), ordenadas
// por vencimiento como cuentasCobro() del Backoffice. ?clienteId= limita a uno.
r.get('/imagenes', requiereCapacidad('cobrar'), ah(async (req, res) => {
  const where = { eliminado: false, estado: { not: 'PAGADA' }, proyecto: { eliminado: false, cliente: { eliminado: false } } };
  if (req.query.clienteId) where.proyecto.clienteId = Number(req.query.clienteId);
  const cuotas = await prisma.cuotaPago.findMany({
    where,
    orderBy: { fechaVencimiento: 'asc' },
    include: {
      ...INCLUDE_COBROS,
      proyecto: {
        select: {
          nombre: true,
          cliente: {
            select: {
              id: true, nombre: true, contacto: true, instagram: true, logo: true,
              colorMarca1: true, colorMarca2: true, colorMarca3: true, estiloCobro: true,
            },
          },
        },
      },
    },
  });
  const porCliente = new Map();
  for (const c of cuotas) {
    const cuenta = conSaldo(c);
    if (cuenta.saldo <= 0) continue;
    const cli = c.proyecto.cliente;
    if (!porCliente.has(cli.id)) {
      const { logo, ...datos } = cli;
      // El logo se pide aparte (GET /clientes/:id/logo); acá solo su versión.
      porCliente.set(cli.id, { cliente: { ...datos, logoVersion: logo ? `${logo.length}-${logo.slice(-12)}` : null }, cuentas: [] });
    }
    porCliente.get(cli.id).cuentas.push({
      id: c.id,
      concepto: c.descripcion ? `${c.proyecto.nombre} · ${c.descripcion}` : c.proyecto.nombre,
      fechaVencimiento: c.fechaVencimiento,
      moneda: c.moneda,
      monto: cuenta.monto,
      cobrado: cuenta.cobrado,
      saldo: cuenta.saldo,
      masIva: c.masIva,
      base: c.base,
      sinFactura: c.sinFactura,
    });
  }
  res.json([...porCliente.values()].sort((a, b) => a.cliente.nombre.localeCompare(b.cliente.nombre, 'es')));
}));

export default r;
