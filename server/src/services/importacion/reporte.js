// Reporte legible de la importación del Backoffice (va FUERA del repo: nombra clientes y montos).
const ACCIONES = { crear: 'Crear', vincular: 'Vincular', actualizar: 'Actualizar', retirar: 'A la papelera', omitir: 'Omitir' };
const cifra = (v) => (typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : String(v));

export function textoReporte(r) {
  const l = [];
  l.push(`Importación del TORO Backoffice — ${r.modo !== 'real' ? 'SIMULACRO (no se escribió nada)' : r.rechazada ? 'IMPORTACIÓN REAL RECHAZADA (no cuadró: se deshizo todo, no se escribió nada)' : 'IMPORTACIÓN REAL'}`);
  l.push(`Fecha de referencia: ${r.verificacion?.hoy ?? '—'}`);
  l.push('');
  l.push(`Resumen: ${r.totalCambios} cambios, ${r.avisos.length} avisos, ${r.errores.length} errores.`);
  for (const [tabla, e] of Object.entries(r.entidades)) {
    l.push(`  ${tabla}: ${Object.entries(e).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(', ')}`);
  }
  if (r.verificacion) {
    l.push('', `Verificación: ${r.verificacion.ok ? 'todo cuadra' : `${r.verificacion.fallidos} diferencia(s)`}`);
    for (const c of r.verificacion.checks) {
      l.push(`  ${c.ok ? '✓' : '✗'} ${c.nombre}: Backoffice ${cifra(c.backoffice)} · Sistema Toro ${cifra(c.sistema)}${c.detalle ? ` — ${c.detalle}` : ''}`);
    }
  }
  for (const [titulo, lista] of [['Errores', r.errores], ['Avisos', r.avisos], ['Pendientes a mano', r.pendientes]]) {
    if (!lista.length) continue;
    l.push('', `${titulo}:`);
    for (const x of lista) l.push(`  · ${x}`);
  }
  if (r.cambios.length) {
    l.push('', 'Cambios:');
    for (const c of r.cambios) l.push(`  ${ACCIONES[c.accion] || c.accion} · ${c.etiqueta}${c.detalle ? ` (${c.detalle})` : ''}`);
  }
  return `${l.join('\n')}\n`;
}
