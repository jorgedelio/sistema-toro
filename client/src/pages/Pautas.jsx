import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { dinero } from '../utils/formato';
import { Plus, X } from 'lucide-react';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Cargando, Vacio, ErrorAviso, BotonesFila, Confirmar, CalcDropdown, CALCULOS } from '../components/ui/Basicos';

export const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const aGTQ = (monto, moneda, tc) => (moneda === 'USD' ? Number(monto || 0) * tc : Number(monto || 0));

const nuevaPauta = (empresaId) => ({
  nombre: '', empresaId: empresaId || '', mes: new Date().getMonth() + 1, anio: new Date().getFullYear(),
  leads: '', pedidos: '', ventas: '', comision: '', meta: '', moneda: 'GTQ', campanias: [],
});

// Campos comunes de la pauta (compartidos por crear y editar)
function CamposPauta({ v, set, empresas, editando }) {
  return (
    <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-3">
      <div className="min-[480px]:col-span-2">
        <Campo etiqueta="Nombre de la pauta">
          <input className="campo" value={v.nombre} onChange={(e) => set({ ...v, nombre: e.target.value })} required />
        </Campo>
      </div>
      <Campo etiqueta="Empresa">
        <select className="campo" value={v.empresaId} onChange={(e) => set({ ...v, empresaId: Number(e.target.value) })} required>
          <option value="">— Elegir —</option>
          {empresas.map((em) => <option key={em.id} value={em.id}>{em.nombre}</option>)}
        </select>
      </Campo>
      <Campo etiqueta="Moneda">
        <select className="campo" value={v.moneda} onChange={(e) => set({ ...v, moneda: e.target.value })}>
          <option value="GTQ">GTQ</option>
          <option value="USD">USD</option>
        </select>
      </Campo>
      <Campo etiqueta="Mes">
        <select className="campo" value={v.mes} onChange={(e) => set({ ...v, mes: Number(e.target.value) })}>
          {MESES_LARGOS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
        </select>
      </Campo>
      <Campo etiqueta="Año">
        <input type="number" className="campo" value={v.anio} onChange={(e) => set({ ...v, anio: Number(e.target.value) })} />
      </Campo>
      {editando && (
        <Campo etiqueta="Leads">
          <input type="number" className="campo cursor-not-allowed" value={v.leads ?? 0} readOnly disabled />
          <p className="text-xs text-tg-muted mt-1">Suma automática de leads de campañas asociadas</p>
        </Campo>
      )}
      <Campo etiqueta="Pedidos"><input type="number" min="0" className="campo" value={v.pedidos} onChange={(e) => set({ ...v, pedidos: e.target.value })} /></Campo>
      <Campo etiqueta="Ventas"><input type="number" step="0.01" min="0" className="campo" value={v.ventas} onChange={(e) => set({ ...v, ventas: e.target.value })} /></Campo>
      <Campo etiqueta="Comisión"><input type="number" step="0.01" min="0" className="campo" value={v.comision} onChange={(e) => set({ ...v, comision: e.target.value })} /></Campo>
      <Campo etiqueta="Meta"><input type="number" step="0.01" min="0" className="campo" value={v.meta} onChange={(e) => set({ ...v, meta: e.target.value })} /></Campo>
    </div>
  );
}

export default function Pautas() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { puedeEditar } = useAuth();
  const { filtro, empresas, empresaId } = useEmpresa();
  const [anioFiltro, setAnioFiltro] = usePersistedState('pautas.anio', '');
  const [mesFiltro, setMesFiltro] = usePersistedState('pautas.mes', '');
  const [calculo, setCalculo] = usePersistedState('pautas.calculo', 'SUMA');
  const [calculoComision, setCalculoComision] = usePersistedState('pautas.calculoComision', 'SUMA');
  const [nuevo, setNuevo] = useState(null);
  const [editando, setEditando] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [error, setError] = useState(null);
  const [errorEliminar, setErrorEliminar] = useState(null);

  const params = { ...filtro };
  if (anioFiltro) params.anio = anioFiltro;
  if (mesFiltro) params.mes = mesFiltro;

  const { data: pautas, isLoading } = useQuery({
    queryKey: ['pautas', params],
    queryFn: () => api.get('/pautas', { params }).then((r) => r.data),
  });
  const { data: config } = useQuery({ queryKey: ['config'], queryFn: () => api.get('/config').then((r) => r.data) });
  const tipoCambio = Number(config?.tipoCambio) || 7.8;

  const recargar = () => qc.invalidateQueries({ queryKey: ['pautas'] });
  const crear = useMutation({
    mutationFn: (p) => api.post('/pautas', p),
    onSuccess: () => { recargar(); setNuevo(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const editar = useMutation({
    mutationFn: (p) => api.patch(`/pautas/${p.id}`, p),
    onSuccess: () => { recargar(); setEditando(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/pautas/${id}`),
    onSuccess: () => { recargar(); setEliminando(null); setErrorEliminar(null); },
    onError: (err) => setErrorEliminar(mensajeError(err)),
  });

  if (isLoading) return <Cargando />;

  const anios = [...new Set([...pautas.map((p) => p.anio), new Date().getFullYear()])].sort((a, b) => b - a);
  const valorResumen = CALCULOS[calculo].fn(pautas.map((p) => aGTQ(p.ventas, p.moneda, tipoCambio)));
  // Comisión (sin IVA) de las pautas visibles, con el cálculo elegido y respetando los filtros activos
  const valorComision = CALCULOS[calculoComision].fn(pautas.map((p) => aGTQ(p.comision, p.moneda, tipoCambio)));

  // Helpers para la sección de campañas asociadas (modal de creación)
  const setCampania = (i, campo, valor) => setNuevo({ ...nuevo, campanias: nuevo.campanias.map((c, j) => (j === i ? { ...c, [campo]: valor } : c)) });
  const agregarCampania = () => setNuevo({ ...nuevo, campanias: [...nuevo.campanias, { nombre: '', presupuesto: '', fechaInicio: '' }] });
  const quitarCampania = (i) => setNuevo({ ...nuevo, campanias: nuevo.campanias.filter((_, j) => j !== i) });

  return (
    <div>
      <Titulo
        descripcion="Inversión publicitaria por mes: leads, pedidos, ventas y comisión contra la meta."
        accion={puedeEditar && <button className="boton" onClick={() => { setError(null); setNuevo(nuevaPauta(empresaId)); }}><Plus aria-hidden="true" /> Nueva pauta</button>}
      >
        Pautas
      </Titulo>

      <div className="tg-filtros">
        <div>
          <label className="etiqueta" htmlFor="pautas-anio">Año</label>
          <select id="pautas-anio" className="campo" value={anioFiltro} onChange={(e) => setAnioFiltro(e.target.value)}>
            <option value="">Todos</option>
            {anios.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta" htmlFor="pautas-mes">Mes</label>
          <select id="pautas-mes" className="campo" value={mesFiltro} onChange={(e) => setMesFiltro(e.target.value)}>
            <option value="">Todos</option>
            {MESES_LARGOS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
          </select>
        </div>
      </div>

      {pautas.length === 0 ? <Vacio>Sin pautas. Crea una para empezar a medir tu marketing.</Vacio> : (
        <Tabla
          columnas={['Pauta', 'Período', 'Leads', 'Pedidos', 'Ventas', 'Comisión sin IVA', 'Meta', '']}
          pie={(
            <tr>
              <td colSpan={4} className="px-4 py-2.5 text-right text-tg-muted whitespace-nowrap">
                {pautas.length} {pautas.length === 1 ? 'pauta' : 'pautas'}
              </td>
              <td className="px-4 py-2.5">
                <CalcDropdown calculo={calculo} setCalculo={setCalculo}>
                  <span className="block text-xs font-medium text-tg-muted">{CALCULOS[calculo].etiqueta} ventas</span>
                  <span className="block font-bold text-tg-ink whitespace-nowrap">{dinero(valorResumen, 'GTQ')}</span>
                </CalcDropdown>
              </td>
              <td className="px-4 py-2.5">
                <CalcDropdown calculo={calculoComision} setCalculo={setCalculoComision}>
                  <span className="block text-xs font-medium text-tg-muted">{CALCULOS[calculoComision].etiqueta} comisión</span>
                  <span className="block font-bold text-tg-ink whitespace-nowrap">{dinero(valorComision, 'GTQ')}</span>
                </CalcDropdown>
              </td>
              <td colSpan={2} />
            </tr>
          )}
        >
          {pautas.map((p) => (
            <Fila key={p.id} onClick={() => navigate(`/pautas/${p.id}`)}>
              <Celda className="min-w-[170px]">
                <span className="font-semibold">{p.nombre}</span>
                <div className="text-xs text-tg-muted mt-0.5">{p.empresa.nombre}</div>
              </Celda>
              <Celda className="whitespace-nowrap">{MESES_LARGOS[p.mes - 1]} {p.anio}</Celda>
              <Celda className="tabular-nums">{p.leads}</Celda>
              <Celda className="tabular-nums">{p.pedidos}</Celda>
              <Celda className="font-semibold whitespace-nowrap">{dinero(p.ventas, p.moneda)}</Celda>
              <Celda className="whitespace-nowrap">{Number(p.comision) ? dinero(p.comision, p.moneda) : '—'}</Celda>
              <Celda className="whitespace-nowrap">{dinero(p.meta, p.moneda)}</Celda>
              <Celda>{puedeEditar && <BotonesFila onEditar={() => { setError(null); setEditando({ ...p, empresaId: p.empresaId, ventas: Number(p.ventas), comision: Number(p.comision), meta: Number(p.meta) }); }} onEliminar={() => { setErrorEliminar(null); setEliminando(p); }} />}</Celda>
            </Fila>
          ))}
        </Tabla>
      )}

      {/* Modal crear (con campañas asociadas) */}
      <Modal abierto={!!nuevo} titulo="Nueva pauta" onCerrar={() => setNuevo(null)} ancho="max-w-xl">
        {nuevo && (
          <form onSubmit={(e) => { e.preventDefault(); crear.mutate(nuevo); }} className="space-y-3">
            <ErrorAviso error={error} />
            <CamposPauta v={nuevo} set={setNuevo} empresas={empresas} />

            {/* Campañas asociadas */}
            <div className="tg-hundida p-3">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="font-semibold text-sm">Campañas asociadas</span>
                <button type="button" className="tg-boton-texto chico" onClick={agregarCampania}><Plus className="w-3.5 h-3.5" aria-hidden="true" /> Campaña</button>
              </div>
              {nuevo.campanias.length === 0
                ? <p className="text-xs text-tg-muted">Opcional. Agrega campañas con el botón Campaña.</p>
                : nuevo.campanias.map((c, i) => (
                  <div key={i} className="grid grid-cols-2 sm:grid-cols-[1fr_120px_150px_40px] gap-2 mb-2 items-center">
                    <input className="campo col-span-2 sm:col-span-1" aria-label={`Campaña ${i + 1}: nombre`} placeholder="Nombre de campaña" value={c.nombre} onChange={(e) => setCampania(i, 'nombre', e.target.value)} />
                    <input type="number" step="0.01" min="0" className="campo" aria-label={`Campaña ${i + 1}: presupuesto`} placeholder={`Presup. (${nuevo.moneda})`} value={c.presupuesto} onChange={(e) => setCampania(i, 'presupuesto', e.target.value)} />
                    <input type="date" className="campo" aria-label={`Campaña ${i + 1}: inicio`} value={c.fechaInicio} onChange={(e) => setCampania(i, 'fechaInicio', e.target.value)} />
                    <button type="button" className="tg-icono-boton chico hover:!text-tg-danger" title="Quitar campaña" aria-label={`Quitar campaña ${i + 1}`} onClick={() => quitarCampania(i)}><X /></button>
                  </div>
                ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="boton-secundario" onClick={() => setNuevo(null)}>Cancelar</button>
              <button className="boton" disabled={crear.isPending}>Crear pauta</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal editar */}
      <Modal abierto={!!editando} titulo="Editar pauta" onCerrar={() => setEditando(null)} ancho="max-w-xl">
        {editando && (
          <form onSubmit={(e) => { e.preventDefault(); editar.mutate(editando); }} className="space-y-3">
            <ErrorAviso error={error} />
            <CamposPauta v={editando} set={setEditando} empresas={empresas} editando />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="boton-secundario" onClick={() => setEditando(null)}>Cancelar</button>
              <button className="boton" disabled={editar.isPending}>Guardar</button>
            </div>
          </form>
        )}
      </Modal>

      <Confirmar
        abierto={!!eliminando}
        mensaje={eliminando ? `Se enviará la pauta "${eliminando.nombre}" a la papelera.` : ''}
        onCerrar={() => { setEliminando(null); setErrorEliminar(null); }}
        onConfirmar={() => borrar.mutate(eliminando.id)}
        pendiente={borrar.isPending}
        error={errorEliminar}
      />
    </div>
  );
}
