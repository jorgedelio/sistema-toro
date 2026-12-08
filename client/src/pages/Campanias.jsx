import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { dinero, fechaCorta, fechaInput } from '../utils/formato';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, BotonesFila, Confirmar, CalcDropdown, CALCULOS } from '../components/ui/Basicos';

const aGTQ = (m, moneda, tc) => (moneda === 'USD' ? Number(m || 0) * tc : Number(m || 0));
const ESTADOS = { ACTIVA: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300', PAUSADA: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300', FINALIZADA: 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400' };
const vacia = () => ({ nombre: '', pautaId: '', presupuesto: '', moneda: 'GTQ', leads: '', fechaInicio: new Date().toISOString().slice(0, 10), fechaFin: '', estado: 'ACTIVA' });

export default function Campanias() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { puedeEditar } = useAuth();
  const { filtro } = useEmpresa();
  const [pautaFiltro, setPautaFiltro] = usePersistedState('campanias.pauta', '');
  const [estado, setEstado] = usePersistedState('campanias.estado', 'TODAS');
  const [desde, setDesde] = usePersistedState('campanias.desde', '');
  const [hasta, setHasta] = usePersistedState('campanias.hasta', '');
  const [calculo, setCalculo] = usePersistedState('campanias.calculo', 'SUMA');
  const [calculoLeads, setCalculoLeads] = usePersistedState('campanias.calculoLeads', 'SUMA');
  const [editando, setEditando] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [error, setError] = useState(null);

  const params = { ...filtro };
  if (pautaFiltro) params.pautaId = pautaFiltro;
  if (estado !== 'TODAS') params.estado = estado;
  if (desde) params.desde = desde;
  if (hasta) params.hasta = hasta;

  const { data: campanias, isLoading } = useQuery({
    queryKey: ['campanias', params],
    queryFn: () => api.get('/campanias', { params }).then((r) => r.data),
  });
  const { data: pautas = [] } = useQuery({ queryKey: ['pautas', filtro], queryFn: () => api.get('/pautas', { params: filtro }).then((r) => r.data) });
  const { data: config } = useQuery({ queryKey: ['config'], queryFn: () => api.get('/config').then((r) => r.data) });
  const tipoCambio = Number(config?.tipoCambio) || 7.8;

  const guardar = useMutation({
    mutationFn: (c) => (c.id ? api.patch(`/campanias/${c.id}`, c) : api.post('/campanias', c)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['campanias'] }); setEditando(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/campanias/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['campanias'] }); setEliminando(null); },
  });
  // Activa/desactiva una campaña (toggle de estado, igual que el de Empresas)
  const cambiarEstado = useMutation({
    mutationFn: ({ c, estado }) => api.patch(`/campanias/${c.id}`, { ...c, estado }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['campanias'] }),
  });

  if (isLoading) return <Cargando />;

  const limpiar = () => { setPautaFiltro(''); setEstado('TODAS'); setDesde(''); setHasta(''); };
  const hayFiltros = pautaFiltro || estado !== 'TODAS' || desde || hasta;
  const valorResumen = CALCULOS[calculo].fn(campanias.map((c) => aGTQ(c.presupuesto, c.moneda, tipoCambio)));
  // Leads de las campañas visibles, con el cálculo elegido y respetando los filtros activos
  const valorLeads = CALCULOS[calculoLeads].fn(campanias.map((c) => Number(c.leads || 0)));

  return (
    <div>
      <Titulo accion={puedeEditar && <button className="boton" onClick={() => { setError(null); setEditando(vacia()); }}>+ Nueva campaña</button>}>
        Campañas
      </Titulo>

      {/* Filtros por estado */}
      <div className="flex flex-wrap gap-2 mb-3">
        {['TODAS', 'ACTIVA', 'PAUSADA', 'FINALIZADA'].map((v) => (
          <button key={v} onClick={() => setEstado(v)}
            style={estado === v ? { backgroundImage: 'var(--accent-grad)' } : undefined}
            className={`px-3.5 py-1.5 rounded-xl text-sm border transition ${estado === v ? 'text-white border-transparent shadow-suave' : 'border-neutral-200 dark:border-neutral-700 hover:border-[color:var(--accent-from)]'}`}>
            {v === 'TODAS' ? 'Todas' : v.charAt(0) + v.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3 mb-5">
        <div>
          <label className="etiqueta">Pauta</label>
          <select className="campo !w-auto" value={pautaFiltro} onChange={(e) => setPautaFiltro(e.target.value)}>
            <option value="">Todas las pautas</option>
            {pautas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </div>
        <div><label className="etiqueta">Inicia desde</label><input type="date" className="campo !w-auto" value={desde} onChange={(e) => setDesde(e.target.value)} /></div>
        <div><label className="etiqueta">Inicia hasta</label><input type="date" className="campo !w-auto" value={hasta} onChange={(e) => setHasta(e.target.value)} /></div>
        {hayFiltros && <button className="boton-secundario" onClick={limpiar}>Limpiar filtros</button>}
      </div>

      {campanias.length === 0 ? <Vacio>No hay campañas con estos filtros.</Vacio> : (
        <Tabla
          columnas={['Descripción', 'Pauta', 'Fecha inicio', 'Fecha fin', 'Presupuesto', 'Leads', 'Estado', '']}
          pie={(
            <tr>
              <td colSpan={4} className="px-4 py-2.5 text-right text-neutral-500 whitespace-nowrap">{campanias.length} {campanias.length === 1 ? 'campaña' : 'campañas'}</td>
              <td className="px-4 py-2.5">
                <CalcDropdown calculo={calculo} setCalculo={setCalculo}>
                  <span className="text-[10px] uppercase tracking-wide text-neutral-500 block">{CALCULOS[calculo].etiqueta}</span>
                  <span className="font-bold text-[color:var(--accent-from)] whitespace-nowrap">{dinero(valorResumen, 'GTQ')}</span>
                </CalcDropdown>
              </td>
              <td className="px-4 py-2.5">
                <CalcDropdown calculo={calculoLeads} setCalculo={setCalculoLeads}>
                  <span className="text-[10px] uppercase tracking-wide text-neutral-500 block">{CALCULOS[calculoLeads].etiqueta} leads</span>
                  <span className="font-bold text-[color:var(--accent-from)] whitespace-nowrap">{Math.round(valorLeads).toLocaleString('es-GT')}</span>
                </CalcDropdown>
              </td>
              <td colSpan={2} />
            </tr>
          )}
        >
          {campanias.map((c) => (
            <Fila key={c.id} onClick={puedeEditar ? () => { setError(null); setEditando({ ...c, fechaInicio: fechaInput(c.fechaInicio), fechaFin: fechaInput(c.fechaFin) }); } : undefined}>
              <Celda className="font-semibold">{c.nombre}</Celda>
              <Celda><button type="button" className="text-[color:var(--accent-from)] hover:underline" onClick={(e) => { e.stopPropagation(); navigate(`/pautas/${c.pautaId}`); }}>{c.pauta.nombre}</button></Celda>
              <Celda>{fechaCorta(c.fechaInicio)}</Celda>
              <Celda>{c.fechaFin ? fechaCorta(c.fechaFin) : '—'}</Celda>
              <Celda className="font-semibold">{dinero(c.presupuesto, c.moneda)}</Celda>
              <Celda>{c.leads}</Celda>
              <Celda>
                {puedeEditar ? (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={c.estado === 'ACTIVA'}
                    onClick={(ev) => { ev.stopPropagation(); cambiarEstado.mutate({ c, estado: c.estado === 'ACTIVA' ? 'PAUSADA' : 'ACTIVA' }); }}
                    className="flex items-center gap-2 text-sm select-none"
                    title={c.estado === 'ACTIVA' ? 'Marcar como inactiva' : 'Marcar como activa'}
                  >
                    <span className={`relative w-9 h-5 rounded-full transition ${c.estado === 'ACTIVA' ? '' : 'bg-neutral-300 dark:bg-neutral-700'}`} style={c.estado === 'ACTIVA' ? { backgroundImage: 'linear-gradient(135deg, #3b82f6, #1e40af)' } : undefined}>
                      <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${c.estado === 'ACTIVA' ? 'translate-x-4' : ''}`} />
                    </span>
                    <span className={c.estado === 'ACTIVA' ? '' : 'text-neutral-500'}>{c.estado === 'ACTIVA' ? 'Activa' : 'Inactiva'}</span>
                  </button>
                ) : (
                  <Badge clase={ESTADOS[c.estado]}>{c.estado}</Badge>
                )}
              </Celda>
              <Celda>{puedeEditar && <BotonesFila onEditar={() => { setError(null); setEditando({ ...c, fechaInicio: fechaInput(c.fechaInicio), fechaFin: fechaInput(c.fechaFin) }); }} onEliminar={() => setEliminando(c)} />}</Celda>
            </Fila>
          ))}
        </Tabla>
      )}

      <Modal abierto={!!editando} titulo={editando?.id ? 'Editar campaña' : 'Nueva campaña'} onCerrar={() => setEditando(null)} ancho="max-w-xl">
        {editando && (
          <form onSubmit={(e) => { e.preventDefault(); guardar.mutate({ ...editando, pautaId: Number(editando.pautaId) }); }} className="space-y-3">
            <ErrorAviso error={error} />
            <Campo etiqueta="Nombre de campaña">
              <input className="campo" value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} required />
            </Campo>
            <Campo etiqueta="Pauta asociada">
              <select className="campo" value={editando.pautaId} onChange={(e) => setEditando({ ...editando, pautaId: e.target.value })} required>
                <option value="">— Elegir pauta —</option>
                {pautas.map((p) => <option key={p.id} value={p.id}>{p.nombre} — {p.empresa.nombre}</option>)}
              </select>
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Presupuesto"><input type="number" step="0.01" min="0" className="campo" value={editando.presupuesto} onChange={(e) => setEditando({ ...editando, presupuesto: e.target.value })} required /></Campo>
              <Campo etiqueta="Moneda"><select className="campo" value={editando.moneda} onChange={(e) => setEditando({ ...editando, moneda: e.target.value })}><option value="GTQ">GTQ</option><option value="USD">USD</option></select></Campo>
              <Campo etiqueta="Leads"><input type="number" min="0" className="campo" value={editando.leads} onChange={(e) => setEditando({ ...editando, leads: e.target.value })} /></Campo>
              <Campo etiqueta="Estado">
                <select className="campo" value={editando.estado} onChange={(e) => setEditando({ ...editando, estado: e.target.value })}>
                  <option value="ACTIVA">Activa</option><option value="PAUSADA">Pausada</option><option value="FINALIZADA">Finalizada</option>
                </select>
              </Campo>
              <Campo etiqueta="Fecha inicio"><input type="date" className="campo" value={editando.fechaInicio} onChange={(e) => setEditando({ ...editando, fechaInicio: e.target.value })} required /></Campo>
              <Campo etiqueta="Fecha fin (opcional)"><input type="date" className="campo" value={editando.fechaFin || ''} onChange={(e) => setEditando({ ...editando, fechaFin: e.target.value })} /></Campo>
            </div>
            <div className="flex justify-between gap-2 pt-2">
              {editando.id ? <button type="button" className="text-red-500 text-sm hover:underline" onClick={() => { setEliminando(editando); setEditando(null); }}>Eliminar</button> : <span />}
              <div className="flex gap-2">
                <button type="button" className="boton-secundario" onClick={() => setEditando(null)}>Cancelar</button>
                <button className="boton" disabled={guardar.isPending}>Guardar</button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      <Confirmar
        abierto={!!eliminando}
        mensaje={eliminando ? `Se enviará la campaña "${eliminando.nombre}" a la papelera.` : ''}
        onCerrar={() => setEliminando(null)}
        onConfirmar={() => borrar.mutate(eliminando.id)}
        pendiente={borrar.isPending}
      />
    </div>
  );
}
