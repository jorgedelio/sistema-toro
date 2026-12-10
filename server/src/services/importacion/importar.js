// Importación del TORO Backoffice (Fase 6): escribe en Sistema Toro lo que
// leyó fuente.js, traducido por transformar.js, en UNA transacción.
//
// Idempotente vía MapeoImportacion: cada fila del origen se mapea una vez a su
// destino con la huella de lo escrito. Re-importar (Fase 7, D18):
//   - huella igual  → no toca nada (aunque en Sistema Toro se haya editado);
//   - huella distinta → el Backoffice cambió: se actualiza el destino;
//   - destino en la papelera → se respeta y se avisa (no se recrea).
// Lo que ya existía en Sistema Toro (cliente por NIT o nombre, proveedor y
// gasto fijo por nombre, cuenta del fee por mes, cuenta bancaria principal) se
// VINCULA en vez de duplicarse; `vinculos` fuerza un destino a mano.
//
// Simulacro (default): hace exactamente lo mismo, verifica y deshace la
// transacción. No sube archivos a R2. Solo consume números de secuencia.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { idEmpresaUnica } from '../empresa.js';
import { r2Disponible, subirArchivo } from '../storage.js';
import { cobradoDe } from '../cuentasCobrar.js';
import { REGLA_RECORDATORIO, periodoEtapa, ETAPAS } from '../mensajes.js';
import { claveMesGT } from '../../automatizaciones/types.js';
import { r2 } from '../fiscal.js';
import * as T from './transformar.js';
import { verificar } from './verificar.js';

const SIMULACRO = Symbol('simulacro');
// Con --aplicar, una verificación que no cuadra (o un error) deshace todo: nunca
// queda en producción una importación a medias o que no coincide con el Backoffice.
const RECHAZADA = Symbol('rechazada');
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
// Tablas del Backoffice que no tienen destino (vacías hoy); si traen filas se avisa
const SIN_DESTINO = ['proyectos', 'cotizaciones', 'movs', 'alertas', 'tarjeta'];

function nuevoReporte(aplicar) {
  return { modo: aplicar ? 'real' : 'simulacro', entidades: {}, cambios: [], avisos: [], errores: [], pendientes: [] };
}
function contar(ctx, tabla, accion, etiqueta, detalle) {
  const e = (ctx.reporte.entidades[tabla] ||= { crear: 0, vincular: 0, actualizar: 0, igual: 0, retirar: 0, omitir: 0 });
  e[accion] = (e[accion] || 0) + 1;
  if (accion !== 'igual') ctx.reporte.cambios.push({ accion, tabla, etiqueta, ...(detalle ? { detalle } : {}) });
}
const aviso = (ctx, texto) => ctx.reporte.avisos.push(texto);

/**
 * Incluye las filas de la papelera: la extensión de db.js solo agrega
 * `eliminado: false` si la query no menciona `eliminado`, y `{}` no filtra.
 */
const conPapelera = { eliminado: {} };

/**
 * Escribe una fila del origen en su destino (crear, vincular, actualizar o
 * nada). Devuelve el id del destino, o null si quedó omitida.
 */
async function sincronizar(ctx, op) {
  const { tabla, id, modelo, delegate, datos, etiqueta, buscar, alEscribir, crearCon = {}, ajustar, paraHuella } = op;
  const tx = ctx.tx;
  const clave = `${tabla}:${id}`;
  const h = T.huella(paraHuella ?? datos);
  const m = ctx.mapas.get(clave);
  const datosPara = (dest) => {
    const d = ajustar ? ajustar({ ...datos }, dest) : { ...datos };
    // Una fila de la papelera que se vincula vuelve a la vida (p. ej. la cuota del mes)
    return dest?.eliminado ? { ...d, eliminado: false, fechaEliminacion: null, eliminadoPor: null } : d;
  };

  if (m) {
    const dest = await tx[delegate].findFirst({ where: { id: m.destinoId } });
    if (!dest || dest.eliminado) {
      contar(ctx, tabla, 'omitir', etiqueta, 'está en la papelera de Sistema Toro: no se recrea');
      return null;
    }
    if (m.huella === h) { contar(ctx, tabla, 'igual'); return dest.id; }
    if (alEscribir) await alEscribir();
    await tx[delegate].update({ where: { id: dest.id }, data: datosPara(dest) });
    await tx.mapeoImportacion.update({ where: { id: m.id }, data: { huella: h } });
    contar(ctx, tabla, 'actualizar', etiqueta);
    return dest.id;
  }

  let existente = null;
  const manual = ctx.vinculos[clave];
  if (manual) {
    existente = await tx[delegate].findFirst({ where: { id: Number(manual), eliminado: false } });
    if (!existente) throw new Error(`--vincular ${clave}=${manual}: no existe ese ${modelo} en Sistema Toro`);
  } else if (buscar) {
    existente = await buscar();
  }
  if (alEscribir) await alEscribir();
  let destinoId;
  if (existente) {
    await tx[delegate].update({ where: { id: existente.id }, data: datosPara(existente) });
    destinoId = existente.id;
    contar(ctx, tabla, 'vincular', etiqueta, `con ${modelo} N.º ${destinoId}${manual ? ' (a mano)' : ''}`);
  } else {
    destinoId = (await tx[delegate].create({ data: { ...crearCon, ...datosPara(null) } })).id;
    contar(ctx, tabla, 'crear', etiqueta);
  }
  const fila = await tx.mapeoImportacion.create({ data: { origenTabla: tabla, origenId: String(id), modelo, destinoId, huella: h } });
  ctx.mapas.set(clave, fila);
  return destinoId;
}

/** Saca de Sistema Toro (papelera) lo que el Backoffice ya no tiene (p. ej. un ajuste que dejó de hacer falta). */
async function retirar(ctx, { tabla, id, delegate, etiqueta }) {
  const clave = `${tabla}:${id}`;
  const m = ctx.mapas.get(clave);
  if (!m) return;
  if (m.destinoId) {
    await ctx.tx[delegate].updateMany({
      where: { id: m.destinoId, eliminado: false },
      data: { eliminado: true, ...(delegate === 'nota' ? {} : { fechaEliminacion: new Date(), eliminadoPor: T.IMPORTADOR }) },
    });
  }
  await ctx.tx.mapeoImportacion.delete({ where: { id: m.id } });
  ctx.mapas.delete(clave);
  contar(ctx, tabla, 'retirar', etiqueta);
}

/** Valor suelto (configuración, regla): mapeo sin fila de destino. */
async function sincronizarValor(ctx, { tabla, id, modelo, valor, etiqueta, escribir }) {
  const clave = `${tabla}:${id}`;
  const h = T.huella(valor);
  const m = ctx.mapas.get(clave);
  if (m && m.huella === h) { contar(ctx, tabla, 'igual'); return; }
  const detalle = await escribir();
  if (m) await ctx.tx.mapeoImportacion.update({ where: { id: m.id }, data: { huella: h } });
  else ctx.mapas.set(clave, await ctx.tx.mapeoImportacion.create({ data: { origenTabla: tabla, origenId: String(id), modelo, destinoId: null, huella: h } }));
  contar(ctx, tabla, m ? 'actualizar' : 'crear', etiqueta, detalle);
}

const destino = (ctx, tabla, id) => ctx.mapas.get(`${tabla}:${id}`)?.destinoId ?? null;
const unico = (filas, nombre, ctx, etiqueta) => {
  if (filas.length > 1) aviso(ctx, `${etiqueta}: hay ${filas.length} con el nombre «${nombre}» en Sistema Toro; se creó uno nuevo. Usa --vincular para elegir.`);
  return filas.length === 1 ? filas[0] : null;
};

// ── Secciones ──

async function importarConfig(ctx) {
  const cfg = Object.fromEntries(ctx.t.cfg.map((f) => [f.k, f.v]));
  ctx.cfg = cfg;
  for (const [k, claveToro] of Object.entries(T.CLAVES_CFG)) {
    if (!(k in cfg)) continue;
    const valor = T.valorCfg(cfg[k]);
    if (valor === '') continue;
    await sincronizarValor(ctx, {
      tabla: 'cfg', id: k, modelo: 'Configuracion', valor, etiqueta: `Configuración ${claveToro}`,
      escribir: async () => {
        const antes = await ctx.tx.configuracion.findUnique({ where: { clave: claveToro } });
        await ctx.tx.configuracion.upsert({ where: { clave: claveToro }, update: { valor }, create: { clave: claveToro, valor } });
        return antes ? (antes.valor === valor ? 'sin cambio de valor' : `${claveToro}: ${antes.valor} → ${valor}`) : `${claveToro} = ${valor}`;
      },
    });
  }
  const tc = Number(T.valorCfg(cfg.tc ?? ''));
  // Dentro de la transacción (no obtenerConfig, que lee fuera); mismo default 7.8
  const tcToro = Number.isFinite(tc) && tc > 0 ? null : await ctx.tx.configuracion.findUnique({ where: { clave: 'tipoCambio' } });
  ctx.tipoCambio = Number.isFinite(tc) && tc > 0 ? tc : Number(tcToro?.valor || 7.8);
}

async function importarBanco(ctx) {
  const cuentas = ctx.t.cuentas;
  if (cuentas.length > 1) aviso(ctx, `El Backoffice tiene ${cuentas.length} cuentas bancarias; los datos de depósito van a la primera.`);
  for (const [i, c] of cuentas.entries()) {
    const datos = T.mapCuentaBancaria(c, i === 0 ? ctx.cfg : {});
    const hayPrincipal = await ctx.tx.cuentaBancaria.findFirst({ where: { principal: true, eliminado: false } });
    await sincronizar(ctx, {
      tabla: 'cuentas', id: c.id, modelo: 'CuentaBancaria', delegate: 'cuentaBancaria', datos,
      // Nunca el número en el reporte
      etiqueta: `Cuenta bancaria ${datos.nombre} (${datos.banco})`,
      crearCon: { principal: i === 0 && !hayPrincipal },
      buscar: async () => {
        if (i > 0) return null;
        if (datos.numero) {
          const igual = (await ctx.tx.cuentaBancaria.findMany({ where: { eliminado: false } }))
            .find((b) => b.numero && T.normalizar(b.numero) === T.normalizar(datos.numero));
          if (igual) return igual;
        }
        return hayPrincipal;
      },
      // Un saldo ya capturado en Sistema Toro no se pisa con el 0 del Backoffice
      ajustar: (d) => (d.saldo !== undefined ? { ...d, saldoFecha: ctx.ahoraReal } : d),
    });
  }
}

function logoDe(ctx, c) {
  if (!c.logo) return null;
  if (!ctx.rutaLogos) { aviso(ctx, `Logo de ${c.nombre}: la exportación no trae la carpeta de logos.`); return null; }
  const ruta = path.join(ctx.rutaLogos, path.basename(c.logo));
  if (!existsSync(ruta)) { aviso(ctx, `Logo de ${c.nombre}: no está el archivo ${path.basename(c.logo)}.`); return null; }
  const ext = path.extname(ruta).slice(1).toLowerCase();
  if (!MIME[ext]) { aviso(ctx, `Logo de ${c.nombre}: formato ${ext} no admitido.`); return null; }
  const buffer = readFileSync(ruta);
  const sha = createHash('sha256').update(buffer).digest('hex').slice(0, 16);
  if (ctx.r2) return { buffer, mime: MIME[ext], valor: `clientes/importados/logo-${sha}.${ext === 'jpeg' ? 'jpg' : ext}` };
  // Sin R2 (desarrollo): data URL, igual que la subida desde la ficha
  return { buffer, mime: MIME[ext], valor: `data:${MIME[ext]};base64,${buffer.toString('base64')}` };
}

async function importarClientes(ctx) {
  const vivos = await ctx.tx.cliente.findMany({ where: { eliminado: false }, select: { id: true, nombre: true, nit: true } });
  for (const c of ctx.t.clientes) {
    const datos = T.mapCliente(c);
    if (T.avisoCreditoCero(c)) aviso(ctx, `${datos.nombre}: crédito 0 en el Backoffice (que lo trata como 5 días): queda con el crédito por defecto.`);
    const logo = logoDe(ctx, c);
    // La huella lleva el nombre del archivo del Backoffice, no la clave de R2
    // ni el data URL: correr sin la carpeta de logos no cuenta como cambio.
    const paraHuella = { ...datos, logo: c.logo || null };
    if (logo) datos.logo = logo.valor;
    await sincronizar(ctx, {
      tabla: 'clientes', id: c.id, modelo: 'Cliente', delegate: 'cliente', datos, paraHuella, etiqueta: `Cliente ${datos.nombre}`,
      crearCon: { empresaId: ctx.empresaId },
      buscar: async () => {
        const nit = T.normalizar(datos.nit);
        if (nit && !['cf', 'c f'].includes(nit)) {
          const porNit = vivos.filter((v) => T.normalizar(v.nit) === nit);
          if (porNit.length === 1) return ctx.tx.cliente.findFirst({ where: { id: porNit[0].id } });
        }
        const n = T.normalizar(datos.nombre);
        const hallado = unico(vivos.filter((v) => T.normalizar(v.nombre) === n), datos.nombre, ctx, 'Cliente');
        return hallado ? ctx.tx.cliente.findFirst({ where: { id: hallado.id } }) : null;
      },
      // En un cliente que ya existía no se borran datos con vacíos del Backoffice ni se cambia su logo
      ajustar: (d, dest) => {
        if (!dest) return d;
        for (const k of ['nit', 'contacto', 'email', 'telefono', 'instagram', 'paquete', 'colorMarca1', 'colorMarca2', 'colorMarca3', 'estiloCobro', 'diasCredito']) {
          if (d[k] === null || d[k] === undefined) delete d[k];
        }
        if (dest.logo && dest.logo !== d.logo) delete d.logo;
        return d;
      },
      alEscribir: async () => {
        if (logo && ctx.r2 && ctx.aplicar) await ctx.subirArchivo({ buffer: logo.buffer, contentType: logo.mime, clave: logo.valor });
      },
    });
  }
}

async function importarProveedores(ctx) {
  const vivos = await ctx.tx.colaborador.findMany({ where: { eliminado: false, tipo: 'PROVEEDOR' }, select: { id: true, nombre: true } });
  for (const p of ctx.t.proveedores) {
    const datos = T.mapProveedor(p);
    await sincronizar(ctx, {
      tabla: 'proveedores', id: p.id, modelo: 'Colaborador', delegate: 'colaborador', datos, etiqueta: `Proveedor ${datos.nombre}`,
      buscar: async () => {
        const h = unico(vivos.filter((v) => T.normalizar(v.nombre) === T.normalizar(datos.nombre)), datos.nombre, ctx, 'Proveedor');
        return h ? ctx.tx.colaborador.findFirst({ where: { id: h.id } }) : null;
      },
      ajustar: (d, dest) => (dest && !d.nit ? (delete d.nit, d) : d),
    });
  }
}

async function importarFijos(ctx) {
  const vivos = await ctx.tx.gastoFijo.findMany({ where: { eliminado: false }, select: { id: true, nombre: true } });
  const mesActual = claveMesGT(ctx.ahora);
  for (const f of ctx.t.fijos) {
    // Vigente desde el primer mes que generó cuenta en el Backoffice (reportes, D11)
    const meses = ctx.t.cxp.filter((g) => g.fijo === f.id && g.mes).map((g) => g.mes).sort();
    const desde = T.fechaDia(`${meses[0] || mesActual}-01`);
    const datos = T.mapFijo(f, { proveedorId: destino(ctx, 'proveedores', f.id), desde });
    if (T.avisoVariosDias(f)) aviso(ctx, `Gasto fijo ${datos.nombre}: tenía varios días de pago; queda solo el día ${datos.diaPago} (F12).`);
    if (datos.monto === 0) aviso(ctx, `Gasto fijo ${datos.nombre}: sin monto en el Backoffice (sale en la Bandeja como «falta monto»).`);
    await sincronizar(ctx, {
      tabla: 'fijos', id: f.id, modelo: 'GastoFijo', delegate: 'gastoFijo', datos, etiqueta: `Gasto fijo ${datos.nombre}`,
      buscar: async () => {
        const h = unico(vivos.filter((v) => T.normalizar(v.nombre) === T.normalizar(datos.nombre)), datos.nombre, ctx, 'Gasto fijo');
        return h ? ctx.tx.gastoFijo.findFirst({ where: { id: h.id } }) : null;
      },
      // Un fijo existente conserva su «desde»
      ajustar: (d, dest) => (dest ? (delete d.desde, d) : d),
    });
  }
}

async function importarFees(ctx) {
  for (const r of ctx.t.recurrentes) {
    const clienteId = destino(ctx, 'clientes', r.cliente);
    if (!clienteId) { ctx.reporte.errores.push(`Fee ${r.id}: su cliente ${r.cliente} no se importó.`); continue; }
    const datos = T.mapFee(r, { clienteId });
    if (!datos.proximoCobro) aviso(ctx, `Fee ${r.id} (${datos.nombre}): sin próximo cobro en el Backoffice.`);
    await sincronizar(ctx, {
      tabla: 'recurrentes', id: r.id, modelo: 'Proyecto', delegate: 'proyecto', datos, etiqueta: `Fee ${datos.nombre} (${r.id})`,
      crearCon: { empresaId: ctx.empresaId },
    });
  }
  // Fees de Sistema Toro que no vienen del Backoffice en clientes que sí: posible duplicado
  const importados = new Set(ctx.t.recurrentes.map((r) => destino(ctx, 'recurrentes', r.id)).filter(Boolean));
  const clientes = [...new Set(ctx.t.recurrentes.map((r) => destino(ctx, 'clientes', r.cliente)).filter(Boolean))];
  const otros = await ctx.tx.proyecto.findMany({
    where: { eliminado: false, tipo: 'RECURRENTE', estado: 'ACTIVO', clienteId: { in: clientes }, id: { notIn: [...importados] } },
    select: { id: true, nombre: true, cliente: { select: { nombre: true } } },
  });
  for (const p of otros) {
    aviso(ctx, `Posible fee duplicado: ${p.cliente.nombre} ya tenía el recurrente «${p.nombre}» (N.º ${p.id}) en Sistema Toro, aparte de los del Backoffice. Si es el mismo, re-importa con --vincular recurrentes:R-…=${p.id}.`);
  }
}

async function importarCuentasCobrar(ctx) {
  const fees = new Map(ctx.t.recurrentes.map((r) => [r.id, r]));
  const periodos = new Set();
  for (const f of ctx.t.cxc) {
    const clienteId = destino(ctx, 'clientes', f.cliente);
    if (!clienteId) { ctx.reporte.errores.push(`Cuenta ${f.id}: su cliente ${f.cliente} no se importó.`); continue; }
    const feeId = T.feeDeCuenta(f);
    const fee = feeId ? fees.get(feeId) : null;
    let proyectoId;
    let periodo = null;
    if (fee && destino(ctx, 'recurrentes', fee.id)) {
      proyectoId = destino(ctx, 'recurrentes', fee.id);
      periodo = T.periodoDeCuenta(f);
      if (periodos.has(`${proyectoId}:${periodo}`)) {
        ctx.reporte.errores.push(`Cuenta ${f.id}: el fee ${fee.id} ya tiene otra cuenta de ${periodo}; no se importa.`);
        continue;
      }
      periodos.add(`${proyectoId}:${periodo}`);
    } else {
      if (feeId) aviso(ctx, `Cuenta ${f.id}: dice venir del fee ${feeId}, que no existe; se importa como cuota única.`);
      proyectoId = await sincronizar(ctx, {
        tabla: 'cxc-proyecto', id: f.id, modelo: 'Proyecto', delegate: 'proyecto',
        datos: T.proyectoDeCuentaUnica(f, { clienteId }), etiqueta: `Proyecto de la cuenta ${f.id}`,
        crearCon: { empresaId: ctx.empresaId },
      });
      if (!proyectoId) continue;
    }
    const datos = T.mapCuenta(f, { proyectoId, periodo, esFee: !!periodo, reembolso: !!fee?.reemb });
    const cuotaId = await sincronizar(ctx, {
      tabla: 'cxc', id: f.id, modelo: 'CuotaPago', delegate: 'cuotaPago', datos, etiqueta: `Cuenta N.º ${f.id} · ${datos.descripcion}`,
      // La cuenta del mes de un fee que ya existía (p. ej. pregenerada)
      buscar: periodo ? () => ctx.tx.cuotaPago.findFirst({ where: { proyectoId, periodo, ...conPapelera } }) : null,
    });
    if (!cuotaId) continue;
    await importarCobros(ctx, f, cuotaId);
    await importarLedger(ctx, f, cuotaId);
    await sincronizar(ctx, {
      tabla: 'cxc-historial', id: f.id, modelo: 'Nota', delegate: 'nota', etiqueta: `Historial de la cuenta ${f.id}`,
      datos: { contenido: T.historialDeCuenta(f, ctx.t.eventos), autorNombre: T.IMPORTADOR, entidadTipo: 'FACTURA', entidadId: cuotaId, fijada: true },
    });
  }
}

async function importarCobros(ctx, f, cuotaId) {
  const { cobros, ajuste, exceso } = T.cobrosDeCuenta(f, ctx.t.eventos);
  const etiqueta = `cuenta ${f.id}`;
  // Una cuota vinculada que ya tenía cobros propios en Sistema Toro: no se suman los del Backoffice
  const mapeados = new Set([...ctx.mapas.values()].filter((m) => m.modelo === 'CobroCuota').map((m) => m.destinoId));
  const propios = (await ctx.tx.cobroCuota.findMany({ where: { cuotaId, eliminado: false }, select: { id: true } }))
    .filter((c) => !mapeados.has(c.id));
  if (propios.length) {
    aviso(ctx, `Cuenta ${f.id}: ya tenía ${propios.length} cobro(s) registrados en Sistema Toro; no se importan los del Backoffice. Revisar el saldo.`);
  } else {
    for (const c of cobros) {
      await sincronizar(ctx, {
        tabla: 'eventos', id: c.eventoId, modelo: 'CobroCuota', delegate: 'cobroCuota', etiqueta: `Cobro Q${c.monto.toFixed(2)} · ${etiqueta}`,
        datos: { cuotaId, monto: c.monto, fecha: c.fecha, forma: c.forma, referencia: c.referencia, registradoPor: T.IMPORTADOR },
      });
    }
    // Un cobro que ya no está en el historial del Backoffice deja de contar
    const vigentes = new Set(cobros.map((c) => String(c.eventoId)));
    const deEstaCuota = new Set((await ctx.tx.cobroCuota.findMany({ where: { cuotaId }, select: { id: true } })).map((c) => c.id));
    for (const m of [...ctx.mapas.values()]) {
      if (m.origenTabla === 'eventos' && deEstaCuota.has(m.destinoId) && !vigentes.has(m.origenId)) {
        await retirar(ctx, { tabla: 'eventos', id: m.origenId, delegate: 'cobroCuota', etiqueta: `Cobro que ya no está en el Backoffice · ${etiqueta}` });
      }
    }
    if (ajuste) {
      aviso(ctx, `Cuenta ${f.id}: los cobros del historial no suman lo cobrado; se agregó un ajuste de Q${ajuste.monto.toFixed(2)} («No registrada»).`);
      await sincronizar(ctx, {
        tabla: 'cxc-ajuste', id: f.id, modelo: 'CobroCuota', delegate: 'cobroCuota', etiqueta: `Ajuste de cobro · ${etiqueta}`,
        datos: { cuotaId, monto: ajuste.monto, fecha: ajuste.fecha, forma: 'No registrada', referencia: 'Ajuste de importación: cobrado en el Backoffice sin detalle en el historial', registradoPor: T.IMPORTADOR },
      });
    } else {
      await retirar(ctx, { tabla: 'cxc-ajuste', id: f.id, delegate: 'cobroCuota', etiqueta: `Ajuste de cobro · ${etiqueta}` });
    }
    if (exceso > 0) aviso(ctx, `Cuenta ${f.id}: el historial trae Q${exceso.toFixed(2)} de cobros por encima de lo cobrado; se recortaron.`);
  }
  // Estado y fecha de pago derivados de los cobros activos (como registrarCobro)
  const cuota = await ctx.tx.cuotaPago.findFirst({
    where: { id: cuotaId }, include: { cobros: { where: { eliminado: false }, orderBy: { fecha: 'asc' } } },
  });
  const saldada = Number(cuota.monto) > 0 && r2(Number(cuota.monto) - cobradoDe(cuota.cobros)) <= 0;
  const fechaPago = saldada ? cuota.cobros[cuota.cobros.length - 1]?.fecha ?? cuota.fechaPago ?? cuota.fechaEmision : null;
  const estado = saldada ? 'PAGADA' : 'PENDIENTE';
  if (cuota.estado !== estado || (cuota.fechaPago?.getTime() ?? null) !== (fechaPago?.getTime() ?? null)) {
    await ctx.tx.cuotaPago.update({ where: { id: cuotaId }, data: { estado, fechaPago } });
    contar(ctx, 'cxc-estado', 'actualizar', `Cuenta N.º ${f.id} → ${estado === 'PAGADA' ? 'cobrada' : 'pendiente'}`);
  }
}

/** Etapas de recordatorio ya preparadas (`rem`) → ledger, para que la secuencia no las repita. */
async function importarLedger(ctx, f, cuotaId) {
  const etapas = (Array.isArray(f.rem) ? f.rem : []).map(Number).filter((e) => ETAPAS.includes(e));
  if (!etapas.length) return;
  const { count } = await ctx.tx.automatizacionEjecucion.createMany({
    data: etapas.map((e) => ({ reglaKey: REGLA_RECORDATORIO, entidadId: String(cuotaId), periodo: periodoEtapa(e), status: 'SUCCESS' })),
    skipDuplicates: true,
  });
  if (count) contar(ctx, 'recordatorios', 'crear', `Cuenta N.º ${f.id}: ${count} etapa(s) de recordatorio ya preparadas`);
}

async function importarCuentasPagar(ctx) {
  const fijos = new Map(ctx.t.fijos.map((f) => [f.id, f]));
  for (const g of ctx.t.cxp) {
    const colaboradorId = destino(ctx, 'proveedores', g.prov);
    if (g.prov && !colaboradorId) aviso(ctx, `Gasto ${g.id}: su proveedor ${g.prov} no se importó.`);
    const gastoFijoId = g.fijo ? destino(ctx, 'fijos', g.fijo) : null;
    if (g.proyecto) aviso(ctx, `Gasto ${g.id}: el proyecto ${g.proyecto} del Backoffice no existe en Sistema Toro; queda sin proyecto.`);
    const datos = T.mapGasto(g, { colaboradorId, gastoFijoId, fijo: fijos.get(g.fijo) || null, tipoCambio: ctx.tipoCambio, eventos: ctx.t.eventos });
    if (Number(g.pagado) > 0 && datos.estadoPago !== 'PAGADA') aviso(ctx, `Gasto ${g.id}: tiene un pago parcial en el Backoffice; Sistema Toro no maneja pagos parciales de gastos.`);
    await sincronizar(ctx, {
      tabla: 'cxp', id: g.id, modelo: 'Costo', delegate: 'costo', datos, etiqueta: `Gasto ${g.id} · ${datos.descripcion}`,
      crearCon: { empresaId: ctx.empresaId },
      // La cuenta del mes de un fijo que Sistema Toro ya generó
      buscar: gastoFijoId && datos.mes ? () => ctx.tx.costo.findFirst({ where: { gastoFijoId, mes: datos.mes, ...conPapelera } }) : null,
    });
  }
}

async function importarMensajes(ctx) {
  for (const m of ctx.t.mensajes) {
    const { tabla, entidadTipo } = T.destinoDeMensaje(m);
    const entidadId = destino(ctx, tabla, m.ref);
    if (!entidadId) { aviso(ctx, `Mensaje ${m.id}: lo que menciona (${m.ref}) no se importó; se omite.`); contar(ctx, 'mensajes', 'omitir', `Mensaje ${m.id}`); continue; }
    let clienteId = null;
    if (entidadTipo === 'CLIENTE') clienteId = entidadId;
    if (entidadTipo === 'FACTURA') clienteId = destino(ctx, 'clientes', ctx.t.cxc.find((f) => String(f.id) === String(m.ref))?.cliente);
    const datos = T.mapMensaje(m, { entidadTipo, entidadId, clienteId });
    await sincronizar(ctx, {
      tabla: 'mensajes', id: m.id, modelo: 'MensajePreparado', delegate: 'mensajePreparado', datos,
      etiqueta: `Mensaje ${m.id} (${datos.tipo.toLowerCase()} para ${datos.para})`,
    });
  }
}

async function importarReglas(ctx) {
  for (const r of ctx.t.reglas) {
    const reglaKey = T.REGLAS[r.id];
    if (!reglaKey) { aviso(ctx, `Regla ${r.id} (${r.n}) del Backoffice sin equivalente; se ignora.`); continue; }
    const activa = !!r.on;
    await sincronizarValor(ctx, {
      tabla: 'reglas', id: r.id, modelo: 'Automatizacion', valor: { activa }, etiqueta: `Automatización ${reglaKey}`,
      escribir: async () => {
        const fila = await ctx.tx.automatizacion.findFirst({ where: { reglaKey, empresaId: null } });
        // Sin fila = activa (default-active): solo se escribe si hay que apagarla o reencenderla
        if (!fila && activa) return 'activa (sin cambio)';
        if (fila) await ctx.tx.automatizacion.update({ where: { id: fila.id }, data: { activa } });
        else await ctx.tx.automatizacion.create({ data: { reglaKey, empresaId: null, activa } });
        return activa ? 'activa' : 'apagada';
      },
    });
  }
}

async function importarHistorial(ctx) {
  const contenido = {
    exportado: ctx.ahoraReal.toISOString(),
    nota: 'Historial del TORO Backoffice (D14): bitácora por usuario, registro del piloto automático y eventos de cuentas.',
    bitacora: ctx.t.bitacora, autolog: ctx.t.autolog, eventos: ctx.t.eventos,
  };
  const h = T.huella({ bitacora: ctx.t.bitacora, autolog: ctx.t.autolog, eventos: ctx.t.eventos });
  ctx.historial = { contenido, huella: h };
  if (!ctx.r2) {
    aviso(ctx, 'Sin R2 configurado: el historial (bitácora, piloto y eventos) se guarda junto al reporte, no en R2.');
    return;
  }
  const clave = `importacion/backoffice/historial-${h.slice(0, 16)}.json`;
  await sincronizarValor(ctx, {
    tabla: 'archivo', id: 'historial', modelo: 'R2', valor: { h }, etiqueta: 'Historial archivado en R2',
    escribir: async () => {
      if (ctx.aplicar) await ctx.subirArchivo({ buffer: Buffer.from(JSON.stringify(contenido, null, 1)), contentType: 'application/json', clave });
      return clave;
    },
  });
}

function pendientesManuales(ctx, usuarios) {
  for (const u of usuarios) {
    if (!u.activo) continue;
    const rol = T.ROLES[String(u.rol).toLowerCase()] || 'LECTOR';
    ctx.reporte.pendientes.push(`Invitar a ${u.nombre} (usuario «${u.usuario}» del Backoffice) como ${rol} desde Configuración → Usuarios: el Backoffice no guarda su correo y las contraseñas no se migran.`);
  }
  for (const t of SIN_DESTINO) {
    if (ctx.t[t]?.length) ctx.reporte.pendientes.push(`${ctx.t[t].length} fila(s) de «${t}» no se importan (sin destino definido): revisar a mano.`);
  }
}

/**
 * Corre la importación. `fuente` = salida de leerFuente(). Devuelve el reporte
 * (con la verificación) y, sin R2, el historial para guardarlo junto al reporte.
 */
export async function importarBackoffice(db, fuente, { aplicar = false, ahora, ahoraReal = new Date(), vinculos = {}, rutaLogos = null, manifiesto = null, deps = {} } = {}) {
  const reporte = nuevoReporte(aplicar);
  const ctx = {
    t: fuente.tablas, aplicar, ahora, ahoraReal, vinculos, rutaLogos, reporte,
    empresaId: deps.empresaId ?? await idEmpresaUnica(),
    r2: deps.r2 ?? r2Disponible(),
    subirArchivo: deps.subirArchivo ?? subirArchivo,
    mapas: new Map(),
  };
  try {
    await db.$transaction(async (tx) => {
      ctx.tx = tx;
      for (const m of await tx.mapeoImportacion.findMany()) ctx.mapas.set(`${m.origenTabla}:${m.origenId}`, m);
      await importarConfig(ctx);
      await importarBanco(ctx);
      await importarClientes(ctx);
      await importarProveedores(ctx);
      await importarFijos(ctx);
      await importarFees(ctx);
      await importarCuentasCobrar(ctx);
      await importarCuentasPagar(ctx);
      await importarMensajes(ctx);
      await importarReglas(ctx);
      await importarHistorial(ctx);
      pendientesManuales(ctx, fuente.usuarios || []);
      reporte.verificacion = await (deps.verificar ?? verificar)(tx, { fuente, mapas: ctx.mapas, ahora, manifiesto, tipoCambio: ctx.tipoCambio });
      if (!aplicar) throw SIMULACRO;
      if (!reporte.verificacion.ok || reporte.errores.length) throw RECHAZADA;
    }, { timeout: 10 * 60 * 1000, maxWait: 30 * 1000 });
  } catch (e) {
    // Lo ya subido a R2 (logos, historial) queda huérfano pero es inocuo: su clave sale
    // del contenido y la próxima corrida lo reutiliza.
    if (e === RECHAZADA) reporte.rechazada = true;
    else if (e !== SIMULACRO) throw e;
  }
  reporte.confirmada = aplicar && !reporte.rechazada;
  reporte.totalCambios = reporte.cambios.length;
  return { reporte, historial: ctx.r2 ? null : ctx.historial?.contenido ?? null };
}
