export const num = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v));
export const fecha = (v) => (v ? new Date(v) : undefined);
export const fechaONull = (v) => (v ? new Date(v) : null);
