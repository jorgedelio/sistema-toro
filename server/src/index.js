import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { requiereAuth, requiereEscritura } from './middleware/auth.js';
import { permisosGranulares } from './permisos/middleware.js';
import { guardMcp } from './mcp/auth.js';
import { crearHandlerMcp } from './mcp/transporte.js';
import { METODOS_MCP } from './mcp/servidor.js';
import './mcp/tools/index.js'; // registra las tools del MCP
import { manejarErrores } from './middleware/errores.js';
import { avisarSiHayVariasEmpresas } from './services/empresa.js';
import { generarCuotasRecurrentes } from './services/recurrentes.js';
import authRouter from './routes/auth.js';
import clientesRouter from './routes/clientes.js';
import colaboradoresRouter from './routes/colaboradores.js';
import proyectosRouter from './routes/proyectos.js';
import cuotasRouter from './routes/cuotas.js';
import cobranzaRouter from './routes/cobranza.js';
import mensajesRouter from './routes/mensajes.js';
import pendientesRouter from './routes/pendientes.js';
import feesRouter from './routes/fees.js';
import gastosFijosRouter from './routes/gastos-fijos.js';
import bancosRouter from './routes/bancos.js';
import tarjetaRouter from './routes/tarjeta.js';
import facturasRouter from './routes/facturas.js';
import costosRouter from './routes/costos.js';
import oportunidadesRouter from './routes/oportunidades.js';
import cotizacionesRouter from './routes/cotizaciones.js';
import produccionRouter from './routes/produccion.js';
import reportesRouter from './routes/reportes.js';
import inicioRouter from './routes/inicio.js';
import tableroRouter from './routes/tablero.js';
import presupuestoRouter from './routes/presupuesto.js';
import calendarioFiscalRouter from './routes/calendario-fiscal.js';
import ingresosRouter from './routes/ingresos.js';
import alertasRouter from './routes/alertas.js';
import plantillasRouter from './routes/plantillas.js';
import usuariosRouter from './routes/usuarios.js';
import iaRouter from './routes/ia.js';
import configRouter from './routes/config.js';
import papeleraRouter from './routes/papelera.js';
import pautasRouter from './routes/pautas.js';
import campaniasRouter from './routes/campanias.js';
import buscarRouter from './routes/buscar.js';
import notasRouter from './routes/notas.js';
import sistemaRouter from './routes/sistema.js';
import logsRouter from './routes/logs.js';
import contactosRouter from './routes/contactos.js';
import automatizacionesRouter from './routes/automatizaciones.js';
import { iniciarScheduler } from './automatizaciones/scheduler.js';

const app = express();

// Orígenes permitidos: producción (dominio propio + el de Cloudflare Pages) y
// desarrollo local. Se pueden agregar más con la variable CORS_ORIGINS (lista
// separada por comas) sin tocar código.
const ORIGENES_PERMITIDOS = [
  'https://dash.torocontentfactory.com',
  'https://sistema-toro.pages.dev',
  'http://localhost:5173',
  ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim()) : []),
];
app.use(cors({
  origin(origen, cb) {
    // Sin cabecera Origin (curl, health checks, server-to-server): permitir
    if (!origen || ORIGENES_PERMITIDOS.includes(origen)) return cb(null, true);
    cb(new Error(`Origen no permitido por CORS: ${origen}`));
  },
}));
app.use((req, res, next) => {
  const ct = req.headers['content-type'] || '';
  if (ct.startsWith('multipart/form-data')) return next();
  express.json({ limit: '12mb' })(req, res, next);
}); // facturas y comprobantes PDF en base64 (hasta ~5MB c/u)

app.get('/api/salud', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRouter);

// Servidor MCP (BI de solo lectura, JSON-RPC 2.0): FUERA de la cadena de
// sesión de browser (guard de API key propio), pero DENTRO de la capa de
// permisos — el handler resuelve los permisos del usuario del token y activa
// el mismo AsyncLocalStorage que las rutas normales (row/field-level).
app.post('/mcp', guardMcp, crearHandlerMcp(METODOS_MCP));

// Todo lo demás requiere sesión; los roles de solo lectura no pueden escribir.
// permisosGranulares: no-op con PERMISOS_GRANULARES_ENABLED apagado (default);
// con el flag activo aplica las 3 capas (objeto/campo/empresa; la de empresa
// queda inerte con la empresa única). Los checks
// requiereAdmin existentes en rutas siguen corriendo — esta capa es aditiva.
app.use('/api', requiereAuth, requiereEscritura, permisosGranulares);
app.use('/api/clientes', clientesRouter);
app.use('/api/colaboradores', colaboradoresRouter);
app.use('/api/proyectos', proyectosRouter);
app.use('/api/cuotas', cuotasRouter);
app.use('/api/cobranza', cobranzaRouter);
app.use('/api/mensajes', mensajesRouter);
app.use('/api/pendientes', pendientesRouter);
app.use('/api/fees', feesRouter);
app.use('/api/gastos-fijos', gastosFijosRouter);
app.use('/api/bancos', bancosRouter);
app.use('/api/tarjeta', tarjetaRouter);
app.use('/api/facturas', facturasRouter);
app.use('/api/costos', costosRouter);
app.use('/api/oportunidades', oportunidadesRouter);
app.use('/api/cotizaciones', cotizacionesRouter);
app.use('/api/plantillas', plantillasRouter);
app.use('/api/produccion', produccionRouter);
app.use('/api/reportes', reportesRouter);
app.use('/api/inicio', inicioRouter);
app.use('/api/tablero', tableroRouter);
app.use('/api/presupuesto', presupuestoRouter);
app.use('/api/calendario-fiscal', calendarioFiscalRouter);
app.use('/api/ingresos', ingresosRouter);
app.use('/api/alertas', alertasRouter);
app.use('/api/usuarios', usuariosRouter);
app.use('/api/ia', iaRouter);
app.use('/api/config', configRouter);
app.use('/api/papelera', papeleraRouter);
app.use('/api/pautas', pautasRouter);
app.use('/api/campanias', campaniasRouter);
app.use('/api/buscar', buscarRouter);
app.use('/api/notas', notasRouter);
app.use('/api/sistema', sistemaRouter);
app.use('/api/logs', logsRouter);
app.use('/api/contactos', contactosRouter);
app.use('/api/automatizaciones', automatizacionesRouter);

app.use(manejarErrores);

const puerto = process.env.PORT || 4000;
app.listen(puerto, async () => {
  console.log(`API escuchando en http://localhost:${puerto}`);
  // Regenera las cuotas recurrentes hasta el 31 de diciembre del año en curso
  try {
    await generarCuotasRecurrentes();
  } catch (e) {
    console.error('No se pudieron regenerar las cuotas recurrentes al arrancar:', e.message);
  }
  iniciarScheduler();
  avisarSiHayVariasEmpresas().catch((e) => console.error('No se pudo revisar la empresa única:', e.message));
});
