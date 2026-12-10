// Gastos fijos (TORO Backoffice, Fase 3B). Los ve quien ve costos; crearlos y
// editarlos es configuración financiera (capacidad `config`, Gerencia).
import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { requiereCapacidad } from '../permisos/capacidades.js';
import { obtenerConfig } from '../services/config.js';
import { softDelete } from '../utils/softDelete.js';
import { logDesdeReq, diffCampos } from '../services/log.js';
import { ahoraGT, claveMesGT } from '../automatizaciones/types.js';
import { r2 } from '../services/fiscal.js';
import { validarFijo, proveedorParaFijo, montoGTQ, generaCuenta } from '../services/gastosFijos.js';

const r = Router();
const CAMPOS = ['nombre', 'proveedorId', 'monto', 'moneda', 'diaPago', 'conFactura', 'nota', 'activo'];

async function buscar(id) {
  const n = Number(id);
  const fijo = Number.isInteger(n) && n > 0 ? await prisma.gastoFijo.findFirst({ where: { id: n, eliminado: false } }) : null;
  if (!fijo) throw Object.assign(new Error('Gasto fijo no encontrado'), { status: 404 });
  return fijo;
}

// Lista con la cuenta del mes de cada uno y el total mensual en GTQ
r.get('/', ah(async (req, res) => {
  const mes = claveMesGT(ahoraGT());
  const [{ tipoCambio }, fijos] = await Promise.all([
    obtenerConfig(),
    prisma.gastoFijo.findMany({
      where: { eliminado: false },
      orderBy: [{ activo: 'desc' }, { nombre: 'asc' }],
      include: {
        proveedor: { select: { id: true, nombre: true } },
        cuentas: { where: { mes, eliminado: false }, select: { id: true, estadoPago: true, monto: true, fechaVencimiento: true } },
      },
    }),
  ]);
  const lista = fijos.map(({ cuentas, ...f }) => ({
    ...f, montoGTQ: montoGTQ(f, tipoCambio), faltaMonto: f.activo && !(Number(f.monto) > 0), cuentaDelMes: cuentas[0] || null,
  }));
  res.json({
    mes, tipoCambio,
    totalMensual: r2(lista.filter(generaCuenta).reduce((s, f) => s + f.montoGTQ, 0)),
    fijos: lista,
  });
}));

r.post('/', requiereCapacidad('config'), ah(async (req, res) => {
  const datos = await validarFijo(prisma, req.body);
  if (!datos.proveedorId) datos.proveedorId = await proveedorParaFijo(prisma, datos);
  const fijo = await prisma.gastoFijo.create({ data: datos });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'GASTO_FIJO', entidadId: fijo.id, entidadNombre: fijo.nombre });
  res.status(201).json(fijo);
}));

r.patch('/:id', requiereCapacidad('config'), ah(async (req, res) => {
  const antes = await buscar(req.params.id);
  const datos = await validarFijo(prisma, req.body, { parcial: true });
  const fijo = await prisma.gastoFijo.update({ where: { id: antes.id }, data: datos });
  const diff = diffCampos(antes, fijo, CAMPOS);
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'GASTO_FIJO', entidadId: fijo.id, entidadNombre: fijo.nombre, valorAntes: diff?.antes, valorDespues: diff?.despues });
  res.json(fijo);
}));

// A la papelera. Las cuentas que ya generó se quedan (son pagos reales).
r.delete('/:id', requiereCapacidad('config'), ah(async (req, res) => {
  const fijo = await buscar(req.params.id);
  await softDelete('gastoFijo', fijo.id, req.usuario);
  logDesdeReq(req, { accion: 'ELIMINAR', entidadTipo: 'GASTO_FIJO', entidadId: fijo.id, entidadNombre: fijo.nombre });
  res.json({ ok: true });
}));

export default r;
