export function manejarErrores(err, req, res, next) {
  console.error(err);
  if (err.name === 'MulterError') {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'El archivo supera el límite de 10 MB' : 'Error al subir el archivo';
    return res.status(400).json({ error: msg });
  }
  if (err.code === 'P2002') {
    return res.status(409).json({ error: 'Ya existe un registro con ese valor único' });
  }
  if (err.code === 'P2025') {
    return res.status(404).json({ error: 'Registro no encontrado' });
  }
  if (err.code === 'P2003') {
    return res.status(409).json({ error: 'No se puede eliminar: tiene registros relacionados' });
  }
  res.status(err.status || 500).json({ error: err.message || 'Error interno del servidor' });
}

// Envuelve handlers async para propagar errores al middleware
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
