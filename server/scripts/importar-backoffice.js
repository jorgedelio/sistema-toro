// Fase 6: importa el TORO Backoffice a Sistema Toro.
//
// Por defecto es un SIMULACRO: corre la importación completa y la verificación
// dentro de una transacción y la deshace. Con --aplicar la deja escrita. Es
// idempotente: la segunda corrida debe dar «0 cambios».
//
// Uso (desde server/):
//   npm run importar:backoffice -- --origen ~/toro-backoffice-export/export-torito-AAAA-MM-DD
//   npm run importar:backoffice -- --origen … --aplicar
//   … --vincular recurrentes:R-1=45   (usar el proyecto 45 de Sistema Toro para el fee R-1)
//   … --reporte <carpeta>            (por defecto, junto a la exportación)
//
// Orden (plan §6, Fase 6): base desechable → staging → producción con respaldo
// previo verificado. El origen y el reporte deben quedar FUERA del repo: traen
// datos de clientes. El número de cuenta nunca se imprime.
import 'dotenv/config';
import { mkdirSync, writeFileSync, realpathSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prisma } from '../src/db.js';
import { ahoraGT } from '../src/automatizaciones/types.js';
import { rutasFuente, leerFuente, leerArchivoManifiesto } from '../src/services/importacion/fuente.js';
import { importarBackoffice } from '../src/services/importacion/importar.js';
import { textoReporte } from '../src/services/importacion/reporte.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function argumentos(argv) {
  const a = { aplicar: false, vinculos: {} };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === '--aplicar') a.aplicar = true;
    else if (x === '--origen') a.origen = argv[++i];
    else if (x === '--reporte') a.reporte = argv[++i];
    else if (x === '--vincular') {
      const m = String(argv[++i] || '').match(/^([a-z-]+:[^=]+)=(\d+)$/);
      if (!m) throw new Error('--vincular espera tabla:id=N (p. ej. recurrentes:R-1=45)');
      a.vinculos[m[1]] = Number(m[2]);
    } else throw new Error(`Argumento desconocido: ${x}`);
  }
  if (!a.origen) throw new Error('Falta --origen <carpeta de la exportación o toro.db>');
  return a;
}

const real = (p) => (existsSync(p) ? realpathSync(p) : path.resolve(p));
function fueraDelRepo(ruta, que) {
  const r = real(ruta);
  if (r === REPO || r.startsWith(REPO + path.sep)) throw new Error(`${que} está dentro del repo (${r}): debe quedar fuera, trae datos de clientes.`);
}

const a = argumentos(process.argv.slice(2));
const rutas = rutasFuente(a.origen);
fueraDelRepo(rutas.db, 'El origen');
const dirReporte = path.resolve(a.reporte || path.join(rutas.raiz, '..', 'importacion-reportes'));
fueraDelRepo(dirReporte, 'La carpeta del reporte');

const fuente = leerFuente(rutas.db);
const manifiesto = leerArchivoManifiesto(rutas.manifiesto);
console.log(`[importar] ${a.aplicar ? 'IMPORTACIÓN REAL' : 'simulacro (no escribe nada)'} desde ${rutas.raiz}`);

let salida = 0;
try {
  const { reporte, historial } = await importarBackoffice(prisma, fuente, {
    aplicar: a.aplicar, ahora: ahoraGT(), vinculos: a.vinculos, rutaLogos: rutas.logos, manifiesto,
  });
  mkdirSync(dirReporte, { recursive: true });
  const sello = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 23);
  const base = path.join(dirReporte, `importacion-${reporte.modo}-${sello}`);
  writeFileSync(`${base}.txt`, textoReporte(reporte));
  writeFileSync(`${base}.json`, JSON.stringify(reporte, null, 1));
  if (historial) writeFileSync(`${base}-historial.json`, JSON.stringify(historial, null, 1));

  for (const [tabla, e] of Object.entries(reporte.entidades)) {
    const partes = Object.entries(e).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`);
    console.log(`  ${tabla.padEnd(14)} ${partes.join(' · ')}`);
  }
  const v = reporte.verificacion;
  console.log(`[importar] ${reporte.totalCambios} cambios · ${reporte.avisos.length} avisos · ${reporte.errores.length} errores · ${reporte.pendientes.length} pendientes a mano`);
  console.log(`[importar] verificación: ${v.ok ? 'todo cuadra' : `${v.fallidos} diferencia(s)`} (${v.checks.length} comprobaciones)`);
  for (const c of v.checks.filter((x) => !x.ok)) console.log(`  ✗ ${c.nombre}: Backoffice ${c.backoffice} · Sistema Toro ${c.sistema}${c.detalle ? ` (${c.detalle})` : ''}`);
  console.log(`[importar] reporte: ${base}.txt`);
  if (!a.aplicar) console.log('[importar] simulacro: no se escribió nada. Para importar: agrega --aplicar');
  else if (reporte.rechazada) console.log('[importar] RECHAZADA: la verificación no cuadró o hubo errores; se deshizo todo y no se escribió nada.');
  else console.log('[importar] importación confirmada.');
  if (!v.ok || reporte.errores.length) salida = 1;
} catch (e) {
  console.error(`[importar] falló, no se escribió nada: ${e.message}`);
  salida = 1;
} finally {
  await prisma.$disconnect();
}
process.exit(salida);
