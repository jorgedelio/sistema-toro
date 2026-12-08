// Post-deploy: fuerza una corrida de generarCuotasRecurrentes() para alinear
// los vencimientos de las cuotas recurrentes existentes a medianoche de
// Guatemala (UTC-6) — el upsert de la función actualiza fechaVencimiento de
// todas las cuotas vigentes con el nuevo cálculo (ultimoDiaMesGT).
//
// Uso: npm run cuotas:normalizar   (en Railway: railway run npm run cuotas:normalizar)
import 'dotenv/config';
import { prisma } from '../src/db.js';
import { generarCuotasRecurrentes } from '../src/services/recurrentes.js';

const antes = await prisma.cuotaPago.count({ where: { periodo: { not: null } } });
await generarCuotasRecurrentes();
const despues = await prisma.cuotaPago.count({ where: { periodo: { not: null } } });
console.log(`[cuotas:normalizar] listo — cuotas recurrentes: ${antes} → ${despues} (vencimientos realineados a medianoche GT)`);
await prisma.$disconnect();
