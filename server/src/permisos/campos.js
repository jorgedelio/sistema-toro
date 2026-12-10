// Capa 2: field-level financiero. Para usuarios con restriccionFinanciera
// (nunca ADMIN), los campos financieros:
//   - NO salen del server: se eliminan en profundidad del payload de salida
//     (el frontend solo oculta; esta es la línea de defensa real).
//   - NO se pueden escribir: un body que los incluya se RECHAZA con 403,
//     no se ignora en silencio.
//
// Se usa una blacklist PLANA aplicada en profundidad (objetos anidados e
// includes de Prisma incluidos): más simple y fail-closed que mapear campo
// por objeto — cualquier aparición del nombre se considera financiera.
// tipoCambio queda deliberadamente FUERA (la UI lo necesita para mostrar
// conversiones); umbralCaja sí se oculta.

export const CAMPOS_FINANCIEROS = new Set([
  // montos y valores
  'monto', 'valorTotal', 'valorEstimado', 'precioUnitario', 'total', 'presupuesto',
  'tarifa', 'margenObjetivo', 'umbralCaja', 'umbralAprobacion', 'minimoCaja',
  // pauta / marketing
  'ventas', 'comision', 'meta',
  // payloads calculados (utilidad de proyecto, kpis, reportes)
  'utilidad', 'ingreso', 'ingresos', 'iva', 'isr', 'base', 'costosDirectos',
  'utilidadBruta', 'utilidadNeta', 'overhead', 'margen', 'roi', 'cobrado', 'saldo', 'entradas', 'salidas',
  'cajaAcumulada', 'facturacionTotal', 'facturasPorCobrar', 'ingresoAcumulado',
  'ingresosRecurrentes', 'cajaDisponible', 'fijosMensuales', 'mesesColchon',
  // cuentas por pagar (Fase 3A) y gastos fijos (3B)
  'retencionIsr', 'montoOriginal', 'montoGTQ', 'totalMensual',
  // Inicio, Tablero, Presupuesto, Calendario fiscal e Ingresos por cliente (Fase 5)
  'frase', 'porCobrar', 'vencido', 'cobradoMes', 'ingresoMensual', 'ingresoPorArrancar', 'saldoBancos',
  'porPagar', 'feesNetos', 'unicasNetas', 'fijosMes', 'totalFijosMes', 'resultado', 'debito', 'credito',
  'montoEstimado', 'mensualHoy', 'mensualPorArrancar', 'mensualPausado', 'reembolsoPauta', 'cuotasUnicas', 'peso',
]);

/** Elimina en profundidad los campos financieros de un payload de salida. */
export function limpiarFinanciero(valor) {
  if (Array.isArray(valor)) return valor.map(limpiarFinanciero);
  if (valor && typeof valor === 'object' && !(valor instanceof Date)) {
    const limpio = {};
    for (const [k, v] of Object.entries(valor)) {
      if (CAMPOS_FINANCIEROS.has(k)) continue;
      limpio[k] = limpiarFinanciero(v);
    }
    return limpio;
  }
  return valor;
}

/** Junta las claves (en profundidad) de un body que caen en la blacklist. */
export function camposProtegidosEn(valor, encontrados = new Set()) {
  if (Array.isArray(valor)) { valor.forEach((v) => camposProtegidosEn(v, encontrados)); return encontrados; }
  if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      if (CAMPOS_FINANCIEROS.has(k)) encontrados.add(k);
      camposProtegidosEn(v, encontrados);
    }
  }
  return encontrados;
}

/** Rechaza escrituras que incluyan campos protegidos (403 explícito, no silencio). */
export function rechazarEscrituraProtegida(req) {
  if (!req.permisos.restriccionFinanciera) return { ok: true };
  if (req.method === 'GET' || req.method === 'HEAD') return { ok: true };
  const protegidos = [...camposProtegidosEn(req.body || {})];
  if (protegidos.length) {
    return { ok: false, error: `Tu acceso no permite escribir campos financieros: ${protegidos.join(', ')}` };
  }
  return { ok: true };
}

/** Envuelve res.json para limpiar el payload de salida del usuario restringido. */
export function limpiarRespuesta(req, res) {
  if (!req.permisos.restriccionFinanciera) return;
  const original = res.json.bind(res);
  res.json = (payload) => original(limpiarFinanciero(payload));
}
