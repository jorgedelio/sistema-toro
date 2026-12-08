import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useFotoPerfil } from '../../hooks/useFotoPerfil';

// Iniciales para el avatar (ej. "Jorge Delio" → "JD")
const iniciales = (nombre = '') =>
  nombre.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';

// Avatar reutilizable: foto circular si hay, si no iniciales con gradiente de marca
export function Avatar({ nombre, foto, size = 'w-7 h-7 text-xs' }) {
  if (foto) {
    return <img src={foto} alt={nombre} className={`${size} rounded-full object-cover`} />;
  }
  return (
    <span className={`${size} grid place-items-center rounded-full bg-toro-naranja text-white font-bold`}>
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
        onClick={() => setAbierto((v) => !v)}
        className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:border-toro-naranja transition"
        title="Cuenta"
      >
        <Avatar nombre={usuario.nombre} foto={foto} />
        <span className="hidden sm:flex flex-col items-start leading-tight">
          <span className="text-sm font-medium">{usuario.nombre}</span>
          <span className="text-[10px] text-neutral-500">{usuario.rol}</span>
        </span>
        <span className="text-neutral-500 text-xs" aria-hidden="true">▾</span>
      </button>

      {abierto && (
        <div className="absolute right-0 mt-2 w-56 z-50 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800">
            <div className="text-sm font-medium truncate">{usuario.nombre}</div>
            <div className="text-xs text-neutral-500 truncate">{usuario.email}</div>
            <div className="mt-1 inline-block text-[10px] px-2 py-0.5 rounded-full bg-toro-naranja/15 text-toro-naranja-hondo dark:text-toro-naranja-claro font-semibold">{usuario.rol}</div>
          </div>
          <button
            className="flex items-center gap-2 w-full text-left px-4 py-2.5 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-900"
            onClick={() => { setAbierto(false); navigate('/configuracion'); }}
          >
            <span className="w-4 text-center">⚙</span> Configuración
          </button>
          <button
            className="flex items-center gap-2 w-full text-left px-4 py-2.5 text-sm text-red-600 hover:bg-neutral-100 dark:hover:bg-neutral-900"
            onClick={() => { setAbierto(false); logout(); navigate('/login'); }}
          >
            <span className="w-4 text-center">⏻</span> Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}
