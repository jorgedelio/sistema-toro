// FASE 2 — Paleta de color por módulo (estilo CleanMyMac).
// Cada módulo tiene un gradiente vibrante usado en: ícono del sidebar, acento de
// botones/inputs de la sección y header de la vista. Indexado por ruta.
// `Icono` = ícono lucide-react compartido por sidebar y header; `from` = su color vibrante.
// Ningún módulo usa naranja: ese tono es la acción de marca Toro (botones, foco,
// ítem activo). Por eso Costos es índigo y Producción/Marketing es rosa.
import {
  LayoutDashboard, Building2, Users, FolderKanban, FileText, Receipt, UserCheck,
  TrendingUp, FileSignature, Boxes, Megaphone, BarChart2, LineChart, PieChart,
  Sparkles, Settings, Trash2,
} from 'lucide-react';

export const MODULOS = {
  '/':              { nombre: 'Dashboard',     Icono: LayoutDashboard, icono: '◆', from: '#a855f7', to: '#d946ef' },
  '/empresas':      { nombre: 'Empresas',      Icono: Building2,       icono: '▣', from: '#3b82f6', to: '#1e40af' },
  '/clientes':      { nombre: 'Clientes',      Icono: Users,           icono: '◉', from: '#14b8a6', to: '#0d9488' },
  '/proyectos':     { nombre: 'Proyectos',     Icono: FolderKanban,    icono: '▤', from: '#8b5cf6', to: '#6d28d9' },
  '/facturas':      { nombre: 'Facturas',      Icono: FileText,        icono: '▥', from: '#22c55e', to: '#15803d' },
  '/costos':        { nombre: 'Costos',        Icono: Receipt,         icono: '▽', from: '#6366f1', to: '#4338ca' },
  '/colaboradores': { nombre: 'Equipo',        Icono: UserCheck,       icono: '◈', from: '#ec4899', to: '#be185d' },
  '/contactos':     { nombre: 'Contactos',     Icono: Users,           icono: '◉', from: '#0ea5e9', to: '#0369a1' },
  '/pipeline':      { nombre: 'Ventas',        Icono: TrendingUp,      icono: '▶', from: '#0ea5e9', to: '#0369a1' },
  '/cotizaciones':  { nombre: 'Cotizaciones',  Icono: FileSignature,   icono: '✎', from: '#06b6d4', to: '#0e7490' },
  '/plantillas':    { nombre: 'Plantillas',    Icono: FileSignature,   icono: '❏', from: '#06b6d4', to: '#0e7490' },
  '/produccion':    { nombre: 'Producción',    Icono: Boxes,           icono: '◐', from: '#f43f5e', to: '#be123c' },
  '/pautas':        { nombre: 'Pautas',        Icono: Megaphone,       icono: '◑', from: '#f43f5e', to: '#be123c' },
  '/campanias':     { nombre: 'Campañas',      Icono: BarChart2,       icono: '◐', from: '#f43f5e', to: '#be123c' },
  '/graficas':      { nombre: 'Gráficas',      Icono: LineChart,       icono: '▦', from: '#f43f5e', to: '#be123c' },
  '/reportes':      { nombre: 'Reportes',      Icono: PieChart,        icono: '◫', from: '#7c3aed', to: '#4c1d95' },
  '/asistente':     { nombre: 'Asistente IA',  Icono: Sparkles,        icono: '✦', from: '#7c3aed', to: '#4c1d95' },
  '/configuracion': { nombre: 'Configuración', Icono: Settings,        icono: '⚙', from: '#6b7280', to: '#374151' },
  '/papelera':      { nombre: 'Papelera',      Icono: Trash2,          icono: '🗑', from: '#6b7280', to: '#374151' },
};

// Gradiente por tipo de elemento de la papelera (según el módulo de origen)
export const GRAD_POR_MODELO = {
  empresa:     MODULOS['/empresas'],
  cliente:     MODULOS['/clientes'],
  colaborador: MODULOS['/colaboradores'],
  oportunidad: MODULOS['/pipeline'],
  cotizacion:  MODULOS['/cotizaciones'],
  proyecto:    MODULOS['/proyectos'],
  cuota:       MODULOS['/facturas'],
  costo:       MODULOS['/costos'],
  pauta:       MODULOS['/pautas'],
  campania:    MODULOS['/campanias'],
};

const POR_DEFECTO = MODULOS['/'];

export const gradiente = (m, deg = 135) => `linear-gradient(${deg}deg, ${m.from}, ${m.to})`;

// Versión translúcida del gradiente (para headers sutiles). `op` = opacidad 0..1.
export const gradienteSuave = (m, op = 0.12, deg = 135) =>
  `linear-gradient(${deg}deg, ${hexA(m.from, op)}, ${hexA(m.to, op)})`;

// Resuelve el módulo de una ruta tomando el prefijo más específico (p. ej. /proyectos/5)
export function moduloDePath(pathname) {
  if (MODULOS[pathname]) return MODULOS[pathname];
  let mejor = null;
  for (const ruta of Object.keys(MODULOS)) {
    if (ruta === '/') continue;
    if (pathname.startsWith(ruta) && (!mejor || ruta.length > mejor.length)) mejor = ruta;
  }
  return mejor ? MODULOS[mejor] : POR_DEFECTO;
}

// Hex (#rrggbb) → rgba con la opacidad indicada
function hexA(hex, op) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${op})`;
}
