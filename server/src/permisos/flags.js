// Flag de despliegue del sistema de permisos granulares.
//
// PERMISOS_GRANULARES_ENABLED (default: false — apagado)
//   OFF: el comportamiento es EXACTAMENTE el actual (Admin/Editor/Lector plano
//        vía requiereEscritura/requiereAdmin). El middleware granular es un no-op.
//   ON:  entra el modelo de 3 capas (object-level, field-level, row-level).
//        ADMIN nunca pasa por la matriz ni por restricciones — es el seguro
//        anti-lockout. Revertir = flipear el flag.
export const granularesActivos = () =>
  ['1', 'true'].includes(String(process.env.PERMISOS_GRANULARES_ENABLED || '').toLowerCase());
