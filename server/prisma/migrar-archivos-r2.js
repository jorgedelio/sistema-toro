// Migra los archivos heredados que están como data URL base64 en la BD a Cloudflare R2.
// Tras subir cada uno, reemplaza el campo por la clave del objeto en R2.
// Idempotente: solo toca filas cuyo valor empieza con "data:". Si R2 no está
// configurado, no hace nada (la app sigue sirviendo los base64 existentes).
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { r2Disponible, subirArchivo } from '../src/services/storage.js';

const prisma = new PrismaClient();

const EXT = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' };

async function migrarCampo(cuota, campo, seccion) {
  const valor = cuota[campo];
  if (!valor || !valor.startsWith('data:')) return false;
  const m = /^data:(.+?);base64,(.*)$/s.exec(valor);
  if (!m) return false;
  const contentType = m[1];
  const buffer = Buffer.from(m[2], 'base64');
  const ext = EXT[contentType] || 'bin';
  const clave = `facturas/${cuota.id}/${seccion}-${Date.now()}.${ext}`;
  await subirArchivo({ buffer, contentType, clave });
  await prisma.cuotaPago.update({ where: { id: cuota.id }, data: { [campo]: clave } });
  console.log(`  ✓ cuota ${cuota.id} ${seccion} → ${clave} (${(buffer.length / 1024).toFixed(0)} KB)`);
  return true;
}

async function main() {
  if (!r2Disponible()) {
    console.log('R2 no está configurado (faltan variables R2_*). No hay nada que migrar.');
    return;
  }
  const cuotas = await prisma.cuotaPago.findMany({
    where: {
      OR: [{ archivoFactura: { startsWith: 'data:' } }, { archivoComprobante: { startsWith: 'data:' } }],
    },
    select: { id: true, archivoFactura: true, archivoComprobante: true },
  });
  console.log(`Archivos base64 por migrar: ${cuotas.length} cuota(s).`);
  let migrados = 0;
  for (const c of cuotas) {
    if (await migrarCampo(c, 'archivoFactura', 'archivo')) migrados++;
    if (await migrarCampo(c, 'archivoComprobante', 'comprobante')) migrados++;
  }
  console.log(`Migración completada: ${migrados} archivo(s) subido(s) a R2.`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
