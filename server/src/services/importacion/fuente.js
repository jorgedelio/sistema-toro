// Lectura del TORO Backoffice para la importación (Fase 6). Abre toro.db en
// SOLO LECTURA (node:sqlite, readOnly) y lo devuelve como objetos planos; no
// escribe nada en el origen. Acepta la carpeta de la exportación (busca
// base-de-datos/respaldo-original/toro.db, MANIFIESTO.txt y los logos) o la
// ruta directa a un toro.db.
//
// El respaldo nativo trae hashes, el token de sesión y el número de cuenta:
// `usuarios` se lee sin hash/sal y `sesiones` no se lee. El número de cuenta
// solo viaja dentro de `cfg` hasta la CuentaBancaria; nunca se imprime.
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

// node:sqlite (Node ≥ 22.5) solo existe con prefijo y Vite no lo reconoce como
// módulo nativo: se carga con require y al usarlo, para que importar este
// archivo no falle en el Node del server. El script corre en la máquina local.
function DatabaseSync(...args) {
  let mod;
  try { mod = createRequire(import.meta.url)('node:sqlite'); } catch {
    throw new Error(`Leer el Backoffice necesita Node 22.5 o más nuevo (este es ${process.version}).`);
  }
  return new mod.DatabaseSync(...args);
}

/** Tablas que se leen completas (las vacías también, para los conteos). */
export const TABLAS = [
  'clientes', 'proveedores', 'proyectos', 'cotizaciones', 'recurrentes', 'cxc', 'cxp',
  'cuentas', 'movs', 'fijos', 'reglas', 'alertas', 'mensajes', 'cfg', 'eventos',
  'bitacora', 'autolog', 'tarjeta',
];
// Columnas JSON del Backoffice (app.py: «:j»)
const JSON_COLS = { clientes: ['contenido'], cxc: ['rem'], fijos: ['dias'] };

/** Resuelve las rutas a partir de la carpeta de la exportación o de un .db. */
export function rutasFuente(origen) {
  const abs = path.resolve(origen);
  if (!existsSync(abs)) throw new Error(`No existe el origen: ${abs}`);
  if (statSync(abs).isFile()) {
    return { db: abs, manifiesto: null, logos: null, raiz: path.dirname(abs) };
  }
  const db = path.join(abs, 'base-de-datos', 'respaldo-original', 'toro.db');
  if (!existsSync(db)) throw new Error(`No encontré base-de-datos/respaldo-original/toro.db en ${abs}`);
  const manifiesto = path.join(abs, 'MANIFIESTO.txt');
  const logos = path.join(abs, 'base-de-datos', 'archivos-adjuntos', 'logos');
  return {
    db, raiz: abs,
    manifiesto: existsSync(manifiesto) ? manifiesto : null,
    logos: existsSync(logos) ? logos : null,
  };
}

function parsear(tabla, fila) {
  for (const c of JSON_COLS[tabla] || []) {
    try { fila[c] = JSON.parse(fila[c] || '[]'); } catch { fila[c] = []; }
  }
  return fila;
}

/**
 * Lee el Backoffice. Devuelve `{ tablas: { clientes: [...], ... }, conteos,
 * usuarios }`; `usuarios` sin hash ni sal.
 */
export function leerFuente(rutaDb) {
  const db = DatabaseSync(rutaDb, { readOnly: true });
  try {
    const existentes = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
    const tablas = {};
    const conteos = {};
    for (const t of TABLAS) {
      if (!existentes.has(t)) { tablas[t] = []; conteos[t] = 0; continue; }
      tablas[t] = db.prepare(`SELECT * FROM "${t}"`).all().map((f) => parsear(t, { ...f }));
      conteos[t] = tablas[t].length;
    }
    const usuarios = existentes.has('usuarios')
      ? db.prepare('SELECT id, usuario, nombre, rol, activo, creado FROM usuarios').all().map((f) => ({ ...f }))
      : [];
    conteos.usuarios = usuarios.length;
    conteos.sesiones = existentes.has('sesiones') ? db.prepare('SELECT COUNT(*) AS n FROM sesiones').get().n : 0;
    return { tablas, conteos, usuarios };
  } finally {
    db.close();
  }
}

/** Conteos de «FILAS POR TABLA» del MANIFIESTO.txt de la exportación. */
export function leerManifiesto(texto) {
  const conteos = {};
  let dentro = false;
  for (const linea of String(texto).split(/\r?\n/)) {
    if (/^FILAS POR TABLA/.test(linea)) { dentro = true; continue; }
    if (!dentro) continue;
    const m = linea.match(/^\s+([a-z_]+)\s+(\d+)\s*$/);
    if (m) { if (m[1] !== 'total') conteos[m[1]] = Number(m[2]); continue; }
    if (/^\s+TOTAL\s/.test(linea)) continue;
    if (linea.trim() === '' && Object.keys(conteos).length) break;
  }
  return conteos;
}

export const leerArchivoManifiesto = (ruta) => (ruta ? leerManifiesto(readFileSync(ruta, 'utf8')) : null);
