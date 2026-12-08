// Proxy de SOLO LECTURA sobre Prisma para las tools MCP: expone únicamente
// operaciones de consulta. create/update/delete/upsert NI EXISTEN en el objeto
// que la tool recibe — la escritura queda imposibilitada estructuralmente,
// no por convención. (Los services reusados —kpis, clientesDormidos, etc.—
// fueron auditados: solo lectura.)
import { prisma } from '../db.js';

const OPS_LECTURA = new Set(['findMany', 'findFirst', 'findUnique', 'count', 'aggregate', 'groupBy']);

export const dbLectura = new Proxy({}, {
  get(_, modelo) {
    const delegado = prisma[modelo];
    if (!delegado || typeof modelo !== 'string' || modelo.startsWith('$')) return undefined;
    return new Proxy({}, {
      get(_, op) {
        if (!OPS_LECTURA.has(op)) return undefined; // sin escritura, sin $raw
        return (...args) => delegado[op](...args);
      },
    });
  },
});
