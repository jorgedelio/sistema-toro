import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Avatar } from './layout/MenuUsuario';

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
          className="campo !rounded-xl resize-none"
          rows={3}
          maxLength={MAX}
          placeholder="Escribe una nota..."
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        <div className="flex items-center justify-between mt-2">
          <span className="text-xs text-neutral-500">{texto.length}/{MAX}</span>
          <button className="boton !py-1.5 text-sm" disabled={!texto.trim() || crear.isPending} onClick={() => crear.mutate()}>
            Agregar nota
          </button>
        </div>
      </div>

      {/* Lista */}
      {notas.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-sm text-neutral-500">
          <IconoNota className="w-7 h-7 opacity-50" />
          Sin notas. Escribe la primera nota sobre este {NOMBRE_ENTIDAD[entidadTipo] || 'registro'}.
        </div>
      ) : (
        <div className="space-y-2">
          {notas.map((n) => (
            <div
              key={n.id}
              className={`group relative rounded-xl p-3 ${n.fijada ? 'border-l-4 border-toro-naranja bg-neutral-50 dark:bg-neutral-900' : 'bg-neutral-100 dark:bg-neutral-900/60'}`}
            >
              <div className="flex items-start gap-3">
                <Avatar nombre={n.autorNombre} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold">{n.autorNombre}</span>
                    <span className="text-xs text-neutral-500">{fechaRelativa(n.creadoEn)}</span>
                    {n.editadoEn && <span className="text-xs text-neutral-500">(editado)</span>}
                    {n.fijada && <span title="Fijada">📌</span>}
                  </div>
                  {editandoId === n.id ? (
                    <div className="mt-2">
                      <textarea className="campo !rounded-xl resize-none" rows={3} maxLength={MAX} value={textoEdit} onChange={(e) => setTextoEdit(e.target.value)} />
                      <div className="flex gap-2 mt-2">
                        <button className="boton !py-1 text-sm" disabled={!textoEdit.trim() || actualizar.isPending} onClick={() => actualizar.mutate({ id: n.id, contenido: textoEdit })}>Guardar</button>
                        <button className="boton-secundario !py-1 text-sm" onClick={() => setEditandoId(null)}>Cancelar</button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm mt-1 whitespace-pre-wrap break-words">{n.contenido}</p>
                  )}
                </div>

                {/* Menú de 3 puntos */}
                <div className="relative">
                  <button
                    className="opacity-0 group-hover:opacity-100 transition px-1.5 py-0.5 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                    onClick={() => setMenuAbierto(menuAbierto === n.id ? null : n.id)}
                    aria-label="Opciones de la nota"
                  >⋯</button>
                  {menuAbierto === n.id && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setMenuAbierto(null)} />
                      <div className="absolute right-0 mt-1 z-20 min-w-[150px] rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-lg py-1 text-sm">
                        <button className="block w-full text-left px-3 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-900" onClick={() => actualizar.mutate({ id: n.id, fijada: !n.fijada })}>
                          {n.fijada ? 'Desfijar nota' : 'Fijar nota'}
                        </button>
                        {puede(n) && (
                          <button className="block w-full text-left px-3 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-900" onClick={() => { setEditandoId(n.id); setTextoEdit(n.contenido); setMenuAbierto(null); }}>
                            Editar
                          </button>
                        )}
                        {puede(n) && (
                          <button className="block w-full text-left px-3 py-1.5 text-red-500 hover:bg-neutral-100 dark:hover:bg-neutral-900" onClick={() => borrar.mutate(n.id)}>
                            Eliminar
                          </button>
                        )}
                      </div>
                    </>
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
