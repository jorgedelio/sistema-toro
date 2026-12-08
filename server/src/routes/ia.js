import { Router } from 'express';
import { ah } from '../middleware/errores.js';
import { iaDisponible, generarCotizacionIA, responderBI, sugerirProspeccion, clientesDormidos } from '../services/claude.js';

const r = Router();

const SIN_CLAVE = 'Los agentes de IA requieren configurar ANTHROPIC_API_KEY en server/.env. El resto del sistema funciona sin ella.';

r.get('/estado', (req, res) => res.json({ disponible: iaDisponible() }));

r.post('/cotizacion', ah(async (req, res) => {
  if (!iaDisponible()) return res.status(503).json({ error: SIN_CLAVE });
  const { brief, empresaNombre } = req.body;
  if (!brief?.trim()) return res.status(400).json({ error: 'Describe el trabajo a cotizar' });
  res.json(await generarCotizacionIA({ brief, empresaNombre }));
}));

r.post('/bi', ah(async (req, res) => {
  if (!iaDisponible()) return res.status(503).json({ error: SIN_CLAVE });
  const { pregunta, historial } = req.body;
  if (!pregunta?.trim()) return res.status(400).json({ error: 'Escribe una pregunta' });
  res.json(await responderBI({ pregunta, historial }));
}));

// La lista de dormidos/perdidos funciona sin IA; las sugerencias requieren la clave
r.get('/prospeccion', ah(async (req, res) => {
  if (!iaDisponible()) {
    const datos = await clientesDormidos();
    return res.json({ sugerencias: null, aviso: SIN_CLAVE, ...datos });
  }
  res.json(await sugerirProspeccion());
}));

export default r;
