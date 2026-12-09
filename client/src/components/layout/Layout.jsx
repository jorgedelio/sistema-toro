import { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTema } from '../../context/TemaContext';
import { useEmpresa } from '../../context/EmpresaContext';
import Notificaciones from './Notificaciones';
import MenuUsuario from './MenuUsuario';
import BusquedaGlobal from './BusquedaGlobal';
import AguaSidebar from './AguaSidebar';
import { IconoSol, IconoLuna } from '../ui/IconosTema';
import logoVino from '../../assets/toro-wordmark-vino.svg';
import logoCrema from '../../assets/toro-wordmark-crema.svg';
import {
  LayoutDashboard, Building2, Users, FolderKanban, FileText, Receipt, UserCheck,
  TrendingUp, FileSignature, Megaphone, BarChart2, LineChart, PieChart, Sparkles,
  UserRound, Menu,
} from 'lucide-react';

// Grupos de navegación (no cambian con el rediseño). El ítem activo lo marca la
// gota de agua de AguaSidebar; los íconos son neutros (sin color por módulo).
const SECCIONES = [
  { titulo: 'General', enlaces: [
    { a: '/', nombre: 'Dashboard', Icono: LayoutDashboard },
  ]},
  { titulo: 'ERP', enlaces: [
    { a: '/empresas', nombre: 'Empresas', Icono: Building2 },
    { a: '/clientes', nombre: 'Clientes', Icono: Users },
    { a: '/proyectos', nombre: 'Proyectos', Icono: FolderKanban },
    { a: '/facturas', nombre: 'Facturas', Icono: FileText },
    { a: '/costos', nombre: 'Costos', Icono: Receipt },
    { a: '/colaboradores', nombre: 'Equipo', Icono: UserCheck },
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
    { a: '/reportes', nombre: 'Reportes', Icono: PieChart },
    { a: '/asistente', nombre: 'Asistente IA', Icono: Sparkles },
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

function SelectorEmpresa() {
  const { empresaId, empresas, cambiar } = useEmpresa();
  return (
    <select
      value={empresaId || ''}
      onChange={(e) => cambiar(e.target.value ? Number(e.target.value) : null)}
      className="tg-pildora-select"
      title="Ver datos de una empresa o consolidados"
      aria-label="Empresa"
    >
      <option value="">Todas las empresas</option>
      {empresas.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
    </select>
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
            <span className="tg-solo-escritorio contents"><SelectorEmpresa /></span>
            <span className="tg-solo-escritorio contents"><BotonTema /></span>
            <Notificaciones />
            <MenuUsuario />
          </div>
        </header>

        <div className="tg-cuerpo">
          <AguaSidebar secciones={SECCIONES} colapsada={colapsada} abierta={menuAbierto} onCerrar={() => setMenuAbierto(false)} onAlternar={alternar}>
            {/* En móvil, el selector de empresa y el tema viven acá (la barra no tiene espacio) */}
            <div className="tg-solo-movil items-center gap-2 flex-1 min-w-0">
              <SelectorEmpresa />
              <BotonTema />
            </div>
          </AguaSidebar>
          {menuAbierto && <div className="tg-capa tg-capa-menu lg:hidden" onClick={() => setMenuAbierto(false)} aria-hidden="true" />}
          <main className="tg-escenario" id="contenido">
            <div className="tg-escenario-scroll" ref={escenario}>{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
