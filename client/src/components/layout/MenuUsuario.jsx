import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useFotoPerfil } from '../../hooks/useFotoPerfil';
import { Settings, LogOut, ChevronDown } from 'lucide-react';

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

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (ref.current && !ref.current.contains(e.target)) setAbierto(false); };
    window.addEventListener('mousedown', fuera);
    return () => window.removeEventListener('mousedown', fuera);
  }, [abierto]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="flex items-center gap-2 min-h-[44px] pl-1 pr-2 sm:pr-3 rounded-full border border-tg-line bg-tg-inner hover:bg-tg-raised transition-colors"
        title="Cuenta"
        aria-label={`Cuenta de ${usuario.nombre}`}
        aria-expanded={abierto}
      >
        <Avatar nombre={usuario.nombre} foto={foto} size="w-9 h-9 text-xs" />
        <span className="hidden xl:flex flex-col items-start leading-tight text-left">
          <span className="text-sm font-medium max-w-[140px] truncate">{usuario.nombre}</span>
          <span className="text-[11px] text-tg-muted">{usuario.rol}</span>
        </span>
        <ChevronDown className="w-4 h-4 text-tg-muted hidden sm:block" aria-hidden="true" />
      </button>

      {abierto && (
        <div className="tg-menu absolute right-0 mt-2 w-60 z-50 p-1.5">
          <div className="px-3 py-3 mb-1 border-b border-tg-line">
            <div className="text-sm font-semibold truncate">{usuario.nombre}</div>
            <div className="text-xs text-tg-muted truncate">{usuario.email}</div>
            <span className="tg-estado mt-2" data-tono="info">{usuario.rol}</span>
          </div>
          <button type="button" className="tg-menu-item" onClick={() => { setAbierto(false); navigate('/configuracion'); }}>
            <Settings className="w-4 h-4 text-tg-muted" aria-hidden="true" /> Configuración
          </button>
          <button type="button" className="tg-menu-item text-tg-danger" onClick={() => { setAbierto(false); logout(); navigate('/login'); }}>
            <LogOut className="w-4 h-4" aria-hidden="true" /> Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}
