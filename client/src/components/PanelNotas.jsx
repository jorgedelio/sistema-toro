import { useId, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { MoreHorizontal, Pin } from 'lucide-react';
import { Avatar } from './layout/MenuUsuario';
import { Flotante } from './ui/Capas';

const MAX = 2000;
const NOMBRE_ENTIDAD = { PROYECTO: 'proyecto', CLIENTE: 'cliente', FACTURA: 'factura', COTIZACION: 'cotización' };

// Fecha relativa: "hace X min/horas", "ayer", "hace X días", o "DD MMM YYYY" para fechas antiguas.
function fechaRelativa(iso) {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const horas = Math.floor(min / 60);
  if (horas < 24) return `hace ${horas} ${horas === 1 ? 'hora' : 'horas'}`;
  const dias = Math.floor(horas / 24);
  if (dias === 1) return 'ayer';
  if (dias < 7) return `hace ${dias} días`;
  return d.toLocaleDateString('es-GT', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function IconoNota({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" />
      <path d="M9 13h6" /><path d="M9 17h4" />
    </svg>
  );
}

export default function PanelNotas({ entidadTipo, entidadId }) {
  const qc = useQueryClient();
  const { usuario, esAdmin } = useAuth();
  const [texto, setTexto] = useState('');
  const [menuAbierto, setMenuAbierto] = useState(null);
  const anclaMenu = useRef(null); // botón de la nota con el menú abierto
  const idMenu = useId();
  const [editandoId, setEditandoId] = useState(null);
  const [textoEdit, setTextoEdit] = useState('');

  const clave = ['notas', entidadTipo, entidadId];
  const { data: notas = [] } = useQuery({
    queryKey: clave,
    queryFn: () => api.get('/notas', { params: { entidadTipo, entidadId } }).then((r) => r.data),
    enabled: !!entidadId,
  });
  const recargar = () => qc.invalidateQueries({ queryKey: clave });

  const crear = useMutation({
    mutationFn: () => api.post('/notas', { contenido: texto.trim(), entidadTipo, entidadId }),
    onSuccess: () => { setTexto(''); recargar(); },
  });
  const actualizar = useMutation({
    mutationFn: ({ id, ...body }) => api.patch(`/notas/${id}`, body),
    onSuccess: () => { setEditandoId(null); setMenuAbierto(null); recargar(); },
  });
  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/notas/${id}`),
    onSuccess: () => { setMenuAbierto(null); recargar(); },
  });

  const puede = (n) => n.autorId === usuario?.id || esAdmin;

  return (
    <div>
      {/* Nueva nota */}
      <div className="tarjeta mb-3">
        <textarea
          className="campo resize-none"
          aria-label="Nueva nota"
          rows={3}
          maxLength={MAX}
          placeholder="Escribe una nota..."
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        <div className="flex items-center justify-between mt-2">
          <span className="text-xs text-tg-muted">{texto.length}/{MAX}</span>
          <button className="boton" disabled={!texto.trim() || crear.isPending} onClick={() => crear.mutate()}>
            Agregar nota
          </button>
        </div>
      </div>

      {/* Lista */}
      {notas.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-sm text-tg-muted">
          <IconoNota className="w-7 h-7 opacity-50" />
          Sin notas. Escribe la primera nota sobre este {NOMBRE_ENTIDAD[entidadTipo] || 'registro'}.
        </div>
      ) : (
        <div className="space-y-2">
          {notas.map((n) => (
            <div
              key={n.id}
              className="group relative tg-item !items-start !p-3"
              data-fijada={n.fijada ? '' : undefined}
            >
              <div className="flex items-start gap-3">
                <Avatar nombre={n.autorNombre} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold">{n.autorNombre}</span>
                    <span className="text-xs text-tg-muted">{fechaRelativa(n.creadoEn)}</span>
                    {n.editadoEn && <span className="text-xs text-tg-muted">(editado)</span>}
                    {n.fijada && <span role="img" title="Fijada" aria-label="Fijada" className="text-tg-accent-text"><Pin className="w-3.5 h-3.5" aria-hidden="true" /></span>}
                  </div>
                  {editandoId === n.id ? (
                    <div className="mt-2">
                      <textarea className="campo resize-none" aria-label="Editar nota" rows={3} maxLength={MAX} value={textoEdit} onChange={(e) => setTextoEdit(e.target.value)} />
                      <div className="flex gap-2 mt-2">
                        <button className="boton" disabled={!textoEdit.trim() || actualizar.isPending} onClick={() => actualizar.mutate({ id: n.id, contenido: textoEdit })}>Guardar</button>
                        <button className="boton-secundario" onClick={() => setEditandoId(null)}>Cancelar</button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm mt-1 whitespace-pre-wrap break-words">{n.contenido}</p>
                  )}
                </div>

                {/* Menú de 3 puntos */}
                <div className="relative">
                  <button
                    ref={menuAbierto === n.id ? anclaMenu : undefined}
                    aria-controls={menuAbierto === n.id ? idMenu : undefined}
                    className="tg-icono-boton chico tg-revelar -my-1"
                    onClick={() => setMenuAbierto(menuAbierto === n.id ? null : n.id)}
                    aria-label="Opciones de la nota"
                    aria-haspopup="menu"
                    aria-expanded={menuAbierto === n.id}
                  ><MoreHorizontal /></button>
                  {menuAbierto === n.id && (
                    <Flotante ancla={anclaMenu} id={idMenu} role="menu" etiqueta="Opciones de la nota" alinear="fin" onCerrar={() => setMenuAbierto(null)} className="min-w-[170px] p-1.5">
                      <button role="menuitem" className="tg-menu-item" onClick={() => actualizar.mutate({ id: n.id, fijada: !n.fijada })}>
                        {n.fijada ? 'Desfijar nota' : 'Fijar nota'}
                      </button>
                      {puede(n) && (
                        <button role="menuitem" className="tg-menu-item" onClick={() => { setEditandoId(n.id); setTextoEdit(n.contenido); setMenuAbierto(null); }}>
                          Editar
                        </button>
                      )}
                      {puede(n) && (
                        <button role="menuitem" className="tg-menu-item text-tg-danger" onClick={() => borrar.mutate(n.id)}>
                          Eliminar
                        </button>
                        )}
                    </Flotante>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
