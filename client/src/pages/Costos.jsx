import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { dinero, fechaCorta, fechaInput } from '../utils/formato';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, BotonesFila, Confirmar, CalcDropdown, CALCULOS } from '../components/ui/Basicos';

// Convierte un monto a GTQ para poder sumar/comparar costos en distintas monedas
const aGTQ = (monto, moneda, tipoCambio) => (moneda === 'USD' ? Number(monto || 0) * tipoCambio : Number(monto || 0));

const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
// Modo de asociación del costo en el modal (deriva el campo `tipo` y qué selector se muestra)
const modoCosto = (c) => (c.tipo === 'FIJO' ? 'FIJO' : c.pautaId ? 'PAUTA' : 'PROYECTO');

export default function Costos() {
  const qc = useQueryClient();
  const { puedeEditar } = useAuth();
  const { filtro, empresas, empresaId } = useEmpresa();
  const [vista, setVista] = usePersistedState('costos.vista', 'TODOS');
  const [proyectoFiltro, setProyectoFiltro] = usePersistedState('costos.proyecto', '');
  const [periodicidadFiltro, setPeriodicidadFiltro] = usePersistedState('costos.periodicidad', '');
  const [calculo, setCalculo] = usePersistedState('costos.calculo', 'SUMA');
  const [editando, setEditando] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [error, setError] = useState(null);
  const [errorEliminar, setErrorEliminar] = useState(null);

  const { data: costos, isLoading } = useQuery({
    queryKey: ['costos', filtro],
    queryFn: () => api.get('/costos', { params: filtro }).then((r) => r.data),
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

  // Proyectos que tienen costos asociados (para el selector), ya filtrados por empresa
  const proyectosConCostos = [...new Map(
    costos.filter((c) => c.proyecto).map((c) => [c.proyecto.id, c.proyecto])
  ).values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
  // Si el proyecto elegido ya no tiene costos visibles (p. ej. cambió la empresa), se limpia
  if (proyectoFiltro && !proyectosConCostos.some((p) => p.id === Number(proyectoFiltro))) {
    setProyectoFiltro('');
  }

  // Filtros combinables: tipo (vista) + proyecto + periodicidad, sobre los costos ya filtrados por empresa/cliente
  const filtrados = costos.filter((c) =>
    (vista === 'TODOS' || c.tipo === vista) &&
    (!proyectoFiltro || c.proyectoId === Number(proyectoFiltro)) &&
    (!periodicidadFiltro || c.periodicidad === periodicidadFiltro));

  // Resumen sobre los montos visibles (convertidos a GTQ)
  const montosGTQ = filtrados.map((c) => aGTQ(c.monto, c.moneda, tipoCambio));
  const valorResumen = CALCULOS[calculo].fn(montosGTQ);

  return (
    <div>
      <Titulo accion={puedeEditar && (
        <button className="boton" onClick={() => setEditando({
          empresaId: empresaId || empresas[0]?.id, proyectoId: '', pautaId: '', modo: 'PROYECTO', colaboradorId: '', descripcion: '',
          monto: '', moneda: 'GTQ', tipo: 'DIRECTO', periodicidad: 'UNICA', fecha: new Date().toISOString().slice(0, 10),
        })}>+ Nuevo costo</button>
      )}>
        Costos
      </Titulo>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        {[['TODOS', 'Todos'], ['DIRECTO', 'Directos (por proyecto)'], ['FIJO', 'Fijos generales']].map(([v, nombre]) => (
          <button key={v} onClick={() => setVista(v)}
            style={vista === v ? { backgroundImage: 'var(--accent-grad)' } : undefined}
            className={`px-3.5 py-1.5 rounded-xl text-sm border transition ${vista === v ? 'text-white border-transparent shadow-suave' : 'border-neutral-200 dark:border-neutral-700 hover:border-[color:var(--accent-from)]'}`}>
            {nombre}
          </button>
        ))}
        <select className="campo !w-auto text-sm ml-auto" value={periodicidadFiltro} onChange={(e) => setPeriodicidadFiltro(e.target.value)}>
          <option value="">Todas las periodicidades</option>
          <option value="MENSUAL">Mensual</option>
          <option value="ANUAL">Anual</option>
          <option value="UNICA">Única</option>
        </select>
        <select className="campo !w-auto text-sm" value={proyectoFiltro} onChange={(e) => setProyectoFiltro(e.target.value)}>
          <option value="">Todos los proyectos</option>
          {proyectosConCostos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>
      </div>

      {filtrados.length === 0 ? <Vacio>No hay costos en esta vista.</Vacio> : (
        <Tabla
          columnas={['Descripción', 'Tipo', 'Empresa', 'Proyecto', 'Monto', 'Periodicidad', 'Fecha', '']}
          pie={(
            <tr>
              <td colSpan={4} className="px-4 py-2.5 text-right text-neutral-500 whitespace-nowrap">
                {filtrados.length} {filtrados.length === 1 ? 'costo' : 'costos'}
              </td>
              <td className="px-4 py-2.5">
                <CalcDropdown calculo={calculo} setCalculo={setCalculo}>
                  <span className="text-[10px] uppercase tracking-wide text-neutral-400 block">{CALCULOS[calculo].etiqueta}</span>
                  <span className="font-bold text-[color:var(--accent-from)] whitespace-nowrap">{dinero(valorResumen, 'GTQ')}</span>
                </CalcDropdown>
              </td>
              <td colSpan={3} />
            </tr>
          )}
        >
          {filtrados.map((c) => (
            <Fila key={c.id} onClick={puedeEditar ? () => setEditando({ ...c, proyectoId: c.proyectoId || '', pautaId: c.pautaId || '', modo: modoCosto(c), colaboradorId: c.colaboradorId || '', fecha: fechaInput(c.fecha) }) : undefined}>
              <Celda className="font-semibold">{c.descripcion}</Celda>
              <Celda>
                <Badge clase={c.tipo === 'DIRECTO' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' : 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'}>
                  {c.tipo === 'DIRECTO' ? 'Directo' : 'Fijo'}
                </Badge>
              </Celda>
              <Celda>{c.empresa.nombre}</Celda>
              <Celda>{c.proyecto?.nombre || c.pauta?.nombre || '—'}</Celda>
              <Celda className="font-semibold">{dinero(c.monto, c.moneda)}</Celda>
              <Celda>{c.periodicidad === 'UNICA' ? 'Única' : c.periodicidad === 'MENSUAL' ? 'Mensual' : 'Anual'}</Celda>
              <Celda>{fechaCorta(c.fecha)}</Celda>
              <Celda>
                {puedeEditar && (
                  <BotonesFila
                    onEditar={() => setEditando({ ...c, proyectoId: c.proyectoId || '', pautaId: c.pautaId || '', modo: modoCosto(c), colaboradorId: c.colaboradorId || '', fecha: fechaInput(c.fecha) })}
                    onEliminar={() => setEliminando(c)}
                  />
                )}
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
              <Campo etiqueta="Empresa">
                <select className="campo" value={editando.empresaId} onChange={(e) => setEditando({ ...editando, empresaId: Number(e.target.value) })}>
                  {empresas.map((em) => <option key={em.id} value={em.id}>{em.nombre}</option>)}
                </select>
              </Campo>
              {editando.modo === 'PROYECTO' && (
                <Campo etiqueta="Proyecto">
                  <select className="campo" value={editando.proyectoId} onChange={(e) => setEditando({ ...editando, proyectoId: e.target.value ? Number(e.target.value) : '' })}>
                    <option value="">— Sin proyecto —</option>
                    {proyectos.filter((p) => p.empresaId === Number(editando.empresaId)).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                  </select>
                </Campo>
              )}
              {editando.modo === 'PAUTA' && (
                <Campo etiqueta="Pauta">
                  {/* No filtramos por empresa: al elegir la pauta, la empresa del costo se ajusta a la de la pauta */}
                  <select className="campo" value={editando.pautaId} onChange={(e) => {
                    const id = e.target.value ? Number(e.target.value) : '';
                    const pa = pautas.find((p) => p.id === id);
                    setEditando({ ...editando, pautaId: id, empresaId: pa ? pa.empresaId : editando.empresaId });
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
                {editando.periodicidad !== 'UNICA' && <p className="text-xs text-neutral-500 mt-1">Mes a partir del cual se contabiliza el costo</p>}
              </Campo>
            </div>
            <div className="flex justify-between gap-2 pt-2">
              {editando.id ? <button type="button" className="text-red-500 text-sm hover:underline" onClick={() => setEliminando(editando)}>Eliminar</button> : <span />}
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
        mensaje={eliminando ? `Se eliminará el costo "${eliminando.descripcion}".` : ''}
        onCerrar={() => { setEliminando(null); setErrorEliminar(null); }}
        onConfirmar={() => borrar.mutate(eliminando.id)}
        pendiente={borrar.isPending}
        error={errorEliminar}
      />
    </div>
  );
}
