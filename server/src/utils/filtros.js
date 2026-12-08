// Filtro global por empresa: ?empresaId=3 → { empresaId: 3 }; sin parámetro → consolidado
export function filtroEmpresa(req) {
  const id = Number(req.query.empresaId);
  return id ? { empresaId: id } : {};
}

export const num = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v));
export const fecha = (v) => (v ? new Date(v) : undefined);
export const fechaONull = (v) => (v ? new Date(v) : null);
