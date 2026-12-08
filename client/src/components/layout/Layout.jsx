import { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useTema } from '../../context/TemaContext';
import { useEmpresa } from '../../context/EmpresaContext';
import { useLogos } from '../../hooks/useLogos';
import { moduloDePath } from '../../theme/modulos';
import Notificaciones from './Notificaciones';
import MenuUsuario from './MenuUsuario';
import BusquedaGlobal from './BusquedaGlobal';
import { IconoSol, IconoLuna } from '../ui/IconosTema';
import {
  LayoutDashboard, Building2, Users, FolderKanban, FileText, Receipt, UserCheck,
  TrendingUp, FileSignature, Megaphone, BarChart2, LineChart, PieChart, Sparkles, PanelLeft, UserRound,
} from 'lucide-react';

// Cada ítem: ruta, nombre, ícono lucide y color del módulo (estado activo iluminado).
const SECCIONES = [
  { titulo: 'General', enlaces: [
    { a: '/', nombre: 'Dashboard', Icono: LayoutDashboard, color: '#a855f7' },
  ]},
  { titulo: 'ERP', enlaces: [
    { a: '/empresas', nombre: 'Empresas', Icono: Building2, color: '#3b82f6' },
    { a: '/clientes', nombre: 'Clientes', Icono: Users, color: '#14b8a6' },
    { a: '/proyectos', nombre: 'Proyectos', Icono: FolderKanban, color: '#8b5cf6' },
    { a: '/facturas', nombre: 'Facturas', Icono: FileText, color: '#22c55e' },
    { a: '/costos', nombre: 'Costos', Icono: Receipt, color: '#f97316' },
    { a: '/colaboradores', nombre: 'Equipo', Icono: UserCheck, color: '#ec4899' },
  ]},
  { titulo: 'Comercial', enlaces: [
    { a: '/contactos', nombre: 'Contactos', Icono: UserRound, color: '#0ea5e9' },
    { a: '/pipeline', nombre: 'Ventas', Icono: TrendingUp, color: '#0ea5e9' },
    { a: '/cotizaciones', nombre: 'Cotizaciones', Icono: FileSignature, color: '#06b6d4' },
  ]},
  { titulo: 'Marketing', enlaces: [
    { a: '/pautas', nombre: 'Pautas', Icono: Megaphone, color: '#fb923c' },
    { a: '/campanias', nombre: 'Campañas', Icono: BarChart2, color: '#fb923c' },
    { a: '/graficas', nombre: 'Gráficas', Icono: LineChart, color: '#fb923c' },
  ]},
  { titulo: 'Inteligencia', enlaces: [
    { a: '/reportes', nombre: 'Reportes', Icono: PieChart, color: '#7c3aed' },
    { a: '/asistente', nombre: 'Asistente IA', Icono: Sparkles, color: '#7c3aed' },
  ]},
];

export default function Layout({ children }) {
  const { oscuro, alternar } = useTema();
  const { empresaId, empresas, cambiar } = useEmpresa();
  const [menuAbierto, setMenuAbierto] = useState(false);
  // Colapsar/expandir el sidebar en escritorio (persistido entre sesiones).
  const [sidebarVisible, setSidebarVisible] = useState(() => localStorage.getItem('sidebarVisible') !== 'false');
  const alternarSidebar = () => setSidebarVisible((v) => { localStorage.setItem('sidebarVisible', String(!v)); return !v; });
  // El sidebar siempre tiene fondo negro: usa la versión para modo oscuro
  const { logoOscuro, logoClaro } = useLogos();
  const logoSidebar = logoOscuro || logoClaro;

  // Acento del módulo activo: alimenta botones, focus rings y headers vía CSS vars
  const location = useLocation();
  useEffect(() => {
    const mod = moduloDePath(location.pathname);
    document.documentElement.style.setProperty('--accent-from', mod.from);
    document.documentElement.style.setProperty('--accent-to', mod.to);
  }, [location.pathname]);

  return (
    <div className="h-screen flex overflow-hidden">
      {/* Barra lateral */}
      <aside className={`fixed lg:static inset-y-0 left-0 z-40 sidebar-aside ${sidebarVisible ? '' : 'sidebar-rail'} shrink-0 lg:h-full bg-black text-white flex flex-col overflow-hidden lg:translate-x-0 ${menuAbierto ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="sidebar-header h-16 shrink-0 px-3 flex items-center gap-2 border-b border-neutral-800">
          <div className="sidebar-texto flex-1 min-w-0">
            {logoSidebar ? (
              <img src={logoSidebar} alt="Logo" className="max-h-12 max-w-full object-contain" />
            ) : (
              <>
                <div className="font-titulo text-xl text-delio-naranja leading-none">Delio</div>
                <div className="text-xs text-neutral-400">Sistema de Gestión</div>
              </>
            )}
          </div>
          <button
            onClick={alternarSidebar}
            className="shrink-0 grid place-items-center w-9 h-9 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition"
            title={sidebarVisible ? 'Colapsar menú' : 'Expandir menú'}
            aria-label={sidebarVisible ? 'Colapsar menú' : 'Expandir menú'}
          >
            <PanelLeft size={20} />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto sin-scrollbar p-3 space-y-5">
          {SECCIONES.map((s) => (
            <div key={s.titulo}>
              <div className="sidebar-texto px-2 text-[10px] font-semibold uppercase tracking-widest text-neutral-500 mb-1.5">{s.titulo}</div>
              <div className="space-y-0.5">
                {s.enlaces.map((e) => (
                  <NavLink key={e.a} to={e.a} end={e.a === '/'} onClick={() => setMenuAbierto(false)} className="block" title={!sidebarVisible ? e.nombre : undefined}>
                    {({ isActive }) => (
                      <span
                        className={`sidebar-item flex items-center gap-3 px-2 py-2 rounded-lg text-sm font-medium transition ${
                          isActive ? '' : 'text-gray-500 hover:text-white'
                        }`}
                        style={isActive ? { color: e.color } : undefined}
                      >
                        <e.Icono size={18} className="shrink-0" style={isActive ? { filter: `drop-shadow(0 0 6px ${e.color})` } : undefined} />
                        <span className="sidebar-texto">{e.nombre}</span>
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </aside>
      {menuAbierto && <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={() => setMenuAbierto(false)} />}

      {/* Contenido */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="shrink-0 z-20 flex items-center gap-3 px-4 h-16 border-b border-neutral-200 dark:border-neutral-800 bg-white/90 dark:bg-black/90 backdrop-blur">
          <button className="lg:hidden boton-secundario !px-2 !py-1" onClick={() => setMenuAbierto(true)}>☰</button>
          <select
            value={empresaId || ''}
            onChange={(e) => cambiar(e.target.value ? Number(e.target.value) : null)}
            className="campo !w-auto text-sm"
            title="Ver datos de una empresa o consolidados"
          >
            <option value="">Todos</option>
            {empresas.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
          </select>
          <div className="flex-1 flex justify-center">
            <BusquedaGlobal />
          </div>
          <button
            onClick={alternar}
            className="grid place-items-center w-9 h-9 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:border-delio-naranja text-neutral-600 dark:text-neutral-300 transition"
            title={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            aria-label={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          >
            {oscuro ? <IconoSol /> : <IconoLuna />}
          </button>
          <Notificaciones />
          <MenuUsuario />
        </header>
        <main className="flex-1 p-4 lg:p-6 overflow-auto scroll-sutil">{children}</main>
      </div>
    </div>
  );
}

