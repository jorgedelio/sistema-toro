import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useTema } from '../../context/TemaContext';
import { useEmpresa } from '../../context/EmpresaContext';
import { moduloDePath } from '../../theme/modulos';
import Notificaciones from './Notificaciones';
import MenuUsuario from './MenuUsuario';
import BusquedaGlobal from './BusquedaGlobal';
import { IconoSol, IconoLuna } from '../ui/IconosTema';
import toroAnimado from '../../assets/toro-animado.svg?raw';
import {
  LayoutDashboard, Building2, Users, FolderKanban, FileText, Receipt, UserCheck,
  TrendingUp, FileSignature, Megaphone, BarChart2, LineChart, PieChart, Sparkles,
  PanelLeftClose, PanelLeftOpen, UserRound, Menu, X,
} from 'lucide-react';

// Grupos de navegación (no cambian con el rediseño). El ítem activo lleva la
// píldora crema con indicador deslizante; el color del módulo solo aparece como
// un punto junto al ítem activo y en el chip del encabezado de la vista.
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

// Toro de la marca: el mismo SVG de las pantallas de acceso, insertado inline y
// con sus animaciones apagadas por CSS (.tg-marca-toro). Decorativo: el nombre lo
// da el texto "Toro CRM" de al lado. Se quita la metadata C2PA, que no aporta.
const TORO_ESTATICO = toroAnimado
  .replace(/<metadata>[\s\S]*?<\/metadata>/, '')
  .replace(' role="img" aria-label="Toro"', ' aria-hidden="true" focusable="false"');

function Marca() {
  return (
    <div className="tg-marca">
      <span className="tg-marca-toro" dangerouslySetInnerHTML={{ __html: TORO_ESTATICO }} />
      <div className="min-w-0">
        <strong>Toro CRM</strong>
        <small>Toro Content Factory</small>
      </div>
    </div>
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

// Sidebar flotante. El indicador (píldora crema) se desliza al ítem activo
// midiendo su posición; con la sidebar colapsada, los nombres salen como tooltip
// fijo (position: fixed, porque la lista tiene scroll y recortaría uno absoluto).
function Sidebar({ colapsada, abierta, onCerrar, onAlternar }) {
  const { pathname } = useLocation();
  const lista = useRef(null);
  const indicador = useRef(null);
  const [tip, setTip] = useState(null);
  const mod = moduloDePath(pathname);

  useLayoutEffect(() => {
    const cont = lista.current;
    const ind = indicador.current;
    if (!cont || !ind) return undefined;
    const ajustar = () => {
      const activo = cont.querySelector('a[aria-current="page"]');
      if (!activo) { ind.style.opacity = '0'; return; }
      ind.style.opacity = '1';
      ind.style.height = `${activo.offsetHeight}px`;
      ind.style.transform = `translateY(${activo.offsetTop}px)`;
      // Se activa la transición después del primer posicionamiento (sin "vuelo" inicial)
      requestAnimationFrame(() => ind.setAttribute('data-listo', ''));
    };
    const obs = new ResizeObserver(ajustar);
    obs.observe(cont);
    ajustar();
    return () => obs.disconnect();
  }, [pathname, colapsada]);

  const mostrarTip = (e, texto) => {
    if (!colapsada || !window.matchMedia('(min-width: 1024px)').matches) return;
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ texto, top: r.top + r.height / 2, left: r.right + 12 });
  };

  return (
    <aside
      className="tg-sidebar"
      data-colapsada={colapsada ? '' : undefined}
      data-abierta={abierta ? '' : undefined}
      aria-label="Navegación principal"
    >
      <div className="tg-solo-movil items-center justify-between px-4 pt-4 pb-1">
        <span className="text-sm font-semibold">Menú</span>
        <button type="button" className="tg-icono-boton chico" onClick={onCerrar} aria-label="Cerrar menú"><X /></button>
      </div>
      <nav className="tg-nav" onScroll={() => setTip(null)}>
        <div className="tg-nav-lista" ref={lista}>
          <span className="tg-nav-indicador" ref={indicador} aria-hidden="true" />
          {SECCIONES.map((s) => (
            <div key={s.titulo} className="tg-nav-grupo">
              <div className="tg-nav-titulo">{s.titulo}</div>
              {s.enlaces.map((e) => (
                <NavLink
                  key={e.a}
                  to={e.a}
                  end={e.a === '/'}
                  onClick={onCerrar}
                  aria-label={colapsada ? e.nombre : undefined}
                  onMouseEnter={(ev) => mostrarTip(ev, e.nombre)}
                  onFocus={(ev) => mostrarTip(ev, e.nombre)}
                  onMouseLeave={() => setTip(null)}
                  onBlur={() => setTip(null)}
                >
                  {({ isActive }) => (
                    <>
                      <e.Icono aria-hidden="true" />
                      <span className="tg-nav-texto">{e.nombre}</span>
                      {isActive && <span className="tg-nav-punto" style={{ background: mod.from }} aria-hidden="true" />}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </div>
      </nav>
      <div className="tg-sidebar-pie">
        {/* En móvil, el selector de empresa y el tema viven acá (la barra no tiene espacio) */}
        <div className="tg-solo-movil items-center gap-2 flex-1 min-w-0">
          <SelectorEmpresa />
          <BotonTema />
        </div>
        <button
          type="button"
          onClick={onAlternar}
          className="tg-icono-boton chico tg-boton-colapsar"
          title={colapsada ? 'Expandir menú' : 'Colapsar menú'}
          aria-label={colapsada ? 'Expandir menú' : 'Colapsar menú'}
          aria-expanded={!colapsada}
        >
          {colapsada ? <PanelLeftOpen /> : <PanelLeftClose />}
        </button>
      </div>
      {tip && <span className="tg-tip" style={{ top: tip.top, left: tip.left }} aria-hidden="true">{tip.texto}</span>}
    </aside>
  );
}

export default function Layout({ children }) {
  const [menuAbierto, setMenuAbierto] = useState(false);
  // Colapsar/expandir la sidebar en escritorio (persistido entre sesiones).
  const [colapsada, setColapsada] = useState(() => localStorage.getItem('sidebarVisible') === 'false');
  const alternar = () => setColapsada((c) => { localStorage.setItem('sidebarVisible', String(c)); return !c; });
  const escenario = useRef(null);

  // Color del módulo activo (navegación): lo leen el chip del encabezado y el punto
  // de la sidebar. Al cambiar de vista, el escenario vuelve arriba.
  const location = useLocation();
  useEffect(() => {
    const mod = moduloDePath(location.pathname);
    document.documentElement.style.setProperty('--accent-from', mod.from);
    document.documentElement.style.setProperty('--accent-to', mod.to);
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
          <Sidebar colapsada={colapsada} abierta={menuAbierto} onCerrar={() => setMenuAbierto(false)} onAlternar={alternar} />
          {menuAbierto && <div className="tg-capa lg:hidden !z-40" onClick={() => setMenuAbierto(false)} aria-hidden="true" />}
          <main className="tg-escenario" id="contenido">
            <div className="tg-escenario-scroll" ref={escenario}>{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
