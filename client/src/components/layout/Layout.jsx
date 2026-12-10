import { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTema } from '../../context/TemaContext';
import Notificaciones from './Notificaciones';
import MenuUsuario from './MenuUsuario';
import BusquedaGlobal from './BusquedaGlobal';
import SidebarSpotlight from './SidebarSpotlight';
import { IconoSol, IconoLuna } from '../ui/IconosTema';
import logoVino from '../../assets/toro-wordmark-vino.svg';
import logoCrema from '../../assets/toro-wordmark-crema.svg';
import {
  LayoutDashboard, Users, FolderKanban, FileText, Receipt, UserCheck,
  TrendingUp, FileSignature, Megaphone, BarChart2, LineChart, PieChart, Sparkles,
  UserRound, Menu, Truck, HandCoins, Workflow, Inbox, Repeat, BadgeCheck, CalendarClock, Landmark, CreditCard,
  Home, Calculator, CalendarDays, Coins,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../context/AuthContext';
import { consultaPendientes } from '../pendientes/Pendientes';

// Grupos de navegación (no cambian con el rediseño). El ítem activo lo marca el
// marcador de SidebarSpotlight; los íconos son neutros (sin color por módulo).
// Un enlace acepta `insignia` (texto, p. ej. "2 vencidas"): punto en el ícono y
// nombre accesible "Facturas, 2 vencidas". `contador` (número) suma además la
// cifra junto al nombre: la usa la Bandeja con sus pendientes.
const SECCIONES = [
  { titulo: 'General', enlaces: [
    { a: '/', nombre: 'Inicio', Icono: Home },
    { a: '/bandeja', nombre: 'Bandeja', Icono: Inbox },
    { a: '/tablero', nombre: 'Tablero', Icono: LayoutDashboard },
  ]},
  { titulo: 'ERP', enlaces: [
    { a: '/clientes', nombre: 'Clientes', Icono: Users },
    { a: '/proyectos', nombre: 'Proyectos', Icono: FolderKanban },
    { a: '/facturas', nombre: 'Cuentas por cobrar', Icono: FileText },
    { a: '/fees', nombre: 'Fees recurrentes', Icono: Repeat },
    // Cobranza: secuencia, mensajes e imágenes (datos de depósito) → solo con `cobrar`.
    { a: '/cobranza', nombre: 'Cobranza', Icono: HandCoins, capacidad: 'cobrar' },
    { a: '/colaboradores', nombre: 'Equipo', Icono: UserCheck },
  ]},
  { titulo: 'Egresos', enlaces: [
    { a: '/costos', nombre: 'Cuentas por pagar', Icono: Receipt },
    { a: '/gastos-fijos', nombre: 'Gastos fijos', Icono: CalendarClock },
    // Aprobaciones: solo Gerencia (`aprobar`), con los gastos por aprobar como contador
    { a: '/aprobaciones', nombre: 'Aprobaciones', Icono: BadgeCheck, capacidad: 'aprobar' },
    { a: '/proveedores', nombre: 'Proveedores', Icono: Truck },
  ]},
  { titulo: 'Tesorería', enlaces: [
    { a: '/bancos', nombre: 'Bancos', Icono: Landmark },
    // Estados de cuenta: documentos bancarios, solo quien paga
    { a: '/tarjeta', nombre: 'Tarjeta empresarial', Icono: CreditCard, capacidad: 'pagar' },
  ]},
  { titulo: 'Comercial', enlaces: [
    { a: '/contactos', nombre: 'Contactos', Icono: UserRound },
    { a: '/pipeline', nombre: 'Ventas', Icono: TrendingUp },
    { a: '/cotizaciones', nombre: 'Cotizaciones', Icono: FileSignature },
  ]},
  { titulo: 'Marketing', enlaces: [
    { a: '/pautas', nombre: 'Pautas', Icono: Megaphone },
    { a: '/campanias', nombre: 'Campañas', Icono: BarChart2 },
    { a: '/graficas', nombre: 'Gráficas', Icono: LineChart },
  ]},
  { titulo: 'Inteligencia', enlaces: [
    { a: '/ingresos', nombre: 'Ingresos por cliente', Icono: Coins },
    { a: '/presupuesto', nombre: 'Presupuesto', Icono: Calculator },
    { a: '/calendario-fiscal', nombre: 'Calendario fiscal', Icono: CalendarDays },
    { a: '/reportes', nombre: 'Reportes', Icono: PieChart },
    { a: '/asistente', nombre: 'Asistente IA', Icono: Sparkles },
  ]},
  { titulo: 'Sistema', enlaces: [
    { a: '/automatizaciones', nombre: 'Automatizaciones', Icono: Workflow },
  ]},
];

// Logotipo TORO (sin slogan): vino con sombra naranja en claro, crema en oscuro.
// Es el enlace al Dashboard; el nombre accesible lo da el enlace, la imagen es
// decorativa (alt vacío). <img> y no SVG inline: el navegador cachea el archivo
// y el cambio de tema solo intercambia la fuente.
function Marca() {
  const { oscuro } = useTema();
  return (
    <Link to="/" className="tg-marca" aria-label="Toro CRM — ir al inicio">
      <img src={oscuro ? logoCrema : logoVino} alt="" className="tg-marca-logo" draggable={false} />
    </Link>
  );
}

function BotonTema() {
  const { oscuro, alternar } = useTema();
  const texto = oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  return (
    <button type="button" onClick={alternar} className="tg-icono-boton" title={texto} aria-label={texto}>
      {oscuro ? <IconoSol /> : <IconoLuna />}
    </button>
  );
}

export default function Layout({ children }) {
  const { puede } = useAuth();
  // Enlaces con `capacidad` solo para quien la tiene (el server rechaza igual).
  // Pendientes de la Bandeja: se refrescan cada 5 minutos y tras cada acción
  // (las mutaciones invalidan ['pendientes']).
  const { data: pendientes } = useQuery({ ...consultaPendientes, refetchInterval: 5 * 60 * 1000 });
  const total = pendientes?.total || 0;
  const porAprobar = (pendientes?.items || []).filter((i) => i.id.startsWith('gasto:')).length;
  const conContador = (e) => {
    if (e.a === '/bandeja' && total) return { ...e, contador: total, insignia: `${total} ${total === 1 ? 'pendiente' : 'pendientes'}` };
    if (e.a === '/aprobaciones' && porAprobar) return { ...e, contador: porAprobar, insignia: `${porAprobar} por aprobar` };
    return e;
  };
  const secciones = SECCIONES.map((sec) => ({
    ...sec, enlaces: sec.enlaces.filter((e) => !e.capacidad || puede(e.capacidad)).map(conContador),
  }));
  const [menuAbierto, setMenuAbierto] = useState(false);
  // Colapsar/expandir la sidebar en escritorio (persistido entre sesiones).
  const [colapsada, setColapsada] = useState(() => localStorage.getItem('sidebarVisible') === 'false');
  const alternar = () => setColapsada((c) => { localStorage.setItem('sidebarVisible', String(c)); return !c; });
  const escenario = useRef(null);

  // Al cambiar de vista, el escenario vuelve arriba.
  const location = useLocation();
  useEffect(() => {
    escenario.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    if (!menuAbierto) return undefined;
    const esc = (e) => e.key === 'Escape' && setMenuAbierto(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [menuAbierto]);

  return (
    <div className="tg-app">
      <div className="tg-fondo" aria-hidden="true" />
      <div className="tg-marco">
        <header className="tg-top">
          <div className="tg-top-izq">
            <button type="button" className="tg-icono-boton chico tg-boton-menu" onClick={() => setMenuAbierto(true)} aria-label="Abrir menú" aria-expanded={menuAbierto}>
              <Menu />
            </button>
            <Marca />
          </div>
          <BusquedaGlobal />
          <div className="tg-top-acciones">
            <span className="tg-solo-escritorio contents"><BotonTema /></span>
            <Notificaciones />
            <MenuUsuario />
          </div>
        </header>

        <div className="tg-cuerpo">
          <SidebarSpotlight secciones={secciones} colapsada={colapsada} abierta={menuAbierto} onCerrar={() => setMenuAbierto(false)} onAlternar={alternar}>
            {/* En móvil, el tema vive acá (la barra no tiene espacio) */}
            <div className="tg-solo-movil items-center gap-2 flex-1 min-w-0">
              <BotonTema />
            </div>
          </SidebarSpotlight>
          {menuAbierto && <div className="tg-capa tg-capa-menu lg:hidden" onClick={() => setMenuAbierto(false)} aria-hidden="true" />}
          <main className="tg-escenario" id="contenido">
            <div className="tg-escenario-scroll" ref={escenario}>{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
