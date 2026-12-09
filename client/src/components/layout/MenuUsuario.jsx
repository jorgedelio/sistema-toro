import { useId, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useFotoPerfil } from '../../hooks/useFotoPerfil';
import { Settings, LogOut, ChevronDown } from 'lucide-react';
import { Flotante } from '../ui/Capas';

// Iniciales para el avatar (ej. "Ana López" → "AL")
const iniciales = (nombre = '') =>
  nombre.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';

// Avatar reutilizable: foto circular si hay, si no iniciales con gradiente de marca
export function Avatar({ nombre, foto, size = 'w-7 h-7 text-xs' }) {
  if (foto) {
    return <img src={foto} alt={nombre} className={`${size} rounded-full object-cover`} />;
  }
  return (
    <span className={`${size} grid place-items-center rounded-full bg-tg-primary text-tg-primary-ink font-semibold`}>
      {iniciales(nombre)}
    </span>
  );
}

export default function MenuUsuario() {
  const { usuario, logout } = useAuth();
  const navigate = useNavigate();
  const foto = useFotoPerfil(usuario.id);
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  const id = useId();

  // El menú va en portal (Flotante): dentro de la barra, su backdrop-filter lo
  // dejaba debajo del escenario. En móvil se abre como hoja inferior.
  return (
    <div className="relative">
      <button
        ref={ref}
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="flex items-center gap-2 min-h-[44px] pl-1 pr-2 sm:pr-3 rounded-full border border-tg-line bg-tg-inner hover:bg-tg-raised transition-colors"
        title="Cuenta"
        aria-label={`Cuenta de ${usuario.nombre}`}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
      >
        <Avatar nombre={usuario.nombre} foto={foto} size="w-9 h-9 text-xs" />
        <span className="hidden xl:flex flex-col items-start leading-tight text-left">
          <span className="text-sm font-medium max-w-[140px] truncate">{usuario.nombre}</span>
          <span className="text-[11px] text-tg-muted">{usuario.rol}</span>
        </span>
        <ChevronDown className="w-4 h-4 text-tg-muted hidden sm:block" aria-hidden="true" />
      </button>

      {abierto && (
        <Flotante ancla={ref} id={id} role="menu" etiqueta="Cuenta" alinear="fin" hoja onCerrar={() => setAbierto(false)} className="w-60 p-1.5">
          <div className="px-3 py-3 mb-1 border-b border-tg-line">
            <div className="text-sm font-semibold truncate">{usuario.nombre}</div>
            <div className="text-xs text-tg-muted truncate">{usuario.email}</div>
            <span className="tg-estado mt-2" data-tono="info">{usuario.rol}</span>
          </div>
          <button type="button" role="menuitem" className="tg-menu-item" onClick={() => { setAbierto(false); navigate('/configuracion'); }}>
            <Settings className="w-4 h-4 text-tg-muted" aria-hidden="true" /> Configuración
          </button>
          <button type="button" role="menuitem" className="tg-menu-item text-tg-danger" onClick={() => { setAbierto(false); logout(); navigate('/login'); }}>
            <LogOut className="w-4 h-4" aria-hidden="true" /> Cerrar sesión
          </button>
        </Flotante>
      )}
    </div>
  );
}
