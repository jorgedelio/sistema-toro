// Base de datos falsa en memoria para los tests del módulo: implementa la
// superficie mínima de Prisma que usan el motor y las acciones. Cero red, cero
// emails reales, cero Postgres.

export function fakeDb({ automatizaciones = [], modelos = {} } = {}) {
  const ejecuciones = [];
  const alertas = [];

  const db = {
    _ejecuciones: ejecuciones,
    _alertas: alertas,

    automatizacion: {
      findMany: async ({ where = {} } = {}) => automatizaciones.filter((f) => {
        if (typeof where.reglaKey === 'string' && f.reglaKey !== where.reglaKey) return false;
        if (where.reglaKey?.in && !where.reglaKey.in.includes(f.reglaKey)) return false;
        if (where.empresaId === null && f.empresaId != null) return false;
        return true;
      }),
    },

    automatizacionEjecucion: {
      findMany: async ({ where = {} } = {}) => ejecuciones.filter((e) =>
        (!where.reglaKey || e.reglaKey === where.reglaKey) &&
        (!where.status || e.status === where.status) &&
        (!where.entidadId?.in || where.entidadId.in.includes(e.entidadId))),
      findUnique: async ({ where: { reglaKey_entidadId_periodo: k } }) =>
        ejecuciones.find((e) => e.reglaKey === k.reglaKey && e.entidadId === k.entidadId && e.periodo === k.periodo) || null,
      upsert: async ({ where: { reglaKey_entidadId_periodo: k }, update, create }) => {
        const previa = ejecuciones.find((e) => e.reglaKey === k.reglaKey && e.entidadId === k.entidadId && e.periodo === k.periodo);
        if (previa) { Object.assign(previa, update); return previa; }
        const nueva = { ...create, createdAt: new Date() };
        ejecuciones.push(nueva);
        return nueva;
      },
    },

    alerta: {
      upsert: async ({ where: { clave }, update, create }) => {
        const previa = alertas.find((a) => a.clave === clave);
        if (previa) { Object.assign(previa, update); return previa; } // no toca `leida`
        const nueva = { leida: false, ...create };
        alertas.push(nueva);
        return nueva;
      },
      deleteMany: async ({ where }) => {
        const conservar = where?.clave?.notIn || [];
        for (let i = alertas.length - 1; i >= 0; i--) {
          if (!conservar.includes(alertas[i].clave)) alertas.splice(i, 1);
        }
      },
    },

    // Modelos extra por test (proyecto, cuotaPago, oportunidad, …)
    ...modelos,
  };
  return db;
}
