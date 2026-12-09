import { Router } from 'express';
import { ah } from '../middleware/errores.js';
import { trayectoriaMensual, kpis, utilidadPorProyecto, impuestosPorPeriodo, aniosDisponibles, composicionIngreso, utilidadProyectosPeriodo, flujoCaja } from '../services/reportes.js';
import { generarCuotasRecurrentes } from '../services/recurrentes.js';
import { generarPDFFlujoCaja } from '../services/pdf.js';
import { obtenerConfig } from '../services/config.js';
import { r2Disponible, descargarArchivo } from '../services/storage.js';
import { empresaUnica } from '../services/empresa.js';

const r = Router();

// Logo de marca según tema (data URL o clave R2) → Buffer para el PDF
async function logoBufferPorTema(tema) {
  const { logoOscuro, logoClaro } = await obtenerConfig();
  const valor = tema === 'oscuro' ? (logoOscuro || logoClaro) : (logoClaro || logoOscuro);
  if (!valor) return null;
  try {
    if (valor.startsWith('data:')) { const m = /^data:.+?;base64,(.*)$/s.exec(valor); return m ? Buffer.from(m[1], 'base64') : null; }
    if (r2Disponible()) { const { body } = await descargarArchivo(valor); const chunks = []; for await (const c of body) chunks.push(c); return Buffer.concat(chunks); }
  } catch { /* sin logo */ }
  return null;
}
const clienteId = (req) => Number(req.query.clienteId) || undefined;

r.get('/kpis', ah(async (req, res) => {
  await generarCuotasRecurrentes();
  res.json(await kpis({
    clienteId: clienteId(req),
    desde: req.query.desde || undefined,
    hasta: req.query.hasta || undefined,
  }));
}));

r.get('/anios', ah(async (req, res) => {
  res.json(await aniosDisponibles());
}));

r.get('/composicion', ah(async (req, res) => {
  res.json(await composicionIngreso({
    clienteId: clienteId(req),
    desde: req.query.desde || undefined,
    hasta: req.query.hasta || undefined,
  }));
}));

r.get('/utilidad-periodo', ah(async (req, res) => {
  res.json(await utilidadProyectosPeriodo({
    clienteId: clienteId(req),
    desde: req.query.desde || undefined,
    hasta: req.query.hasta || undefined,
  }));
}));

r.get('/trayectoria', ah(async (req, res) => {
  const anio = Number(req.query.anio) || new Date().getFullYear();
  res.json(await trayectoriaMensual({ anio, clienteId: clienteId(req) }));
}));

r.get('/flujo-caja', ah(async (req, res) => {
  await generarCuotasRecurrentes();
  const anio = Number(req.query.anio) || new Date().getFullYear();
  res.json(await flujoCaja({ anio }));
}));

r.get('/flujo-caja/pdf', ah(async (req, res) => {
  await generarCuotasRecurrentes();
  const anio = Number(req.query.anio) || new Date().getFullYear();
  const meses = await flujoCaja({ anio });
  const { nombre } = await empresaUnica();
  const tema = req.query.tema === 'oscuro' ? 'oscuro' : 'claro';
  const logoBuffer = await logoBufferPorTema(tema);
  generarPDFFlujoCaja(meses, { tema, logoBuffer, anio, empresaNombre: nombre }, res);
}));

r.get('/utilidad-proyectos', ah(async (req, res) => {
  res.json(await utilidadPorProyecto());
}));

r.get('/impuestos', ah(async (req, res) => {
  const { desde, hasta } = req.query;
  if (!desde || !hasta) return res.status(400).json({ error: 'Indica desde y hasta' });
  res.json(await impuestosPorPeriodo({ desde, hasta }));
}));

export default r;
