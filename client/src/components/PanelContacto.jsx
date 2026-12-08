import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { dinero, ETAPAS_VENTA } from '../utils/formato';
import { ESTADOS, ESTADO_COLOR } from '../utils/estadosContacto';
import { Campo, Badge } from './ui/Basicos';

const ETAPA_NOMBRE = Object.fromEntries(ETAPAS_VENTA.map((e) => [e.id, e.nombre]));

// Panel lateral deslizable de un contacto (mismo patrón que el de Ventas).
export default function PanelContacto({ contacto: c, empresas, onCerrar }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    nombre: c.nombre || '', correo: c.correo || '', telefono: c.telefono || '',
    empresaId: c.empresaId ?? '', notas: c.notas || '', estado: c.estado,
  });
  const [buscaOport, setBuscaOport] = useState('');
  const recargar = () => qc.invalidateQueries({ queryKey: ['contactos'] });

  const { data: oportunidades = [] } = useQuery({ queryKey: ['oportunidades'], queryFn: () => api.get('/oportunidades').then((r) => r.data) });

  const guardar = useMutation({
    mutationFn: (extra = {}) => api.put(`/contactos/${c.id}`, { ...f, ...extra }),
    onSuccess: recargar,
  });
  const cambiarEstado = (estado) => { setF((p) => ({ ...p, estado })); guardar.mutate({ estado }); };

  const asociar = useMutation({
    mutationFn: (oportunidadId) => api.post(`/oportunidades/${oportunidadId}/contactos`, { contactoId: c.id }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['oportunidades'] }); setBuscaOport(''); },
  });
  const desasociar = useMutation({
    mutationFn: (oportunidadId) => api.delete(`/oportunidades/${oportunidadId}/contactos/${c.id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['oportunidades'] }),
  });

  const idContacto = (co) => co.contactoId || co.contacto?.id;
  const asociadas = oportunidades.filter((o) => (o.contactos || []).some((co) => idContacto(co) === c.id));
  const candidatas = buscaOport
    ? oportunidades.filter((o) => !asociadas.includes(o) && o.nombre.toLowerCase().includes(buscaOport.toLowerCase())).slice(0, 8)
    : [];

  const valorOport = (o) => dinero(Number(o.valorEstimado || 0) * (o.moneda === 'USD' ? 7.8 : 1));

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/30" onClick={onCerrar} />
      <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[40%] sm:min-w-[420px] bg-white dark:bg-neutral-950 shadow-2xl flex flex-col animate-[deslizar_.2s_ease-out]">
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="!text-xl truncate">{f.nombre || 'Contacto'}</h2>
            <div className="mt-1"><Badge clase={ESTADO_COLOR[f.estado] || ESTADO_COLOR.Nuevo}>{f.estado}</Badge></div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <select className="campo !w-auto text-sm !py-1" value={f.estado} onChange={(e) => cambiarEstado(e.target.value)} title="Cambiar estado">
              {ESTADOS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <button onClick={onCerrar} className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 text-xl leading-none">✕</button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Resumen */}
          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-neutral-400">Resumen</div>
            <Campo etiqueta="Nombre"><input className="campo" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Correo"><input type="email" className="campo" value={f.correo} onChange={(e) => setF({ ...f, correo: e.target.value })} /></Campo>
              <Campo etiqueta="Teléfono"><input className="campo" value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} /></Campo>
            </div>
            <Campo etiqueta="Empresa">
              <select className="campo" value={f.empresaId} onChange={(e) => setF({ ...f, empresaId: e.target.value })}>
                <option value="">— Sin empresa —</option>
                {empresas.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              </select>
            </Campo>
            <Campo etiqueta="Notas"><textarea className="campo" rows={3} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} /></Campo>
            <button className="boton" disabled={guardar.isPending} onClick={() => guardar.mutate()}>Guardar cambios</button>
          </div>

          {/* Oportunidades asociadas */}
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-neutral-400">Oportunidades asociadas</div>
            {asociadas.length === 0 ? (
              <p className="text-sm text-neutral-500">Sin oportunidades asociadas.</p>
            ) : (
              <div className="space-y-1">
                {asociadas.map((o) => (
                  <div key={o.id} className="flex items-center justify-between gap-2 text-sm rounded-lg px-2 py-1.5 bg-neutral-50 dark:bg-neutral-900/50">
                    <span className="min-w-0">
                      <span className="font-medium truncate block">{o.nombre}</span>
                      <span className="text-xs text-neutral-500">{ETAPA_NOMBRE[o.etapa] || o.etapa} · {valorOport(o)}</span>
                    </span>
                    <button type="button" className="shrink-0 text-neutral-400 hover:text-red-500" title="Desasociar" onClick={() => desasociar.mutate(o.id)}>✕</button>
                  </div>
                ))}
              </div>
            )}
            <div className="relative">
              <input className="campo !py-1.5 text-sm" placeholder="Buscar oportunidad…" value={buscaOport} onChange={(e) => setBuscaOport(e.target.value)} />
              {buscaOport && (
                <div className="absolute z-20 left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-lg">
                  {candidatas.length === 0 ? (
                    <div className="px-3 py-2 text-sm text-neutral-500">Sin resultados.</div>
                  ) : candidatas.map((o) => (
                    <button key={o.id} type="button" onClick={() => asociar.mutate(o.id)} className="w-full flex items-center justify-between gap-2 text-left px-3 py-1.5 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-900">
                      <span className="truncate">{o.nombre}</span>
                      <span className="text-xs text-neutral-500 shrink-0">{ETAPA_NOMBRE[o.etapa] || o.etapa}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
