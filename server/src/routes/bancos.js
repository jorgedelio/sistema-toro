// Bancos y conciliación (TORO Backoffice, Fase 4). Lo ve quien ve costos;
// el número de cuenta solo sale a quien tiene `cobrar` o `config` (D6i).
// Cuentas y saldos: `config`. Movimientos y clasificar: `pagar`. Confirmar
// un ingreso (cobra una cuenta): `cobrar`. Resolver alertas: la capacidad
// de su tipo (ALERTAS en services/tesoreria.js).
import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { requiereCapacidad, tieneCapacidad, exigirCapacidad } from '../permisos/capacidades.js';
import { softDelete } from '../utils/softDelete.js';
import { logDesdeReq, diffCampos } from '../services/log.js';
import { ahoraGT } from '../automatizaciones/types.js';
import { r2 } from '../services/fiscal.js';
import { formatoMonto } from '../services/cuentasCobrar.js';
import { conceptoCuenta } from '../services/mensajes.js';
import { ejecutarRegla } from '../automatizaciones/motor.js';
import conciliacionRegla from '../automatizaciones/reglas/conciliacion-bancaria.js';
import {
  ALERTAS, TIPOS_CUENTA, cargarFlujo, cuentasConSaldo, validarMovimiento, registrarMovimiento, anularMovimiento,
  confirmarMovimiento, clasificarMovimiento, resolverAlerta,
} from '../services/tesoreria.js';

const r = Router();
const error = (status, mensaje) => Object.assign(new Error(mensaje), { status });
const quien = (req) => req.usuario?.nombre || req.usuario?.email || 'Usuario';
const idDe = (v) => { const n = Number(v); if (!Number.isInteger(n) || n <= 0) throw error(404, 'No encontrado'); return n; };
const veNumero = (u) => tieneCapacidad(u, 'cobrar') || tieneCapacidad(u, 'config');
const sinNumero = (c, u) => (veNumero(u) ? c : { ...c, numero: c.numero ? null : c.numero, numeroOculto: !!c.numero });

/** Alertas persistentes abiertas que el usuario puede ver (por capacidad de su tipo). */
export async function alertasAbiertas(db, usuario) {
  const alertas = await db.alerta.findMany({ where: { persistente: true, resuelta: false }, orderBy: { fechaCreacion: 'asc' } });
  return alertas.filter((a) => tieneCapacidad(usuario, ALERTAS[a.tipo] || 'config'));
}

r.get('/', ah(async (req, res) => {
  const ahora = ahoraGT();
  const [cuentas, movimientos, alertas, flujo, porCobrar] = await Promise.all([
    prisma.cuentaBancaria.findMany({ where: { eliminado: false }, orderBy: [{ principal: 'desc' }, { id: 'asc' }] }),
    prisma.movimientoBancario.findMany({
      where: { eliminado: false },
      orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
      take: 300,
      include: {
        cuenta: { select: { id: true, nombre: true, moneda: true } },
        cuota: { select: { id: true, numero: true, descripcion: true, periodo: true, proyecto: { select: { nombre: true, cliente: { select: { nombre: true } } } } } },
        costo: { select: { id: true, descripcion: true, estadoPago: true, numeroFactura: true, colaborador: { select: { nombre: true } } } },
      },
    }),
    alertasAbiertas(prisma, req.usuario),
    cargarFlujo(prisma, { ahora }),
    cuentasConSaldo(prisma),
  ]);
  // Para conciliar un ingreso a mano: candidatas (mismo monto y moneda) y la lista completa
  const resumen = (c) => ({
    id: c.id, concepto: c.concepto, cliente: c.cliente.nombre, saldo: c.saldo, moneda: c.moneda, fechaVencimiento: c.fechaVencimiento,
  });
  const lista = porCobrar.map(resumen);
  res.json({
    cuentas: cuentas.map((c) => sinNumero(c, req.usuario)),
    movimientos: movimientos.map((m) => ({
      ...m,
      cuota: m.cuota ? { id: m.cuota.id, concepto: conceptoCuenta(m.cuota), cliente: m.cuota.proyecto?.cliente?.nombre } : null,
      candidatas: Number(m.monto) > 0 && ['SUGERIDO', 'SIN_COINCIDENCIA'].includes(m.estado)
        ? lista.filter((c) => r2(c.saldo) === r2(Number(m.monto)) && c.moneda === m.cuenta.moneda)
        : [],
    })),
    porCobrar: tieneCapacidad(req.usuario, 'cobrar') ? lista : [],
    alertas,
    flujo,
    tiposCuenta: TIPOS_CUENTA,
  });
}));

r.get('/flujo', ah(async (req, res) => {
  res.json(await cargarFlujo(prisma, { ahora: ahoraGT() }));
}));

// ── Cuentas bancarias (Gerencia) ──
function validarCuenta(b, { parcial = false } = {}) {
  const d = {};
  const texto = (campo, max, requerido) => {
    if (b[campo] === undefined) { if (requerido && !parcial) throw error(400, `Falta ${campo === 'banco' ? 'el banco' : 'el nombre de la cuenta'}`); return; }
    const t = String(b[campo] ?? '').trim();
    if (requerido && !t) throw error(400, `Falta ${campo === 'banco' ? 'el banco' : 'el nombre de la cuenta'}`);
    if (t.length > max) throw error(400, `Texto demasiado largo (${campo}: máximo ${max} caracteres)`);
    d[campo] = t || null;
  };
  texto('nombre', 80, true);
  texto('banco', 80, true);
  texto('numero', 40);
  texto('aNombreDe', 120);
  if (b.tipo !== undefined) {
    if (!TIPOS_CUENTA.includes(b.tipo)) throw error(400, 'Tipo de cuenta inválido (Monetaria o Ahorro)');
    d.tipo = b.tipo;
  }
  if (b.moneda !== undefined) {
    if (!['GTQ', 'USD'].includes(b.moneda)) throw error(400, 'Moneda inválida');
    d.moneda = b.moneda;
  }
  if (b.principal !== undefined) d.principal = !!b.principal;
  return d;
}

async function buscarCuenta(id) {
  const c = await prisma.cuentaBancaria.findFirst({ where: { id: idDe(id), eliminado: false } });
  if (!c) throw error(404, 'Cuenta bancaria no encontrada');
  return c;
}

// Una sola principal: marcar una desmarca las demás
async function guardarCuenta(id, datos) {
  return prisma.$transaction(async (tx) => {
    if (datos.principal) await tx.cuentaBancaria.updateMany({ where: { principal: true, NOT: id ? { id } : undefined }, data: { principal: false } });
    return id ? tx.cuentaBancaria.update({ where: { id }, data: datos }) : tx.cuentaBancaria.create({ data: datos });
  });
}

const registroCuenta = (c) => ({ ...c, numero: c.numero ? '(registrado)' : null });

r.post('/cuentas', requiereCapacidad('config'), ah(async (req, res) => {
  const datos = validarCuenta(req.body || {});
  const hayPrincipal = await prisma.cuentaBancaria.count({ where: { eliminado: false, principal: true } });
  const cuenta = await guardarCuenta(null, { ...datos, principal: datos.principal ?? !hayPrincipal });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'BANCO', entidadId: cuenta.id, entidadNombre: cuenta.nombre, valorDespues: registroCuenta(cuenta) });
  res.status(201).json(cuenta);
}));

r.patch('/cuentas/:id', requiereCapacidad('config'), ah(async (req, res) => {
  const antes = await buscarCuenta(req.params.id);
  const datos = validarCuenta(req.body || {}, { parcial: true });
  const cuenta = await guardarCuenta(antes.id, datos);
  const cambios = diffCampos(registroCuenta(antes), registroCuenta(cuenta));
  if (cambios) logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'BANCO', entidadId: cuenta.id, entidadNombre: cuenta.nombre, ...cambios });
  res.json(cuenta);
}));

// Saldo según el banco (k == 'saldo' del Backoffice): fija el saldo y su fecha
r.put('/cuentas/:id/saldo', requiereCapacidad('config'), ah(async (req, res) => {
  const antes = await buscarCuenta(req.params.id);
  const saldo = r2(Number(req.body?.saldo));
  if (req.body?.saldo === '' || req.body?.saldo === null || !Number.isFinite(saldo) || Math.abs(saldo) > 1e9) throw error(400, 'Saldo inválido');
  const cuenta = await prisma.cuentaBancaria.update({ where: { id: antes.id }, data: { saldo, saldoFecha: new Date() } });
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'BANCO', entidadId: cuenta.id, entidadNombre: cuenta.nombre, valorAntes: { saldo: antes.saldo }, valorDespues: { saldo } });
  res.json({ cuenta, mensaje: `Saldo de ${cuenta.nombre}: ${formatoMonto(saldo, cuenta.moneda)}` });
}));

r.delete('/cuentas/:id', requiereCapacidad('config'), ah(async (req, res) => {
  const cuenta = await buscarCuenta(req.params.id);
  await softDelete('cuentaBancaria', cuenta.id, req.usuario);
  logDesdeReq(req, { accion: 'ELIMINAR', entidadTipo: 'BANCO', entidadId: cuenta.id, entidadNombre: cuenta.nombre });
  res.json({ ok: true });
}));

// ── Movimientos ──
const nombreMov = (m) => `Movimiento N.º ${m.id}: ${m.descripcion}`;

r.post('/movimientos', requiereCapacidad('pagar'), ah(async (req, res) => {
  const datos = validarMovimiento(req.body || {});
  const mov = await registrarMovimiento(prisma, datos, { usuario: quien(req) });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'MOVIMIENTO', entidadId: mov.id, entidadNombre: nombreMov(mov), valorDespues: { monto: datos.monto, cuentaId: datos.cuentaId } });
  // a7 en el momento para este movimiento (respeta si la regla está apagada)
  await ejecutarRegla(conciliacionRegla, { payload: { movimientoId: mov.id } });
  const final = await prisma.movimientoBancario.findFirst({ where: { id: mov.id } });
  const MENSAJES = {
    CONCILIADO: 'Movimiento registrado y conciliado',
    SUGERIDO: 'Movimiento registrado; confirma con qué cuenta concilia',
    ALERTA: 'Movimiento registrado: salió dinero sin aprobación, quedó una alerta',
    SIN_COINCIDENCIA: 'Movimiento registrado sin coincidencia: clasifícalo',
    NUEVO: 'Movimiento registrado; el saldo se actualizó. El ciclo lo concilia.',
  };
  res.status(201).json({ movimiento: final, mensaje: MENSAJES[final.estado] });
}));

r.delete('/movimientos/:id', requiereCapacidad('pagar'), ah(async (req, res) => {
  const mov = await anularMovimiento(prisma, idDe(req.params.id), { usuario: quien(req) });
  logDesdeReq(req, { accion: 'ELIMINAR', entidadTipo: 'MOVIMIENTO', entidadId: mov.id, entidadNombre: nombreMov(mov) });
  res.json({ ok: true, mensaje: 'Movimiento anulado; el saldo se corrigió' });
}));

r.post('/movimientos/:id/confirmar', requiereCapacidad('cobrar'), ah(async (req, res) => {
  const { mov, cuota } = await confirmarMovimiento(prisma, idDe(req.params.id), { cuotaId: req.body?.cuotaId, usuario: req.usuario });
  logDesdeReq(req, { accion: 'CONCILIAR', entidadTipo: 'MOVIMIENTO', entidadId: mov.id, entidadNombre: nombreMov(mov), valorDespues: { cuotaId: cuota.id } });
  res.json({ mensaje: `Cuenta N.º ${cuota.id} cobrada y conciliada` });
}));

r.post('/movimientos/:id/clasificar', requiereCapacidad('pagar'), ah(async (req, res) => {
  const mov = await clasificarMovimiento(prisma, idDe(req.params.id), { nota: req.body?.nota });
  logDesdeReq(req, { accion: 'CONCILIAR', entidadTipo: 'MOVIMIENTO', entidadId: mov.id, entidadNombre: nombreMov(mov), valorDespues: { clasificacion: mov.clasificacion } });
  res.json({ mensaje: `Movimiento clasificado como «${mov.clasificacion}»` });
}));

// ── Alertas de tesorería (okAlerta) ──
r.post('/alertas/:id/resolver', ah(async (req, res) => {
  const alerta = await prisma.alerta.findFirst({ where: { id: idDe(req.params.id), persistente: true } });
  if (!alerta) throw error(404, 'Alerta no encontrada');
  exigirCapacidad(req.usuario, ALERTAS[alerta.tipo] || 'config');
  const r1 = await resolverAlerta(prisma, alerta.id, { usuario: quien(req), ahora: ahoraGT() });
  logDesdeReq(req, { accion: 'RESOLVER_ALERTA', entidadTipo: 'ALERTA', entidadId: alerta.id, entidadNombre: alerta.mensaje.slice(0, 120), valorDespues: { mensaje: r1.mensaje } });
  res.json({ mensaje: r1.mensaje });
}));

export default r;
