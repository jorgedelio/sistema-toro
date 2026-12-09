import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { dinero, fechaCorta } from '../utils/formato';
import { Plus, X } from 'lucide-react';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, BotonesFila, Confirmar, CalcDropdown, CALCULOS, Segmentado, Interruptor } from '../components/ui/Basicos';
import DuplicarProyectoModal from '../components/DuplicarProyectoModal';

// Estado del proyecto → tono del badge (TERMINADO queda neutro) y nombre legible
const TONO_ESTADO = { ACTIVO: 'success', PAUSADO: 'warning' };
const nombreEstado = (e) => e.charAt(0) + e.slice(1).toLowerCase();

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
      <Titulo
        descripcion="Proyectos con fecha de fin y servicios recurrentes, con su plan de pagos."
        accion={puedeEditar && <button className="boton" onClick={abrirNuevo}><Plus aria-hidden="true" /> Nuevo proyecto</button>}
      >
        Proyectos
      </Titulo>

      <div className="tg-filtros !items-center">
        <Segmentado
          etiqueta="Tipo de proyecto"
          valor={tipoFiltro}
          onCambiar={setTipoFiltro}
          opciones={[{ valor: 'TODOS', etiqueta: 'Todos' }, { valor: 'PROYECTO', etiqueta: 'Proyecto' }, { valor: 'RECURRENTE', etiqueta: 'Recurrente' }]}
        />
        <select className="tg-pildora-select" aria-label="Cliente" value={clienteFiltro} onChange={(e) => setClienteFiltro(e.target.value)}>
          <option value="">Todos los clientes</option>
          {clientesConProyectos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        <Interruptor
          activo={soloActivos}
          etiquetas={['Solo proyectos activos', 'Solo proyectos activos']}
          titulo="Mostrar solo proyectos con estado Activo (oculta pausados y terminados)"
          onCambiar={setSoloActivos}
        />
      </div>

      {proyectos.length === 0 ? <Vacio>Sin proyectos. Crea uno o gana un negocio en el pipeline.</Vacio>
        : filtrados.length === 0 ? <Vacio>No hay proyectos con estos filtros.</Vacio> : (
        <Tabla
          columnas={['Proyecto', 'Cliente', 'Tipo', 'Valor', 'Inicio', 'Fin', 'Estado', '']}
          pie={(
            <tr>
              <td colSpan={3} className="px-4 py-2.5 text-right text-tg-muted whitespace-nowrap align-bottom">
                {filtrados.length} {filtrados.length === 1 ? 'proyecto' : 'proyectos'}
              </td>
              <td className="px-4 py-2.5">
                <CalcDropdown calculo={calculo} setCalculo={setCalculo}>
                  {/* Dos cifras: un total único no es comparable con un valor /mes */}
                  <span className="block text-xs font-medium text-tg-muted mb-0.5">{CALCULOS[calculo].etiqueta}</span>
                  {valoresUnico.length > 0 && (
                    <span className="block whitespace-nowrap">
                      <span className="text-xs text-tg-muted">Único ({valoresUnico.length}): </span>
                      <span className="font-bold text-tg-ink">{dinero(calcUnico, 'GTQ')}</span>
                    </span>
                  )}
                  {valoresRecurrente.length > 0 && (
                    <span className="block whitespace-nowrap">
                      <span className="text-xs text-tg-muted">Recurrente ({valoresRecurrente.length}): </span>
                      <span className="font-bold text-tg-ink">{dinero(calcRecurrente, 'GTQ')}/mes</span>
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
              <Celda className="font-semibold min-w-[180px]">{p.nombre}</Celda>
              <Celda className="min-w-[160px]">
                {p.cliente.nombre}
                <div className="text-xs text-tg-muted mt-0.5">{p.empresa.nombre}</div>
              </Celda>
              <Celda><Badge tono={p.tipo === 'RECURRENTE' ? 'accent' : 'info'}>{p.tipo === 'RECURRENTE' ? 'Recurrente' : 'Proyecto'}</Badge></Celda>
              <Celda className="whitespace-nowrap">{dinero(p.valorTotal, p.moneda)}{p.tipo === 'RECURRENTE' ? '/mes' : ''}</Celda>
              <Celda className="whitespace-nowrap">{fechaCorta(p.fechaInicio)}</Celda>
              <Celda className="whitespace-nowrap">{p.fechaFin ? fechaCorta(p.fechaFin) : <span className="text-tg-muted">Sin fin</span>}</Celda>
              <Celda><Badge tono={TONO_ESTADO[p.estado]}>{nombreEstado(p.estado)}</Badge></Celda>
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
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-3">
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
              <div className="tg-hundida p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="font-semibold text-sm">Plan de pagos por cuotas</span>
                  <div className="flex flex-wrap gap-1">
                    <button type="button" className="tg-boton-texto chico" onClick={repartirCuotas}>Repartir en partes iguales</button>
                    <button type="button" className="tg-boton-texto chico" onClick={() => setNuevo({ ...nuevo, cuotas: [...nuevo.cuotas, { descripcion: `Cuota ${nuevo.cuotas.length + 1}`, monto: '', fechaVencimiento: '' }] })}><Plus className="w-3.5 h-3.5" aria-hidden="true" /> Cuota</button>
                  </div>
                </div>
                {nuevo.cuotas.map((c, i) => (
                  <div key={i} className="grid grid-cols-2 sm:grid-cols-[1fr_120px_150px_40px] gap-2 mb-2 items-center">
                    <input className="campo col-span-2 sm:col-span-1" aria-label={`Cuota ${i + 1}: descripción`} placeholder="Descripción" value={c.descripcion} onChange={(e) => setCuota(i, 'descripcion', e.target.value)} />
                    <input type="number" step="0.01" className="campo" aria-label={`Cuota ${i + 1}: monto`} placeholder="Monto" value={c.monto} onChange={(e) => setCuota(i, 'monto', e.target.value)} required />
                    <input type="date" className="campo" aria-label={`Cuota ${i + 1}: vencimiento`} value={c.fechaVencimiento} onChange={(e) => setCuota(i, 'fechaVencimiento', e.target.value)} required />
                    <button type="button" className="tg-icono-boton chico hover:!text-tg-danger" title="Quitar cuota" aria-label={`Quitar cuota ${i + 1}`} onClick={() => setNuevo({ ...nuevo, cuotas: nuevo.cuotas.filter((_, j) => j !== i) })}><X /></button>
                  </div>
                ))}
                <div className="text-xs text-tg-muted">
                  Suma de cuotas: {dinero(nuevo.cuotas.reduce((s, c) => s + (Number(c.monto) || 0), 0), nuevo.moneda)} / {dinero(nuevo.valorTotal || 0, nuevo.moneda)}
                </div>
              </div>
            )}
            {nuevo.tipo === 'RECURRENTE' && (
              <p className="text-xs text-tg-muted">Las mensualidades se generan automáticamente en el calendario de facturas a partir de la fecha de inicio.</p>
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
