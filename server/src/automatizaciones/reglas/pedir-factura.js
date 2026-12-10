// Regla a9 del TORO Backoffice: a los 3 días de registrado un gasto abierto
// sin factura, prepara una sola vez el mensaje para pedírsela al proveedor
// (texto exacto del Backoffice). El pago queda retenido: sin factura no se
// paga. Nada se envía: el mensaje queda en la Bandeja para copiar y enviar.
import { TRIGGER, ACCION } from '../types.js';
import { REGLA_PEDIR_FACTURA, ESTADOS_ABIERTOS, debePedirFactura, textoPedirFactura } from '../../services/cuentasPagar.js';

export default {
  key: REGLA_PEDIR_FACTURA,
  nombre: 'Pedir factura al proveedor',
  descripcion: 'A los 3 días de registrado un gasto sin factura, prepara el mensaje para pedírsela al proveedor (una sola vez). Mientras no llegue, el gasto no se puede pagar.',
  grupo: 'finanzas',
  trigger: TRIGGER.MANUAL,
  accion: ACCION.PEDIR_FACTURA,
  entidadTipo: 'COSTO',

  async evaluar({ db, ahora }) {
    const gastos = await db.costo.findMany({
      where: { eliminado: false, estadoPago: { in: ESTADOS_ABIERTOS }, numeroFactura: null, facturaPedida: false },
      include: { colaborador: { select: { nombre: true } } },
      orderBy: { id: 'asc' },
    });
    return gastos.filter((g) => debePedirFactura(g, ahora)).map((g) => {
      const proveedor = g.colaborador?.nombre || 'Proveedor';
      return {
        entidadId: String(g.id),
        periodo: 'factura',
        entidadNombre: `Mensaje para pedir la factura a ${proveedor} por el gasto N.º ${g.id}; pago retenido`,
        payload: {
          costoId: g.id,
          mensaje: {
            tipo: 'PEDIR_FACTURA', entidadTipo: 'COSTO', entidadId: g.id, clienteId: null,
            para: proveedor, canal: 'PROVEEDOR', texto: textoPedirFactura(g), creadoPor: 'Sistema',
          },
        },
      };
    });
  },

  async contar({ db }) {
    return db.mensajePreparado.count({ where: { tipo: 'PEDIR_FACTURA', eliminado: false } });
  },
};
