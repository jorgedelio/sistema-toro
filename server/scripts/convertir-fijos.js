// D11 (Fase 3B): convierte los Costo FIJO MENSUAL heredados en gastos fijos,
// para que GastoFijo sea la única fuente de fijos y los reportes no cuenten
// doble. Cada costo convertido pasa a la papelera (restaurable) en la misma
// transacción que crea su gasto fijo. Los ANUAL no se tocan.
//
// Por defecto SOLO MUESTRA el plan; no escribe nada. Revisarlo con Gerencia
// antes de aplicar (en producción: railway run npm run fijos:convertir).
// Uso:  npm run fijos:convertir            → plan
//       npm run fijos:convertir -- --aplicar
import 'dotenv/config';
import { prisma } from '../src/db.js';
import { planConversion } from '../src/services/gastosFijos.js';

const aplicar = process.argv.includes('--aplicar');
const costos = await prisma.costo.findMany({ where: { tipo: 'FIJO', eliminado: false }, orderBy: { id: 'asc' } });
const { convertir, omitidos } = planConversion(costos);
const monto = (m, mon) => `${mon === 'USD' ? '$' : 'Q'}${Number(m).toFixed(2)}`;

console.log(`[fijos:convertir] ${convertir.length} costos fijos mensuales por convertir; ${omitidos.length} se quedan como están`);
for (const { costoId, fijo } of convertir) console.log(`  · N.º ${costoId} ${fijo.nombre} — ${monto(fijo.monto, fijo.moneda)} al mes`);
for (const { costo, motivo } of omitidos) console.log(`  = N.º ${costo.id} ${costo.descripcion} (${motivo}): no se convierte`);

if (!aplicar) {
  console.log('[fijos:convertir] solo plan. Para aplicarlo: npm run fijos:convertir -- --aplicar');
} else {
  for (const { costoId, fijo } of convertir) {
    await prisma.$transaction(async (tx) => {
      await tx.gastoFijo.create({ data: fijo });
      await tx.costo.update({
        where: { id: costoId },
        data: { eliminado: true, fechaEliminacion: new Date(), eliminadoPor: 'convertir-fijos (D11)' },
      });
    });
  }
  console.log(`[fijos:convertir] listo: ${convertir.length} gastos fijos creados. Completa su día de pago en Gastos fijos.`);
}
await prisma.$disconnect();
