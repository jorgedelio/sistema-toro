// Módulos de navegación: nombre e ícono lucide por ruta. Los íconos son
// monocromáticos (currentColor dentro de un chip de vidrio neutro, .tg-chip-icono):
// desde el rediseño de navegación ya no hay color por módulo.
import {
  LayoutDashboard, Users, FolderKanban, FileText, Receipt, UserCheck,
  TrendingUp, FileSignature, Boxes, Megaphone, BarChart2, LineChart, PieChart,
  Sparkles, Settings, Trash2, Truck, HandCoins, Workflow, Inbox, Repeat, BadgeCheck, CalendarClock, Landmark, CreditCard,
  Home, Calculator, CalendarDays, Coins,
} from 'lucide-react';

export const MODULOS = {
  '/':              { nombre: 'Inicio',        Icono: Home },
  '/tablero':       { nombre: 'Tablero',       Icono: LayoutDashboard },
  '/ingresos':      { nombre: 'Ingresos por cliente', Icono: Coins },
  '/presupuesto':   { nombre: 'Presupuesto',   Icono: Calculator },
  '/calendario-fiscal': { nombre: 'Calendario fiscal', Icono: CalendarDays },
  '/bandeja':       { nombre: 'Bandeja',       Icono: Inbox },
  '/fees':          { nombre: 'Fees recurrentes', Icono: Repeat },
  '/clientes':      { nombre: 'Clientes',      Icono: Users },
  '/proyectos':     { nombre: 'Proyectos',     Icono: FolderKanban },
  '/facturas':      { nombre: 'Cuentas por cobrar', Icono: FileText },
  '/cobranza':      { nombre: 'Cobranza',      Icono: HandCoins },
  '/costos':        { nombre: 'Cuentas por pagar', Icono: Receipt },
  '/aprobaciones':  { nombre: 'Aprobaciones',  Icono: BadgeCheck },
  '/gastos-fijos':  { nombre: 'Gastos fijos',  Icono: CalendarClock },
  '/bancos':        { nombre: 'Bancos',        Icono: Landmark },
  '/tarjeta':       { nombre: 'Tarjeta empresarial', Icono: CreditCard },
  '/colaboradores': { nombre: 'Equipo',        Icono: UserCheck },
  '/proveedores':   { nombre: 'Proveedores',   Icono: Truck },
  '/contactos':     { nombre: 'Contactos',     Icono: Users },
  '/pipeline':      { nombre: 'Ventas',        Icono: TrendingUp },
  '/cotizaciones':  { nombre: 'Cotizaciones',  Icono: FileSignature },
  '/plantillas':    { nombre: 'Plantillas',    Icono: FileSignature },
  '/produccion':    { nombre: 'Producción',    Icono: Boxes },
  '/pautas':        { nombre: 'Pautas',        Icono: Megaphone },
  '/campanias':     { nombre: 'Campañas',      Icono: BarChart2 },
  '/graficas':      { nombre: 'Gráficas',      Icono: LineChart },
  '/reportes':      { nombre: 'Reportes',      Icono: PieChart },
  '/asistente':     { nombre: 'Asistente IA',  Icono: Sparkles },
  '/automatizaciones': { nombre: 'Automatizaciones', Icono: Workflow },
  '/configuracion': { nombre: 'Configuración', Icono: Settings },
  '/papelera':      { nombre: 'Papelera',      Icono: Trash2 },
};

// Módulo de origen de cada tipo de elemento de la papelera (para su ícono)
export const MODULO_POR_MODELO = {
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
