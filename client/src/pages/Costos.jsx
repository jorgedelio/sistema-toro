import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { dinero, fechaDia, fechaInput } from '../utils/formato';
import { Plus, Trash2 } from 'lucide-react';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, BotonesFila, Confirmar, CalcDropdown, CALCULOS, Segmentado } from '../components/ui/Basicos';
import { EstadoGasto, FacturaGasto, AccionesGasto, ModalFactura, ModalRegistrarGasto, useAccionesGasto } from '../components/egresos/Gastos';

// Convierte un monto a GTQ para poder sumar/comparar costos en distintas monedas
const aGTQ = (monto, moneda, tipoCambio) => (moneda === 'USD' ? Number(monto || 0) * tipoCambio : Number(monto || 0));

const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
// Modo de asociación del costo en el modal (deriva el campo `tipo` y qué selector se muestra)
const modoCosto = (c) => (c.tipo === 'FIJO' ? 'FIJO' : c.pautaId ? 'PAUTA' : 'PROYECTO');

export default function Costos() {
  const qc = useQueryClient();
  const { puedeEditar, puede } = useAuth();
  const acciones = useAccionesGasto();
  const [registrando, setRegistrando] = useState(false);
  const [facturando, setFacturando] = useState(null);
  const [estadoFiltro, setEstadoFiltro] = usePersistedState('costos.estado', '');
  const [vista, setVista] = usePersistedState('costos.vista', 'TODOS');
  const [proyectoFiltro, setProyectoFiltro] = usePersistedState('costos.proyecto', '');
  const [periodicidadFiltro, setPeriodicidadFiltro] = usePersistedState('costos.periodicidad', '');
  const [calculo, setCalculo] = usePersistedState('costos.calculo', 'SUMA');
  const [editando, setEditando] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [error, setError] = useState(null);
  const [errorEliminar, setErrorEliminar] = useState(null);

  const { data: costos, isLoading } = useQuery({
    queryKey: ['costos'],
    queryFn: () => api.get('/costos').then((r) => r.data),
  });
  const { data: proyectos = [] } = useQuery({
    queryKey: ['proyectos', {}],
    queryFn: () => api.get('/proyectos').then((r) => r.data),
  });
  const { data: pautas = [] } = useQuery({
    queryKey: ['pautas', {}],
    queryFn: () => api.get('/pautas').then((r) => r.data),
  });
  const { data: colaboradores = [] } = useQuery({
    queryKey: ['colaboradores'],
    queryFn: () => api.get('/colaboradores').then((r) => r.data),
  });
  const { data: config } = useQuery({
    queryKey: ['config'],
    queryFn: () => api.get('/config').then((r) => r.data),
  });
  const tipoCambio = Number(config?.tipoCambio) || 7.8;

  const guardar = useMutation({
    mutationFn: (c) => (c.id ? api.put(`/costos/${c.id}`, c) : api.post('/costos', c)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['costos'] }); setEditando(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/costos/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['costos'] }); setEditando(null); setEliminando(null); setErrorEliminar(null); },
    onError: (err) => setErrorEliminar(mensajeError(err)),
  });

  if (isLoading) return <Cargando />;

  // Proyectos que tienen costos asociados (para el selector)
  const proyectosConCostos = [...new Map(
    costos.filter((c) => c.proyecto).map((c) => [c.proyecto.id, c.proyecto])
  ).values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
  // Si el proyecto elegido ya no tiene costos visibles, se limpia
  if (proyectoFiltro && !proyectosConCostos.some((p) => p.id === Number(proyectoFiltro))) {
    setProyectoFiltro('');
  }

  // Filtros combinables: tipo (vista) + proyecto + periodicidad
  const filtrados = costos.filter((c) =>
    (vista === 'TODOS' || c.tipo === vista) &&
    (!proyectoFiltro || c.proyectoId === Number(proyectoFiltro)) &&
    (!periodicidadFiltro || c.periodicidad === periodicidadFiltro) &&
    (!estadoFiltro || c.estadoPago === estadoFiltro));

  // Resumen sobre los montos visibles (convertidos a GTQ)
  const montosGTQ = filtrados.map((c) => aGTQ(c.monto, c.moneda, tipoCambio));
  const valorResumen = CALCULOS[calculo].fn(montosGTQ);

  return (
    <div>
      <Titulo
        descripcion="Gastos por aprobar y pagar, costos directos de proyectos y pautas, y costos fijos de la operación. Sin factura no se paga."
        accion={(puedeEditar || puede('crear')) && (
        <div className="flex gap-2">
        {puedeEditar && (
        <button className="boton-secundario" onClick={() => setEditando({
          proyectoId: '', pautaId: '', modo: 'PROYECTO', colaboradorId: '', descripcion: '',
          monto: '', moneda: 'GTQ', tipo: 'DIRECTO', periodicidad: 'UNICA', fecha: new Date().toISOString().slice(0, 10),
        })}><Plus aria-hidden="true" /> Costo directo</button>
        )}
        {puede('crear') && <button className="boton" onClick={() => setRegistrando(true)}><Plus aria-hidden="true" /> Registrar gasto</button>}
        </div>
        )}
      >
        Cuentas por pagar
      </Titulo>

      <div className="tg-filtros !items-center">
        <Segmentado
          etiqueta="Tipo de costo"
          valor={vista}
          onCambiar={setVista}
          opciones={[{ valor: 'TODOS', etiqueta: 'Todos' }, { valor: 'DIRECTO', etiqueta: 'Directos (por proyecto)' }, { valor: 'FIJO', etiqueta: 'Fijos generales' }]}
        />
        <select className="tg-pildora-select sm:ml-auto" aria-label="Estado de pago" value={estadoFiltro} onChange={(e) => setEstadoFiltro(e.target.value)}>
          <option value="">Todos los estados</option>
          <option value="POR_APROBAR">Por aprobar</option>
          <option value="APROBADA">Aprobados</option>
          <option value="PAGADA">Pagados</option>
          <option value="RECHAZADA">Rechazados</option>
        </select>
        <select className="tg-pildora-select" aria-label="Periodicidad" value={periodicidadFiltro} onChange={(e) => setPeriodicidadFiltro(e.target.value)}>
          <option value="">Todas las periodicidades</option>
          <option value="MENSUAL">Mensual</option>
          <option value="ANUAL">Anual</option>
          <option value="UNICA">Única</option>
        </select>
        <select className="tg-pildora-select" aria-label="Proyecto" value={proyectoFiltro} onChange={(e) => setProyectoFiltro(e.target.value)}>
          <option value="">Todos los proyectos</option>
          {proyectosConCostos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>
      </div>

      {filtrados.length === 0 ? <Vacio>No hay costos en esta vista.</Vacio> : (
        <Tabla
          columnas={['Concepto', 'Proyecto', 'Monto', 'Factura', 'Vence', 'Estado', '']}
          pie={(
            <tr>
              <td colSpan={2} className="px-4 py-2.5 text-right text-tg-muted whitespace-nowrap">
                {filtrados.length} {filtrados.length === 1 ? 'costo' : 'costos'}
              </td>
              <td className="px-4 py-2.5">
                <CalcDropdown calculo={calculo} setCalculo={setCalculo} valor={dinero(valorResumen, 'GTQ')} />
              </td>
              <td colSpan={4} />
            </tr>
          )}
        >
          {filtrados.map((c) => (
            <Fila key={c.id} onClick={puedeEditar ? () => setEditando({ ...c, proyectoId: c.proyectoId || '', pautaId: c.pautaId || '', modo: modoCosto(c), colaboradorId: c.colaboradorId || '', fecha: fechaInput(c.fecha) }) : undefined}>
              <Celda className="min-w-[180px]">
                <span className="font-semibold">{c.descripcion}</span>
                <span className="block text-xs text-tg-muted">{c.colaborador?.nombre ? `${c.colaborador.nombre} · ` : ''}{fechaDia(c.fecha)}</span>
              </Celda>
              <Celda>
                {c.proyecto?.nombre || c.pauta?.nombre || <span className="text-tg-muted">Gasto general</span>}
                <span className="block text-xs text-tg-muted mt-0.5 whitespace-nowrap">
                  {c.tipo === 'DIRECTO' ? 'Directo' : 'Fijo'} · {c.periodicidad === 'UNICA' ? 'Única' : c.periodicidad === 'MENSUAL' ? 'Mensual' : 'Anual'}
                </span>
              </Celda>
              <Celda className="whitespace-nowrap tabular-nums">
                <span className="font-semibold">{dinero(c.monto, c.moneda)}</span>
                {c.retencionIsr > 0 && <span className="block text-xs text-tg-muted" title="Retención ISR estimada (5 % de la base sin IVA). Informativa: se paga el total.">Ret. ISR {dinero(c.retencionIsr, c.moneda)}</span>}
              </Celda>
              <Celda className="whitespace-nowrap"><FacturaGasto gasto={c} /></Celda>
              <Celda className="whitespace-nowrap">
                {c.fechaVencimiento ? fechaDia(c.fechaVencimiento) : '—'}
                {c.vencido && <span className="block"><Badge tono="danger">Vencido</Badge></span>}
              </Celda>
              <Celda><EstadoGasto gasto={c} /></Celda>
              <Celda>
                <div className="flex items-center justify-end gap-1.5">
                <AccionesGasto gasto={c} acciones={acciones} onFactura={setFacturando} />
                {puedeEditar && (
                  <BotonesFila
                    onEditar={() => setEditando({ ...c, proyectoId: c.proyectoId || '', pautaId: c.pautaId || '', modo: modoCosto(c), colaboradorId: c.colaboradorId || '', fecha: fechaInput(c.fecha) })}
                    onEliminar={() => setEliminando(c)}
                  />
                )}
                </div>
              </Celda>
            </Fila>
          ))}
        </Tabla>
      )}

      <Modal abierto={!!editando} titulo={editando?.id ? 'Editar costo' : 'Nuevo costo'} onCerrar={() => setEditando(null)}>
        {editando && (
          <form onSubmit={(e) => { e.preventDefault(); guardar.mutate(editando); }} className="space-y-3">
            <ErrorAviso error={error} />
            <Campo etiqueta="Descripción">
              <input className="campo" value={editando.descripcion} onChange={(e) => setEditando({ ...editando, descripcion: e.target.value })} required />
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Tipo">
                <select className="campo" value={editando.modo} onChange={(e) => {
                  const modo = e.target.value;
                  setEditando({ ...editando, modo, tipo: modo === 'FIJO' ? 'FIJO' : 'DIRECTO', proyectoId: modo === 'PROYECTO' ? editando.proyectoId : '', pautaId: modo === 'PAUTA' ? editando.pautaId : '' });
                }}>
                  <option value="PROYECTO">Directo (de un proyecto)</option>
                  <option value="PAUTA">Directo (de una pauta)</option>
                  <option value="FIJO">Fijo general</option>
                </select>
              </Campo>
              {editando.modo === 'PROYECTO' && (
                <Campo etiqueta="Proyecto">
                  <select className="campo" value={editando.proyectoId} onChange={(e) => setEditando({ ...editando, proyectoId: e.target.value ? Number(e.target.value) : '' })}>
                    <option value="">— Sin proyecto —</option>
                    {proyectos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                  </select>
                </Campo>
              )}
              {editando.modo === 'PAUTA' && (
                <Campo etiqueta="Pauta">
                  <select className="campo" value={editando.pautaId} onChange={(e) => {
                    const id = e.target.value ? Number(e.target.value) : '';
                    setEditando({ ...editando, pautaId: id });
                  }}>
                    <option value="">— Sin pauta —</option>
                    {pautas.map((p) => <option key={p.id} value={p.id}>{p.nombre} · {MESES_CORTOS[p.mes - 1]} {p.anio}</option>)}
                  </select>
                </Campo>
              )}
              <Campo etiqueta="Colaborador (opcional)">
                <select className="campo" value={editando.colaboradorId} onChange={(e) => setEditando({ ...editando, colaboradorId: e.target.value ? Number(e.target.value) : '' })}>
                  <option value="">— Ninguno —</option>
                  {colaboradores.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Monto">
                <input type="number" step="0.01" min="0" className="campo" value={editando.monto} onChange={(e) => setEditando({ ...editando, monto: e.target.value })} required />
              </Campo>
              <Campo etiqueta="Moneda">
                <select className="campo" value={editando.moneda} onChange={(e) => setEditando({ ...editando, moneda: e.target.value })}>
                  <option value="GTQ">GTQ</option>
                  <option value="USD">USD</option>
                </select>
              </Campo>
              <Campo etiqueta="Periodicidad">
                <select className="campo" value={editando.periodicidad} onChange={(e) => setEditando({ ...editando, periodicidad: e.target.value })}>
                  <option value="UNICA">Única</option>
                  <option value="MENSUAL">Mensual</option>
                  <option value="ANUAL">Anual</option>
                </select>
              </Campo>
              <Campo etiqueta={editando.periodicidad === 'UNICA' ? 'Fecha del gasto' : 'Desde'}>
                <input type="date" className="campo" value={editando.fecha} onChange={(e) => setEditando({ ...editando, fecha: e.target.value })} required={editando.periodicidad === 'UNICA'} />
                {editando.periodicidad !== 'UNICA' && <p className="text-xs text-tg-muted mt-1">Mes a partir del cual se contabiliza el costo</p>}
              </Campo>
            </div>
            <div className="flex justify-between gap-2 pt-2">
              {editando.id ? <button type="button" className="tg-boton-texto" data-tono="danger" onClick={() => setEliminando(editando)}><Trash2 className="w-4 h-4" aria-hidden="true" /> Eliminar</button> : <span />}
              <div className="flex gap-2">
                <button type="button" className="boton-secundario" onClick={() => setEditando(null)}>Cancelar</button>
                <button className="boton" disabled={guardar.isPending}>Guardar</button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {registrando && <ModalRegistrarGasto onCerrar={() => setRegistrando(false)} refrescar={acciones.refrescar} />}
      {facturando && <ModalFactura gasto={facturando} onCerrar={() => setFacturando(null)} refrescar={acciones.refrescar} />}

      <Confirmar
        abierto={!!eliminando}
        mensaje={eliminando ? `Se eliminará el costo "${eliminando.descripcion}".` : ''}
        onCerrar={() => { setEliminando(null); setErrorEliminar(null); }}
        onConfirmar={() => borrar.mutate(eliminando.id)}
        pendiente={borrar.isPending}
        error={errorEliminar}
      />
    </div>
  );
}
