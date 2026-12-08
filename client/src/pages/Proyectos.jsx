import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { dinero, fechaCorta } from '../utils/formato';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, BotonesFila, Confirmar, CalcDropdown, CALCULOS } from '../components/ui/Basicos';
import DuplicarProyectoModal from '../components/DuplicarProyectoModal';

const ESTADOS = {
  ACTIVO: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  PAUSADO: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300',
  TERMINADO: 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400',
};

// Convierte un valor a GTQ para poder sumar/comparar proyectos en distintas monedas
const aGTQ = (monto, moneda, tipoCambio) => (moneda === 'USD' ? Number(monto || 0) * tipoCambio : Number(monto || 0));

export default function Proyectos() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { puedeEditar } = useAuth();
  const { filtro, empresas, empresaId } = useEmpresa();
  const [clienteFiltro, setClienteFiltro] = usePersistedState('proyectos.cliente', '');
  const [tipoFiltro, setTipoFiltro] = usePersistedState('proyectos.tipo', 'TODOS');
  const [soloActivos, setSoloActivos] = usePersistedState('proyectos.soloActivos', true);
  const [calculo, setCalculo] = usePersistedState('proyectos.calculo', 'SUMA');
  const [nuevo, setNuevo] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [duplicando, setDuplicando] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [error, setError] = useState(null);
  const [errorEliminar, setErrorEliminar] = useState(null);

  const { data: proyectos, isLoading } = useQuery({
    queryKey: ['proyectos', filtro],
    queryFn: () => api.get('/proyectos', { params: filtro }).then((r) => r.data),
  });
  const { data: clientes = [] } = useQuery({
    queryKey: ['clientes', {}],
    queryFn: () => api.get('/clientes').then((r) => r.data),
  });
  const { data: config } = useQuery({
    queryKey: ['config'],
    queryFn: () => api.get('/config').then((r) => r.data),
  });
  const tipoCambio = Number(config?.tipoCambio) || 7.8;

  const crear = useMutation({
    mutationFn: (p) => api.post('/proyectos', p),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['proyectos'] });
      setNuevo(null);
      setError(null);
      navigate(`/proyectos/${res.data.id}`);
    },
    onError: (err) => setError(mensajeError(err)),
  });

  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/proyectos/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['proyectos'] }); setEliminando(null); setErrorEliminar(null); },
    onError: (err) => setErrorEliminar(mensajeError(err)),
  });

  const abrirNuevo = () => setNuevo({
    nombre: '', empresaId: empresaId || empresas[0]?.id, clienteId: '', tipo: 'PROYECTO',
    valorTotal: '', moneda: 'GTQ', fechaInicio: new Date().toISOString().slice(0, 10),
    fechaFin: '', margenObjetivo: '', numEpisodios: '', notas: '',
    cuotas: [{ descripcion: 'Anticipo 50%', monto: '', fechaVencimiento: '' }, { descripcion: 'Saldo 50%', monto: '', fechaVencimiento: '' }],
  });

  // Abre el modal de nuevo proyecto prellenado (p. ej. desde el panel del Pipeline)
  useEffect(() => {
    const nuevoCliente = searchParams.get('nuevoCliente');
    if (!nuevoCliente) return;
    const emp = searchParams.get('empresaId');
    setNuevo({
      nombre: '', empresaId: emp ? Number(emp) : (empresaId || empresas[0]?.id), clienteId: Number(nuevoCliente), tipo: 'PROYECTO',
      valorTotal: '', moneda: 'GTQ', fechaInicio: new Date().toISOString().slice(0, 10),
      fechaFin: '', margenObjetivo: '', numEpisodios: '', notas: '',
      cuotas: [{ descripcion: 'Anticipo 50%', monto: '', fechaVencimiento: '' }, { descripcion: 'Saldo 50%', monto: '', fechaVencimiento: '' }],
    });
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setCuota = (i, campo, valor) => {
    const cuotas = nuevo.cuotas.map((c, j) => (j === i ? { ...c, [campo]: valor } : c));
    setNuevo({ ...nuevo, cuotas });
  };

  const repartirCuotas = () => {
    const total = Number(nuevo.valorTotal) || 0;
    const n = nuevo.cuotas.length || 1;
    const parte = Math.round((total / n) * 100) / 100;
    const cuotas = nuevo.cuotas.map((c, i) => ({
      ...c,
      monto: i === n - 1 ? Math.round((total - parte * (n - 1)) * 100) / 100 : parte,
    }));
    setNuevo({ ...nuevo, cuotas });
  };

  const clientesDeEmpresa = clientes.filter((c) => c.empresaId === Number(nuevo?.empresaId));

  if (isLoading) return <Cargando />;

  // Clientes que tienen proyectos (para el selector), ya filtrados por empresa
  const clientesConProyectos = [...new Map(
    proyectos.map((p) => [p.cliente.id, p.cliente])
  ).values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
  // Si el cliente elegido ya no tiene proyectos visibles (p. ej. cambió la empresa), se limpia
  if (clienteFiltro && !clientesConProyectos.some((c) => c.id === Number(clienteFiltro))) {
    setClienteFiltro('');
  }

  // Filtros combinables: solo proyectos activos + cliente, sobre los ya filtrados por empresa
  const filtrados = proyectos.filter((p) =>
    (!soloActivos || p.estado === 'ACTIVO') &&
    (!clienteFiltro || p.clienteId === Number(clienteFiltro)) &&
    (tipoFiltro === 'TODOS' || p.tipo === tipoFiltro));

  // Resumen: separamos valor único (PROYECTO) de mensualidades (RECURRENTE) porque
  // un total único no es comparable con un valor /mes. El cálculo elegido aplica a ambos.
  const valoresUnico = filtrados.filter((p) => p.tipo === 'PROYECTO').map((p) => aGTQ(p.valorTotal, p.moneda, tipoCambio));
  const valoresRecurrente = filtrados.filter((p) => p.tipo === 'RECURRENTE').map((p) => aGTQ(p.valorTotal, p.moneda, tipoCambio));
  const calcUnico = CALCULOS[calculo].fn(valoresUnico);
  const calcRecurrente = CALCULOS[calculo].fn(valoresRecurrente);

  return (
    <div>
      <Titulo accion={puedeEditar && <button className="boton" onClick={abrirNuevo}>+ Nuevo proyecto</button>}>Proyectos</Titulo>

      <div className="flex flex-wrap gap-2 mb-3">
        {[['TODOS', 'Todos'], ['PROYECTO', 'Proyecto'], ['RECURRENTE', 'Recurrente']].map(([v, nombre]) => (
          <button key={v} onClick={() => setTipoFiltro(v)}
            style={tipoFiltro === v ? { backgroundImage: 'var(--accent-grad)' } : undefined}
            className={`px-3.5 py-1.5 rounded-xl text-sm border transition ${tipoFiltro === v ? 'text-white border-transparent shadow-suave' : 'border-neutral-200 dark:border-neutral-700 hover:border-[color:var(--accent-from)]'}`}>
            {nombre}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4">
        <div className="flex items-center gap-2">
          <label className="etiqueta !mb-0">Cliente</label>
          <select className="campo !w-auto text-sm" value={clienteFiltro} onChange={(e) => setClienteFiltro(e.target.value)}>
            <option value="">Todos los clientes</option>
            {clientesConProyectos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={soloActivos}
          onClick={() => setSoloActivos((v) => !v)}
          className="flex items-center gap-2 text-sm select-none"
          title="Mostrar solo proyectos con estado ACTIVO (oculta los TERMINADO)"
        >
          <span
            className={`relative w-9 h-5 rounded-full transition ${soloActivos ? '' : 'bg-neutral-300 dark:bg-neutral-700'}`}
            style={soloActivos ? { backgroundImage: 'var(--accent-grad)' } : undefined}
          >
            <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${soloActivos ? 'translate-x-4' : ''}`} />
          </span>
          Solo proyectos activos
        </button>
      </div>

      {proyectos.length === 0 ? <Vacio>Sin proyectos. Crea uno o gana un negocio en el pipeline.</Vacio>
        : filtrados.length === 0 ? <Vacio>No hay proyectos con estos filtros.</Vacio> : (
        <Tabla
          columnas={['Proyecto', 'Cliente', 'Empresa', 'Tipo', 'Valor', 'Inicio', 'Fin', 'Estado', '']}
          pie={(
            <tr>
              <td colSpan={4} className="px-4 py-2.5 text-right text-neutral-500 whitespace-nowrap align-bottom">
                {filtrados.length} {filtrados.length === 1 ? 'proyecto' : 'proyectos'}
              </td>
              <td className="px-4 py-2.5">
                <CalcDropdown calculo={calculo} setCalculo={setCalculo}>
                  <span className="text-[10px] uppercase tracking-wide text-neutral-500 block mb-0.5">{CALCULOS[calculo].etiqueta}</span>
                  {valoresUnico.length > 0 && (
                    <span className="block whitespace-nowrap">
                      <span className="text-[11px] text-neutral-500">Único ({valoresUnico.length}): </span>
                      <span className="font-bold text-[color:var(--accent-from)]">{dinero(calcUnico, 'GTQ')}</span>
                    </span>
                  )}
                  {valoresRecurrente.length > 0 && (
                    <span className="block whitespace-nowrap">
                      <span className="text-[11px] text-neutral-500">Recurrente ({valoresRecurrente.length}): </span>
                      <span className="font-bold text-[color:var(--accent-from)]">{dinero(calcRecurrente, 'GTQ')}/mes</span>
                    </span>
                  )}
                </CalcDropdown>
              </td>
              <td colSpan={4} />
            </tr>
          )}
        >
          {filtrados.map((p) => (
            <Fila key={p.id} onClick={() => navigate(`/proyectos/${p.id}`)}>
              <Celda className="font-semibold">{p.nombre}</Celda>
              <Celda>{p.cliente.nombre}</Celda>
              <Celda>{p.empresa.nombre}</Celda>
              <Celda>
                <Badge clase={p.tipo === 'RECURRENTE' ? 'bg-toro-naranja/15 text-toro-naranja-hondo dark:text-toro-naranja-claro' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'}>
                  {p.tipo === 'RECURRENTE' ? 'Recurrente' : 'Proyecto'}
                </Badge>
              </Celda>
              <Celda>{dinero(p.valorTotal, p.moneda)}{p.tipo === 'RECURRENTE' ? '/mes' : ''}</Celda>
              <Celda>{fechaCorta(p.fechaInicio)}</Celda>
              <Celda>{p.fechaFin ? fechaCorta(p.fechaFin) : '∞'}</Celda>
              <Celda><Badge clase={ESTADOS[p.estado]}>{p.estado}</Badge></Celda>
              <Celda>
                {puedeEditar && (
                  <BotonesFila
                    onDuplicar={() => setDuplicando(p)}
                    onEditar={() => navigate(`/proyectos/${p.id}?editar=1`)}
                    onEliminar={() => setEliminando(p)}
                  />
                )}
              </Celda>
            </Fila>
          ))}
        </Tabla>
      )}

      {duplicando && <DuplicarProyectoModal proyecto={duplicando} onCerrar={() => setDuplicando(null)} />}

      <Modal abierto={!!nuevo} titulo="Nuevo proyecto" onCerrar={() => setNuevo(null)} ancho="max-w-2xl">
        {nuevo && (
          <form onSubmit={(e) => { e.preventDefault(); crear.mutate(nuevo); }} className="space-y-3">
            <ErrorAviso error={error} />
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Nombre del proyecto">
                <input className="campo" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} required />
              </Campo>
              <Campo etiqueta="Empresa">
                <select className="campo" value={nuevo.empresaId} onChange={(e) => setNuevo({ ...nuevo, empresaId: Number(e.target.value), clienteId: '' })}>
                  {empresas.map((em) => <option key={em.id} value={em.id}>{em.nombre}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Cliente">
                <select className="campo" value={nuevo.clienteId} onChange={(e) => setNuevo({ ...nuevo, clienteId: Number(e.target.value) })} required>
                  <option value="">— Elegir —</option>
                  {clientesDeEmpresa.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Tipo de ingreso">
                <select className="campo" value={nuevo.tipo} onChange={(e) => setNuevo({ ...nuevo, tipo: e.target.value })}>
                  <option value="PROYECTO">Proyecto (con fecha de fin)</option>
                  <option value="RECURRENTE">Recurrente (mensualidad)</option>
                </select>
              </Campo>
              <Campo etiqueta={nuevo.tipo === 'RECURRENTE' ? 'Valor mensual' : 'Valor total'}>
                <input type="number" step="0.01" min="0" className="campo" value={nuevo.valorTotal} onChange={(e) => setNuevo({ ...nuevo, valorTotal: e.target.value })} required />
              </Campo>
              <Campo etiqueta="Moneda">
                <select className="campo" value={nuevo.moneda} onChange={(e) => setNuevo({ ...nuevo, moneda: e.target.value })}>
                  <option value="GTQ">GTQ</option>
                  <option value="USD">USD</option>
                </select>
              </Campo>
              <Campo etiqueta="Fecha de inicio">
                <input type="date" className="campo" value={nuevo.fechaInicio} onChange={(e) => setNuevo({ ...nuevo, fechaInicio: e.target.value })} required />
              </Campo>
              {nuevo.tipo === 'PROYECTO' && (
                <Campo etiqueta="Fecha de fin">
                  <input type="date" className="campo" value={nuevo.fechaFin} onChange={(e) => setNuevo({ ...nuevo, fechaFin: e.target.value })} required />
                </Campo>
              )}
              <Campo etiqueta="Margen objetivo (%)">
                <input type="number" step="1" min="0" max="100" className="campo" value={nuevo.margenObjetivo} onChange={(e) => setNuevo({ ...nuevo, margenObjetivo: e.target.value })} placeholder="40" />
              </Campo>
              <Campo etiqueta="Episodios / entregables (plantilla)">
                <input type="number" step="1" min="0" className="campo" value={nuevo.numEpisodios} onChange={(e) => setNuevo({ ...nuevo, numEpisodios: e.target.value })} placeholder="Genera N unidades de trabajo" />
              </Campo>
            </div>

            {nuevo.tipo === 'PROYECTO' && (
              <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-sm">Plan de pagos por cuotas</span>
                  <div className="flex gap-2">
                    <button type="button" className="boton-secundario !py-1 text-xs" onClick={repartirCuotas}>Repartir en partes iguales</button>
                    <button type="button" className="boton-secundario !py-1 text-xs" onClick={() => setNuevo({ ...nuevo, cuotas: [...nuevo.cuotas, { descripcion: `Cuota ${nuevo.cuotas.length + 1}`, monto: '', fechaVencimiento: '' }] })}>+ Cuota</button>
                  </div>
                </div>
                {nuevo.cuotas.map((c, i) => (
                  <div key={i} className="grid grid-cols-[1fr_120px_150px_32px] gap-2 mb-2 items-center">
                    <input className="campo !py-1.5" placeholder="Descripción" value={c.descripcion} onChange={(e) => setCuota(i, 'descripcion', e.target.value)} />
                    <input type="number" step="0.01" className="campo !py-1.5" placeholder="Monto" value={c.monto} onChange={(e) => setCuota(i, 'monto', e.target.value)} required />
                    <input type="date" className="campo !py-1.5" value={c.fechaVencimiento} onChange={(e) => setCuota(i, 'fechaVencimiento', e.target.value)} required />
                    <button type="button" className="text-red-500 hover:text-red-700" onClick={() => setNuevo({ ...nuevo, cuotas: nuevo.cuotas.filter((_, j) => j !== i) })}>×</button>
                  </div>
                ))}
                <div className="text-xs text-neutral-500">
                  Suma de cuotas: {dinero(nuevo.cuotas.reduce((s, c) => s + (Number(c.monto) || 0), 0), nuevo.moneda)} / {dinero(nuevo.valorTotal || 0, nuevo.moneda)}
                </div>
              </div>
            )}
            {nuevo.tipo === 'RECURRENTE' && (
              <p className="text-xs text-neutral-500">Las mensualidades se generan automáticamente en el calendario de facturas a partir de la fecha de inicio.</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="boton-secundario" onClick={() => setNuevo(null)}>Cancelar</button>
              <button className="boton" disabled={crear.isPending}>Crear proyecto</button>
            </div>
          </form>
        )}
      </Modal>

      <Confirmar
        abierto={!!eliminando}
        mensaje={eliminando ? `Se eliminará el proyecto "${eliminando.nombre}" junto con sus cuotas y unidades de producción.` : ''}
        onCerrar={() => { setEliminando(null); setErrorEliminar(null); }}
        onConfirmar={() => borrar.mutate(eliminando.id)}
        pendiente={borrar.isPending}
        error={errorEliminar}
      />
    </div>
  );
}
