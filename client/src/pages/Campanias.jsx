import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { dinero, fechaCorta, fechaInput } from '../utils/formato';
import { Plus, Trash2, X } from 'lucide-react';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, BotonesFila, Confirmar, CalcDropdown, CALCULOS, Segmentado, Interruptor } from '../components/ui/Basicos';

const aGTQ = (m, moneda, tc) => (moneda === 'USD' ? Number(m || 0) * tc : Number(m || 0));
// Estado → tono del badge (FINALIZADA queda neutro)
const TONO_ESTADO = { ACTIVA: 'success', PAUSADA: 'warning' };
const nombreEstado = (e) => e.charAt(0) + e.slice(1).toLowerCase();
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
      <Titulo
        descripcion="Campañas de cada pauta: presupuesto, leads y estado."
        accion={puedeEditar && <button className="boton" onClick={() => { setError(null); setEditando(vacia()); }}><Plus aria-hidden="true" /> Nueva campaña</button>}
      >
        Campañas
      </Titulo>

      <div className="tg-filtros">
        <div className="w-full">
          <Segmentado
            etiqueta="Estado de la campaña"
            valor={estado}
            onCambiar={setEstado}
            opciones={['TODAS', 'ACTIVA', 'PAUSADA', 'FINALIZADA'].map((v) => ({ valor: v, etiqueta: v === 'TODAS' ? 'Todas' : nombreEstado(v) }))}
          />
        </div>
        <div>
          <label className="etiqueta" htmlFor="campanias-pauta">Pauta</label>
          <select id="campanias-pauta" className="campo max-w-[260px]" value={pautaFiltro} onChange={(e) => setPautaFiltro(e.target.value)}>
            <option value="">Todas las pautas</option>
            {pautas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </div>
        <div><label className="etiqueta" htmlFor="campanias-desde">Inicia desde</label><input id="campanias-desde" type="date" className="campo" value={desde} onChange={(e) => setDesde(e.target.value)} /></div>
        <div><label className="etiqueta" htmlFor="campanias-hasta">Inicia hasta</label><input id="campanias-hasta" type="date" className="campo" value={hasta} onChange={(e) => setHasta(e.target.value)} /></div>
        {hayFiltros && <button className="tg-boton-texto" onClick={limpiar}><X className="w-4 h-4" aria-hidden="true" /> Limpiar filtros</button>}
      </div>

      {campanias.length === 0 ? <Vacio>No hay campañas con estos filtros.</Vacio> : (
        <Tabla
          columnas={['Campaña', 'Inicio', 'Fin', 'Presupuesto', 'Leads', 'Estado', '']}
          pie={(
            <tr>
              <td colSpan={3} className="px-4 py-2.5 text-right text-tg-muted whitespace-nowrap">{campanias.length} {campanias.length === 1 ? 'campaña' : 'campañas'}</td>
              <td className="px-4 py-2.5">
                <CalcDropdown calculo={calculo} setCalculo={setCalculo}>
                  <span className="block text-xs font-medium text-tg-muted">{CALCULOS[calculo].etiqueta}</span>
                  <span className="block font-bold text-tg-ink whitespace-nowrap">{dinero(valorResumen, 'GTQ')}</span>
                </CalcDropdown>
              </td>
              <td className="px-4 py-2.5">
                <CalcDropdown calculo={calculoLeads} setCalculo={setCalculoLeads}>
                  <span className="block text-xs font-medium text-tg-muted">{CALCULOS[calculoLeads].etiqueta} leads</span>
                  <span className="block font-bold text-tg-ink whitespace-nowrap">{Math.round(valorLeads).toLocaleString('es-GT')}</span>
                </CalcDropdown>
              </td>
              <td colSpan={2} />
            </tr>
          )}
        >
          {campanias.map((c) => (
            <Fila key={c.id} onClick={puedeEditar ? () => { setError(null); setEditando({ ...c, fechaInicio: fechaInput(c.fechaInicio), fechaFin: fechaInput(c.fechaFin) }); } : undefined}>
              <Celda className="min-w-[180px]">
                <span className="font-semibold">{c.nombre}</span>
                <div className="text-xs mt-0.5">
                  <button type="button" className="tg-enlace" onClick={(e) => { e.stopPropagation(); navigate(`/pautas/${c.pautaId}`); }}>{c.pauta.nombre}</button>
                </div>
              </Celda>
              <Celda className="whitespace-nowrap">{fechaCorta(c.fechaInicio)}</Celda>
              <Celda className="whitespace-nowrap">{c.fechaFin ? fechaCorta(c.fechaFin) : '—'}</Celda>
              <Celda className="font-semibold whitespace-nowrap">{dinero(c.presupuesto, c.moneda)}</Celda>
              <Celda className="tabular-nums">{c.leads}</Celda>
              <Celda>
                {puedeEditar ? (
                  <Interruptor
                    activo={c.estado === 'ACTIVA'}
                    etiquetas={['Activa', c.estado === 'FINALIZADA' ? 'Finalizada' : 'Inactiva']}
                    titulo={c.estado === 'ACTIVA' ? 'Marcar como inactiva' : 'Marcar como activa'}
                    onCambiar={() => cambiarEstado.mutate({ c, estado: c.estado === 'ACTIVA' ? 'PAUSADA' : 'ACTIVA' })}
                  />
                ) : (
                  <Badge tono={TONO_ESTADO[c.estado]}>{nombreEstado(c.estado)}</Badge>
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
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-3">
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
              {editando.id ? <button type="button" className="tg-boton-texto" data-tono="danger" onClick={() => { setEliminando(editando); setEditando(null); }}><Trash2 className="w-4 h-4" aria-hidden="true" /> Eliminar</button> : <span />}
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
