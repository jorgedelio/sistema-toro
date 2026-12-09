import { useId, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { dinero, ETAPAS_VENTA } from '../utils/formato';
import { X } from 'lucide-react';
import { ESTADOS, ESTADO_TONO } from '../utils/estadosContacto';
import { Campo, Badge, Cajon } from './ui/Basicos';
import { Flotante, enfocarItem } from './ui/Capas';

const ETAPA_NOMBRE = Object.fromEntries(ETAPAS_VENTA.map((e) => [e.id, e.nombre]));

// Panel lateral deslizable de un contacto (mismo patrón que el de Ventas).
export default function PanelContacto({ contacto: c, empresas, onCerrar }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    nombre: c.nombre || '', correo: c.correo || '', telefono: c.telefono || '',
    empresaId: c.empresaId ?? '', notas: c.notas || '', estado: c.estado,
  });
  const [buscaOport, setBuscaOport] = useState('');
  const anclaOport = useRef(null);
  const entradaOport = useRef(null);
  const idOport = useId();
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
    <Cajon
      titulo={f.nombre || 'Contacto'}
      onCerrar={onCerrar}
      extra={(
        <div className="flex flex-wrap items-center gap-2">
          <Badge tono={ESTADO_TONO[f.estado]}>{f.estado}</Badge>
          <select className="tg-pildora-select" aria-label="Cambiar estado" value={f.estado} onChange={(e) => cambiarEstado(e.target.value)}>
            {ESTADOS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      )}
    >
      <div className="space-y-6">
        <section className="space-y-3">
          <h3 className="tg-rotulo">Resumen</h3>
          <Campo etiqueta="Nombre"><input className="campo" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></Campo>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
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
        </section>

        <section className="space-y-2 pt-5 border-t border-tg-line">
          <h3 className="tg-rotulo">Oportunidades asociadas</h3>
          {asociadas.length === 0 ? (
            <p className="text-sm text-tg-muted">Sin oportunidades asociadas.</p>
          ) : (
            <div className="space-y-1.5">
              {asociadas.map((o) => (
                <div key={o.id} className="tg-item justify-between">
                  <span className="min-w-0">
                    <span className="font-medium truncate block">{o.nombre}</span>
                    <span className="text-xs text-tg-muted">{ETAPA_NOMBRE[o.etapa] || o.etapa} · {valorOport(o)}</span>
                  </span>
                  <button type="button" className="tg-icono-boton chico hover:!text-tg-danger" title="Desasociar" aria-label={`Desasociar ${o.nombre}`} onClick={() => desasociar.mutate(o.id)}><X /></button>
                </div>
              ))}
            </div>
          )}
          <div className="relative" ref={anclaOport}>
            <input
              ref={entradaOport} className="campo" role="combobox" aria-autocomplete="list"
              aria-expanded={!!buscaOport} aria-controls={buscaOport ? idOport : undefined}
              aria-label="Buscar oportunidad para asociar" placeholder="Buscar oportunidad para asociar…"
              value={buscaOport} onChange={(e) => setBuscaOport(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'ArrowDown' && buscaOport) { e.preventDefault(); enfocarItem(document.getElementById(idOport)); } }}
            />
            {buscaOport && (
              <Flotante ancla={anclaOport} id={idOport} role="listbox" etiqueta="Oportunidades" ancho="ancla" enfocar={false} entrada={entradaOport} onCerrar={() => setBuscaOport('')} className="max-h-52 p-1.5">
                {candidatas.length === 0 ? (
                  <div className="px-3 py-2 text-sm text-tg-muted">Sin resultados.</div>
                ) : candidatas.map((o) => (
                  <button key={o.id} type="button" role="option" aria-selected="false" onClick={() => asociar.mutate(o.id)} className="tg-menu-item justify-between">
                    <span className="truncate">{o.nombre}</span>
                    <span className="text-xs text-tg-muted shrink-0">{ETAPA_NOMBRE[o.etapa] || o.etapa}</span>
                  </button>
                ))}
              </Flotante>
            )}
          </div>
        </section>
      </div>
    </Cajon>
  );
}
