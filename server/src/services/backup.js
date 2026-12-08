import pg from 'pg';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { prisma } from '../db.js';

const DIA = 24 * 60 * 60 * 1000;

// Fecha/hora en zona horaria de Guatemala (UTC-6).
const ahoraGuatemala = () => new Date(Date.now() - 6 * 60 * 60 * 1000);
const fechaGuatemala = () => ahoraGuatemala().toISOString().slice(0, 10); // YYYY-MM-DD
const fechaHoraGuatemala = () => ahoraGuatemala().toISOString().slice(0, 16).replace('T', ' '); // YYYY-MM-DD HH:MM

// Escapa un valor para una sentencia SQL INSERT.
function escapar(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  if (typeof v === 'bigint') return v.toString();
  if (v instanceof Date) return `'${v.toISOString()}'`;
  if (Buffer.isBuffer(v)) return `'\\x${v.toString('hex')}'`;
  if (typeof v === 'object') return `'${JSON.stringify(v).replace(/'/g, "''")}'`; // json/array
  return `'${String(v).replace(/'/g, "''")}'`;
}

// Genera un backup SQL de los datos (vía la librería pg) y lo sube a R2.
// Mantiene el nombre verificarBackup() por compatibilidad.
export async function verificarBackup() {
  const fecha = fechaGuatemala();
  const archivo = `backup-${fecha}.sql`;
  let resultado = { ok: false, ultimoBackup: null, horasDesdeUltimoBackup: null, mensaje: 'Backup no ejecutado.' };
  let cliente;

  try {
    cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await cliente.connect();

    // 1) Lista de tablas del esquema public
    const { rows: tablas } = await cliente.query(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    );

    const partes = [
      '-- Backup Sistema Delio',
      `-- Fecha: ${fechaHoraGuatemala()} (Guatemala UTC-6)`,
      '-- Generado por: sistema-delio backup service',
      '',
      "SET client_encoding = 'UTF8';",
      '',
    ];

    // 2) Por cada tabla, generar su bloque de inserción
    for (const { tablename } of tablas) {
      const { rows } = await cliente.query(`SELECT * FROM "${tablename}"`);
      if (rows.length === 0) {
        partes.push(`-- ${tablename}: sin datos`, '');
        continue;
      }
      const cols = Object.keys(rows[0]);
      const colsSQL = cols.map((c) => `"${c}"`).join(',');
      const valores = rows.map((fila) => `(${cols.map((c) => escapar(fila[c])).join(',')})`).join(',');
      partes.push(`-- ${tablename}`, `DELETE FROM "${tablename}";`, `INSERT INTO "${tablename}" (${colsSQL}) VALUES ${valores};`, '');
    }

    const sql = partes.join('\n');
    const buffer = Buffer.from(sql, 'utf8');

    // 3) Subir a R2
    const s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    });
    await s3.send(new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: `backups/${archivo}`,
      Body: buffer,
      ContentType: 'application/sql',
    }));

    const mb = Math.round((buffer.length / (1024 * 1024)) * 100) / 100;
    resultado = {
      ok: true,
      ultimoBackup: new Date(),
      horasDesdeUltimoBackup: 0,
      mensaje: `Backup exitoso: ${archivo} (${mb.toFixed(2)} MB)`,
    };
  } catch (e) {
    resultado = { ok: false, ultimoBackup: null, horasDesdeUltimoBackup: null, mensaje: `Error en el backup: ${e.message}` };
  } finally {
    if (cliente) await cliente.end().catch(() => {});
  }

  // Registrar el resultado y purgar registros > 90 días (nunca crashea)
  try {
    const registro = await prisma.registroBackup.create({ data: resultado });
    await prisma.registroBackup.deleteMany({ where: { fecha: { lt: new Date(Date.now() - 90 * DIA) } } }).catch(() => {});
    return registro;
  } catch (e) {
    console.error('[backup] no se pudo registrar el resultado:', e.message);
    return resultado;
  }
}
