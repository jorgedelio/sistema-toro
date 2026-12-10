// Matriz de permisos por rol — definida EN CÓDIGO (versionable), nunca en la DB.
// Patrón (adaptado de Twenty, reimplementado desde cero): un rol RESUELVE a un
// objeto de permisos efectivos { flags, objetos } que se calcula una vez por
// request; toda verificación consulta ese objeto resuelto, sin ifs de rol
// dispersos. ADMIN no aparece acá: su bypass es hard-coded en el resolver.

/** Capacidades CRUD sobre un objeto. */
export const NADA = Object.freeze({ canRead: false, canCreate: false, canUpdate: false, canSoftDelete: false, canDestroy: false });
const LECTURA = Object.freeze({ ...NADA, canRead: true });
const EDICION = Object.freeze({ canRead: true, canCreate: true, canUpdate: true, canSoftDelete: true, canDestroy: false });

// Objetos del sistema = un nombre por módulo/ruta. Un objeto que no esté acá
// (o una ruta sin mapeo) resuelve a NADA → fail-closed.
export const OBJETOS = [
  'empresa', 'cliente', 'contacto', 'colaborador', 'proyecto', 'cuotaPago',
  'costo', 'oportunidad', 'cotizacion', 'plantilla', 'produccion', 'pauta',
  'campania', 'reporte', 'alerta', 'nota', 'log', 'buscar', 'ia', 'papelera',
  'config', 'usuario', 'sistema', 'automatizacion',
  // bandeja: pendientes del TORO Backoffice (cada ítem filtra además por capacidad)
  'bandeja',
  // bi: consultas del servidor MCP (BI conversacional). Palanca INDEPENDIENTE
  // de 'reporte': conceder BI a un colaborador no implica darle la reportería
  // consolidada, y viceversa. Tres ejes ortogonales: acceso a bi / acceso por
  // empresa (row-level) / visibilidad financiera (field-level).
  'bi',
];

// Mapa ruta base (/api/<segmento>) → objeto de la matriz.
// (Sin /api/empresas: Toro es la empresa única y sus datos se editan en
// /api/config/toro, que cuelga de 'config'.)
export const OBJETO_POR_RUTA = {
  clientes: 'cliente', contactos: 'contacto',
  colaboradores: 'colaborador', proyectos: 'proyecto', cuotas: 'cuotaPago',
  facturas: 'cuotaPago', costos: 'costo', oportunidades: 'oportunidad',
  cotizaciones: 'cotizacion', plantillas: 'plantilla', produccion: 'produccion',
  pautas: 'pauta', campanias: 'campania', reportes: 'reporte', alertas: 'alerta',
  notas: 'nota', logs: 'log', buscar: 'buscar', ia: 'ia', papelera: 'papelera',
  config: 'config', usuarios: 'usuario', sistema: 'sistema',
  automatizaciones: 'automatizacion',
  cobranza: 'cuotaPago', // vistas de cobro sobre las cuentas por cobrar
  'gastos-fijos': 'costo', // los fijos generan cuentas por pagar (Costo)
  bancos: 'costo', // tesorería: el número de cuenta además exige cobrar/config
  tarjeta: 'costo', // estados de cuenta; además exige `pagar`
  mensajes: 'cuotaPago', // mensajes preparados de la cobranza
  pendientes: 'bandeja',
  fees: 'proyecto', // fees recurrentes = proyectos RECURRENTE
  inicio: 'bandeja', // Inicio: cada quien ve lo suyo; los montos, solo quien cobra
  tablero: 'reporte', // el Dashboard pasa a Tablero (D12) con los indicadores del Backoffice
  presupuesto: 'reporte',
  'calendario-fiscal': 'reporte',
  ingresos: 'reporte', // ingresos por cliente
};

/**
 * Matriz por rol. `porDefecto` aplica a todo objeto no listado en `objetos`.
 * Endurecimientos deliberados del camino ON (decisión de rollout):
 *  - reporte y papelera son Admin-only para TODOS los no-Admin por defecto
 *    (Editor los tenía en el modelo plano; acá debe concedérsele EXPLÍCITO).
 *  Con el flag OFF nada de esto aplica (paridad total).
 */
export const MATRIZ = {
  EDITOR: {
    flags: { gestionarConfig: false, gestionarUsuarios: false },
    porDefecto: EDICION,
    objetos: {
      reporte: NADA,      // endurecido: conceder explícito si se necesita
      bi: NADA,           // BI vía MCP: Admin-only por defecto (palanca propia)
      papelera: NADA,     // endurecido: destroy es Admin-only por defecto
      config: LECTURA,    // GET /api/config (tipoCambio para la UI); escrituras via flag
      usuario: LECTURA,   // foto/nombre de otros usuarios en UI; gestión via flag
      log: LECTURA,
      alerta: EDICION,    // marcar leída / descartar
      buscar: LECTURA,
      reporteSistema: NADA,
    },
  },
  LECTOR: {
    flags: { gestionarConfig: false, gestionarUsuarios: false },
    porDefecto: LECTURA,
    objetos: {
      reporte: NADA,
      bi: NADA,
      papelera: NADA,
      alerta: EDICION,    // paridad: marcar alertas leídas es una escritura menor que hoy Lector NO tiene…
    },
  },
};

// Roles del TORO Backoffice. Sobre los DATOS ven y editan como EDITOR (ambos
// trabajan con montos); lo que cada uno puede HACER con el dinero lo deciden
// las capacidades (permisos/capacidades.js), que aplican con o sin el flag.
MATRIZ.CONTABILIDAD = {
  flags: { gestionarConfig: false, gestionarUsuarios: false },
  porDefecto: EDICION,
  objetos: { ...MATRIZ.EDITOR.objetos, reporte: LECTURA },
};
MATRIZ.EJECUTIVO = {
  flags: { gestionarConfig: false, gestionarUsuarios: false },
  porDefecto: EDICION,
  objetos: { ...MATRIZ.EDITOR.objetos },
};

// Corrección de paridad: hoy requiereEscritura bloquea TODA escritura de LECTOR,
// incluidas las alertas. Mantener eso: LECTOR.alerta = solo lectura.
MATRIZ.LECTOR.objetos.alerta = LECTURA;

/** Permisos plenos del ADMIN (bypass — no consulta matriz ni asignaciones). */
export const PERMISOS_ADMIN = Object.freeze({
  admin: true,
  rol: 'ADMIN',
  flags: { gestionarConfig: true, gestionarUsuarios: true },
  objetos: Object.fromEntries(OBJETOS.map((o) => [o, { canRead: true, canCreate: true, canUpdate: true, canSoftDelete: true, canDestroy: true }])),
  empresaIds: null,            // null = sin restricción row-level
  restriccionFinanciera: false, // ADMIN jamás se restringe
});
