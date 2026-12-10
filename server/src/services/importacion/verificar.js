// Verificación de la importación del Backoffice (Fase 6). Compara lo que el
// Backoffice mostraba (calculado desde sus filas, con sus fórmulas de §1.4)
// con lo que Sistema Toro muestra después de importar (con los servicios del
// repo). Corre dentro de la misma transacción: en el simulacro verifica el
// resultado antes de deshacerlo.
//
// Los totales de Sistema Toro son de TODO el sistema: si ya tenía cuentas
// propias, la diferencia se explica aparte (cuentas que no vienen del Backoffice).
import { r2 } from '../fiscal.js';
import { conSaldo } from '../cuentasCobrar.js';
import { cargarFees, ingresoMensual } from '../fees.js';
import { DIA_MS, claveDiaGT, claveMesGT } from '../../automatizaciones/types.js';
import * as T from './transformar.js';

const diaDe = (f) => Math.floor(new Date(f).getTime() / DIA_MS);
const igual = (a, b) => Math.abs(r2(a) - r2(b)) < 0.005;
const ESTADOS = { POR_APROBAR: 'Por aprobar', APROBADA: 'Aprobada', RECHAZADA: 'Rechazada', PAGADA: 'Pagada' };

function chequeo(lista, nombre, backoffice, sistema, { detalle, informativo = false } = {}) {
  const ok = typeof backoffice === 'number' ? igual(backoffice, sistema) : backoffice === sistema;
  lista.push({ nombre, backoffice, sistema, ok, ...(informativo ? { informativo } : {}), ...(detalle ? { detalle } : {}) });
}

export async function verificar(tx, { fuente, mapas, ahora, manifiesto, tipoCambio }) {
  const t = fuente.tablas;
  const checks = [];
  const hoyISO = claveDiaGT(ahora);
  const hoy = diaDe(hoyISO);
  const mes = claveMesGT(ahora);
  const ids = (tabla) => [...mapas.values()].filter((m) => m.origenTabla === tabla && m.destinoId).map((m) => m.destinoId);

  // 1. La exportación es la que dice el manifiesto
  if (manifiesto) {
    for (const [tabla, n] of Object.entries(manifiesto)) {
      chequeo(checks, `Manifiesto · filas de ${tabla}`, n, fuente.conteos[tabla] ?? 0);
    }
  }

  // 2. Cada fila quedó mapeada
  const cobrosOrigen = t.cxc.reduce((s, f) => s + T.cobrosDeCuenta(f, t.eventos).cobros.length, 0);
  for (const [tabla, n] of [['clientes', t.clientes.length], ['proveedores', t.proveedores.length], ['fijos', t.fijos.length],
    ['recurrentes', t.recurrentes.length], ['cxc', t.cxc.length], ['cxp', t.cxp.length], ['mensajes', t.mensajes.length],
    ['eventos', cobrosOrigen]]) {
    chequeo(checks, `Importados · ${tabla === 'eventos' ? 'cobros' : tabla}`, n, ids(tabla).length);
  }

  // 3. Cuentas por cobrar: Backoffice
  const saldoBO = (f) => r2(Number(f.total) - Number(f.cobrado));
  const porClienteBO = new Map();
  let porCobrarBO = 0; let vencidoBO = 0; let abiertasBO = 0;
  for (const f of t.cxc) {
    const s = saldoBO(f);
    porClienteBO.set(f.cliente, r2((porClienteBO.get(f.cliente) || 0) + s));
    if (s > 0) { porCobrarBO = r2(porCobrarBO + s); abiertasBO++; if (f.vence && f.vence < hoyISO) vencidoBO = r2(vencidoBO + s); }
  }
  let cobradoMesBO = 0;
  for (const e of t.eventos) {
    if (e.entidad !== 'cxc' || String(e.fecha).slice(0, 7) !== mes) continue;
    const c = T.parsearCobro(e.texto);
    if (c) cobradoMesBO = r2(cobradoMesBO + c.monto);
  }

  // … y Sistema Toro (todo el sistema)
  const cuotas = (await tx.cuotaPago.findMany({
    where: { eliminado: false, proyecto: { eliminado: false, cliente: { eliminado: false } } },
    include: { cobros: { where: { eliminado: false } }, proyecto: { select: { clienteId: true } } },
  })).map(conSaldo);
  const importadas = new Set(ids('cxc'));
  let porCobrar = 0; let vencido = 0; let abiertas = 0; let ajenas = 0; let ajenasMonto = 0;
  const porCliente = new Map();
  for (const c of cuotas) {
    porCliente.set(c.proyecto.clienteId, r2((porCliente.get(c.proyecto.clienteId) || 0) + c.saldo));
    if (c.saldo <= 0) continue;
    porCobrar = r2(porCobrar + c.saldo); abiertas++;
    if (diaDe(c.fechaVencimiento) < hoy) vencido = r2(vencido + c.saldo);
    if (!importadas.has(c.id)) { ajenas++; ajenasMonto = r2(ajenasMonto + c.saldo); }
  }
  const explicacion = ajenas ? `incluye ${ajenas} cuenta(s) con saldo que no vienen del Backoffice (Q${ajenasMonto.toFixed(2)})` : undefined;
  chequeo(checks, 'Por cobrar', porCobrarBO, porCobrar, { detalle: explicacion });
  chequeo(checks, 'Cuentas abiertas', abiertasBO, abiertas, { detalle: explicacion });
  chequeo(checks, 'Vencido', vencidoBO, vencido, { detalle: explicacion });
  const cobros = await tx.cobroCuota.findMany({ where: { eliminado: false, cuota: { eliminado: false } }, select: { monto: true, fecha: true } });
  const cobradoMes = r2(cobros.filter((c) => c.fecha.toISOString().slice(0, 7) === mes).reduce((s, c) => s + Number(c.monto), 0));
  chequeo(checks, `Cobrado del mes (${mes})`, cobradoMesBO, cobradoMes);

  // 4. Saldo por cliente, al centavo
  for (const c of t.clientes) {
    if (!porClienteBO.has(c.id)) continue;
    const destino = mapas.get(`clientes:${c.id}`)?.destinoId;
    chequeo(checks, `Saldo de ${c.nombre}`, porClienteBO.get(c.id), destino ? porCliente.get(destino) || 0 : NaN);
  }

  // 5. Cuentas por pagar por estado (lo importado; los abiertos también en todo el sistema)
  const costosImp = new Set(ids('cxp'));
  const costos = await tx.costo.findMany({ where: { eliminado: false }, select: { id: true, estadoPago: true, monto: true, moneda: true } });
  for (const [estado, nombre] of Object.entries(ESTADOS)) {
    const bo = t.cxp.filter((g) => T.normalizar(g.estado) === T.normalizar(nombre));
    const imp = costos.filter((c) => c.estadoPago === estado && costosImp.has(c.id));
    if (!bo.length && !imp.length) continue;
    chequeo(checks, `Por pagar · ${nombre} (cantidad)`, bo.length, imp.length);
    chequeo(checks, `Por pagar · ${nombre} (total)`, r2(bo.reduce((s, g) => s + Number(g.total), 0)), r2(imp.reduce((s, c) => s + Number(c.monto), 0)));
  }
  const abiertoBO = r2(t.cxp.filter((g) => ['por aprobar', 'aprobada'].includes(T.normalizar(g.estado)))
    .reduce((s, g) => s + Number(g.total) - Number(g.pagado || 0), 0));
  const abierto = r2(costos.filter((c) => ['POR_APROBAR', 'APROBADA'].includes(c.estadoPago)).reduce((s, c) => s + Number(c.monto), 0));
  chequeo(checks, 'Por pagar (todo el sistema)', abiertoBO, abierto);

  // 6. Ingreso mensual (fees activos, sin reembolsos)
  const fees = await cargarFees(tx);
  chequeo(checks, 'Ingreso mensual', T.ingresoMensualBackoffice(t.recurrentes, hoyISO), ingresoMensual(fees, { ahora, tipoCambio }).mensual);

  const fallidos = checks.filter((c) => !c.ok && !c.informativo);
  return { ok: fallidos.length === 0, hoy: hoyISO, checks, fallidos: fallidos.length };
}
