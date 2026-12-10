// Fees recurrentes (TORO Backoffice, Fase 2D). Un fee es un Proyecto
// RECURRENTE; acá se listan con su próximo cobro, se crean y se pausan.
// Crear y pausar piden `config`, como nuevaRec/togRec del Backoffice.
import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { requiereCapacidad } from '../permisos/capacidades.js';
import { idEmpresaUnica } from '../services/empresa.js';
import { obtenerConfig } from '../services/config.js';
import { aGTQ, redondear } from '../services/fiscal.js';
import { logDesdeReq, diffCampos } from '../services/log.js';
import { ahoraGT, DIA_MS } from '../automatizaciones/types.js';
import { cicloFinancieroHabilitado } from '../automatizaciones/flags.js';
import { cargarFees, proximoCobroDe, proximoAlReactivar, soloDia, INCLUDE_FEE } from '../services/fees.js';

const r = Router();
const dia = (f) => Math.floor(new Date(f).getTime() / DIA_MS);
const CAMPOS_FEE = ['nombre', 'valorTotal', 'moneda', 'estado', 'esReembolso', 'proximoCobro'];

function error(status, mensaje) {
  return Object.assign(new Error(mensaje), { status });
}

function leerFecha(v, campo) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v || ''))) throw error(400, `${campo}: usa una fecha AAAA-MM-DD`);
  return new Date(`${v}T00:00:00Z`);
}

function leerMonto(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw error(400, 'El monto mensual debe ser mayor que cero');
  return redondear(n);
}

r.get('/', ah(async (req, res) => {
  const ahora = ahoraGT();
  const hoy = dia(ahora);
  const [fees, config] = await Promise.all([cargarFees(prisma), obtenerConfig()]);
  const lista = fees.map(({ periodosVivos, ...f }) => {
    const proximo = proximoCobroDe(f, { ahora, periodosVivos });
    return {
      id: f.id, nombre: f.nombre, cliente: f.cliente, valorTotal: Number(f.valorTotal), moneda: f.moneda,
      fechaInicio: f.fechaInicio, estado: f.estado, esReembolso: f.esReembolso,
      proximoCobro: proximo, porFacturar: f.estado === 'ACTIVO' && dia(proximo) <= hoy,
      porArrancar: dia(f.fechaInicio) > hoy,
    };
  });
  // MRR del Backoffice: activos, sin reembolsos; «por arrancar» = inicio futuro
  const mensual = (l) => redondear(l.reduce((s, f) => s + aGTQ(f.valorTotal, f.moneda, config.tipoCambio), 0));
  const cuentan = lista.filter((f) => f.estado === 'ACTIVO' && !f.esReembolso);
  res.json({
    cicloAutomatico: cicloFinancieroHabilitado(),
    mrr: mensual(cuentan.filter((f) => !f.porArrancar)),
    mrrPorArrancar: mensual(cuentan.filter((f) => f.porArrancar)),
    fees: lista,
  });
}));

r.post('/', requiereCapacidad('config'), ah(async (req, res) => {
  const b = req.body || {};
  const clienteId = Number(b.clienteId);
  const cliente = await prisma.cliente.findFirst({ where: { id: clienteId, eliminado: false } });
  if (!cliente) throw error(400, 'Elige un cliente');
  const nombre = String(b.nombre || '').trim();
  if (!nombre) throw error(400, 'El concepto es obligatorio');
  if (b.moneda && !['GTQ', 'USD'].includes(b.moneda)) throw error(400, 'Moneda no válida');
  const proximoCobro = leerFecha(b.proximoCobro, 'Primer cobro');
  const fee = await prisma.proyecto.create({
    data: {
      empresaId: await idEmpresaUnica(), clienteId, nombre, tipo: 'RECURRENTE',
      valorTotal: leerMonto(b.valorTotal), moneda: b.moneda || 'GTQ',
      // El día del primer cobro es el ancla de los siguientes (F3)
      fechaInicio: proximoCobro, proximoCobro, esReembolso: !!b.esReembolso,
    },
    include: INCLUDE_FEE,
  });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'PROYECTO', entidadId: fee.id, entidadNombre: `Fee ${fee.nombre} · ${cliente.nombre}` });
  res.status(201).json(fee);
}));

r.patch('/:id', requiereCapacidad('config'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const antes = await prisma.proyecto.findFirst({ where: { id, eliminado: false, tipo: 'RECURRENTE' } });
  if (!antes) throw error(404, 'Fee no encontrado');
  if (antes.estado === 'TERMINADO') throw error(400, 'El fee está terminado; reactívalo desde el proyecto.');
  const b = req.body || {};
  const data = {};
  if (b.nombre !== undefined) {
    data.nombre = String(b.nombre || '').trim();
    if (!data.nombre) throw error(400, 'El concepto es obligatorio');
  }
  if (b.valorTotal !== undefined) data.valorTotal = leerMonto(b.valorTotal);
  if (b.esReembolso !== undefined) data.esReembolso = !!b.esReembolso;
  if (b.proximoCobro !== undefined) {
    data.proximoCobro = leerFecha(b.proximoCobro, 'Próximo cobro');
    if (dia(data.proximoCobro) < dia(ahoraGT())) throw error(400, 'El próximo cobro no puede ser una fecha pasada');
  }
  if (b.activo !== undefined) {
    data.estado = b.activo ? 'ACTIVO' : 'PAUSADO';
    if (b.activo && antes.estado !== 'ACTIVO' && !data.proximoCobro) {
      const [fee] = (await cargarFees(prisma)).filter((f) => f.id === id);
      data.proximoCobro = soloDia(proximoAlReactivar(antes, { ahora: ahoraGT(), periodosVivos: fee?.periodosVivos }));
    }
  }
  const fee = await prisma.proyecto.update({ where: { id }, data, include: INCLUDE_FEE });
  const diff = diffCampos(antes, fee, CAMPOS_FEE);
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'PROYECTO', entidadId: fee.id, entidadNombre: `Fee ${fee.nombre}`, valorAntes: diff?.antes, valorDespues: diff?.despues });
  res.json(fee);
}));

export default r;
