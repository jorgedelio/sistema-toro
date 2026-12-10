import { prisma } from '../db.js';
import { ultimoDiaMesGT } from '../automatizaciones/types.js';
import { cicloFinancieroHabilitado } from '../automatizaciones/flags.js';

const pad = (n) => String(n).padStart(2, '0');

const MESES_ES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const DIA = 24 * 60 * 60 * 1000;

function* mesesEntre(inicio, fin) {
  const d = new Date(inicio.getFullYear(), inicio.getMonth(), 1);
  const limite = new Date(fin.getFullYear(), fin.getMonth(), 1);
  while (d <= limite) {
    yield { anio: d.getFullYear(), mes: d.getMonth() };
    d.setMonth(d.getMonth() + 1);
  }
}

// Para cada proyecto RECURRENTE activo genera (idempotente) una cuota mensual
// por el valor del proyecto, desde su fechaInicio hasta el 31 de diciembre del año
// en curso (o hasta fechaFin si cae antes). La unicidad por (proyectoId, periodo)
// evita duplicados. Ej.: proyecto que inicia en jun 2026 sin fin → 7 cuotas (jun–dic).
//
// D1 (Fase 2D): con FINANZAS_CICLO_ENABLED encendido no hace nada: los fees
// los genera mes a mes la regla fee-recurrente (services/fees.js).
//
// Fase 6: los fees importados del TORO Backoffice NO se pregeneran. Siguen su
// semántica (una cuenta por mes, en su fecha): mientras el Backoffice opere en
// paralelo (D18) sus cuentas llegan con el re-import; tras el corte las genera
// fee-recurrente. Pregenerarlos duplicaría el ingreso.
export async function generarCuotasRecurrentes() {
  if (cicloFinancieroHabilitado()) return;
  const importados = (await prisma.mapeoImportacion.findMany({
    where: { origenTabla: 'recurrentes', destinoId: { not: null } }, select: { destinoId: true },
  })).map((m) => m.destinoId);
  const recurrentes = await prisma.proyecto.findMany({
    where: { tipo: 'RECURRENTE', estado: 'ACTIVO', ...(importados.length ? { id: { notIn: importados } } : {}) },
    include: { cliente: { select: { preferenciaFactura: true } } },
  });
  const horizonte = new Date(new Date().getFullYear(), 11, 31); // 31 dic del año actual

  for (const p of recurrentes) {
    const inicio = new Date(p.fechaInicio);
    const fin = p.fechaFin && new Date(p.fechaFin) < horizonte ? new Date(p.fechaFin) : horizonte;
    for (const { anio, mes } of mesesEntre(inicio, fin)) {
      const periodo = `${anio}-${pad(mes + 1)}`;
      const descripcion = `Mensualidad ${MESES_ES[mes]} ${anio}`;
      // Vence el último día REAL del mes como medianoche de Guatemala (UTC-6):
      // antes se construía en hora del server (UTC en Railway), lo que corría el
      // día un -1 al mostrarse en zona GT. El envío se programa 5 días antes.
      const vencimiento = ultimoDiaMesGT(anio, mes);
      const fechaEnvio = new Date(vencimiento.getTime() - 5 * DIA);
      await prisma.cuotaPago.upsert({
        where: { proyectoId_periodo: { proyectoId: p.id, periodo } },
        // Al regenerar solo se corrigen descripción y vencimiento; fechaEnvio se calcula
        // únicamente al crear, para no sobreescribir ediciones manuales posteriores
        update: { descripcion, fechaVencimiento: vencimiento },
        create: {
          proyectoId: p.id,
          numero: 0,
          descripcion,
          monto: p.valorTotal,
          moneda: p.moneda,
          fechaVencimiento: vencimiento,
          fechaEnvio,
          fechaEmision: fechaEnvio,
          origen: 'FEE_RECURRENTE',
          // Cliente «No» ⇒ la cuenta nace sin factura (Backoffice).
          sinFactura: p.cliente?.preferenciaFactura === 'NO',
          periodo,
        },
      });
    }
  }
}
