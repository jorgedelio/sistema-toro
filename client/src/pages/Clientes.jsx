import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { Upload, Download } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, BotonesFila, Confirmar } from '../components/ui/Basicos';

// Parser de una línea CSV que respeta comillas dobles (HubSpot las usa).
function parseCSVLine(linea) {
  const out = [];
  let actual = '', dentroComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const ch = linea[i];
    if (ch === '"') {
      if (dentroComillas && linea[i + 1] === '"') { actual += '"'; i++; }
      else dentroComillas = !dentroComillas;
    } else if (ch === ',' && !dentroComillas) { out.push(actual); actual = ''; }
    else actual += ch;
  }
  out.push(actual);
  return out;
}

export default function Clientes() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { puedeEditar } = useAuth();
  const { filtro, empresas, empresaId } = useEmpresa();
  const [editando, setEditando] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [importar, setImportar] = useState(null); // { texto } cuando el modal está abierto
  const [importResultado, setImportResultado] = useState(null);
  const [pageSize, setPageSize] = usePersistedState('clientes.pageSize', 10);
  const [page, setPage] = useState(1);
  const [error, setError] = useState(null);
  const [errorEliminar, setErrorEliminar] = useState(null);
  const [params, setParams] = useSearchParams();

  // Filtros (búsqueda / estado / empresa) persistidos en localStorage.
  const filtrosIni = (() => { try { return { search: '', estado: '', empresa: '', ...(JSON.parse(localStorage.getItem('clientes-filtros') || 'null') || {}) }; } catch { return { search: '', estado: '', empresa: '' }; } })();
  const [search, setSearch] = useState(filtrosIni.search);
  const [estadoF, setEstadoF] = useState(filtrosIni.estado); // '' | 'true' | 'false'
  const [empresaF, setEmpresaF] = useState(filtrosIni.empresa);
  useEffect(() => { localStorage.setItem('clientes-filtros', JSON.stringify({ search, estado: estadoF, empresa: empresaF })); }, [search, estadoF, empresaF]);
  const hayFiltros = !!(search || estadoF || empresaF);
  const limpiarFiltros = () => { setSearch(''); setEstadoF(''); setEmpresaF(''); };

  // El filtrado se hace en el backend (hay muchos clientes paginados).
  const paramsClientes = {};
  if (search) paramsClientes.search = search;
  if (estadoF) paramsClientes.activo = estadoF;
  const empId = empresaF || filtro.empresaId;
  if (empId) paramsClientes.empresaId = empId;

  const { data: clientes, isLoading } = useQuery({
    queryKey: ['clientes', paramsClientes],
    queryFn: () => api.get('/clientes', { params: paramsClientes }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });

  // Paginación (10 por defecto). Volver a la pág. 1 al cambiar filtros o tamaño.
  useEffect(() => { setPage(1); }, [search, estadoF, empresaF, pageSize, filtro]);
  const total = clientes?.length || 0;
  const totalPaginas = Math.max(1, Math.ceil(total / pageSize));
  const paginaActual = Math.min(page, totalPaginas);
  const desde = total ? (paginaActual - 1) * pageSize + 1 : 0;
  const hasta = Math.min(paginaActual * pageSize, total);
  const clientesPagina = (clientes || []).slice((paginaActual - 1) * pageSize, paginaActual * pageSize);

  const exportarCSV = async () => {
    const res = await api.get('/clientes/exportar', { params: filtro, responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url; a.download = 'clientes-delio.csv';
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  };

  // Permite abrir el modal de edición desde otras vistas: /clientes?editar=ID
  useEffect(() => {
    const id = Number(params.get('editar'));
    if (id && clientes && !editando) {
      const c = clientes.find((x) => x.id === id);
      if (c) {
        setEditando(c);
        setParams({}, { replace: true });
      }
    }
  }, [params, clientes, editando, setParams]);

  const guardar = useMutation({
    mutationFn: (c) => (c.id ? api.put(`/clientes/${c.id}`, c) : api.post('/clientes', c)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['clientes'] }); setEditando(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });

  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/clientes/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['clientes'] }); setEliminando(null); setErrorEliminar(null); },
    onError: (err) => setErrorEliminar(mensajeError(err)),
  });
  const cambiarActivo = useMutation({
    mutationFn: ({ id, activo }) => api.patch(`/clientes/${id}`, { activo }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['clientes'] }),
  });

  const importarMut = useMutation({
    mutationFn: (lista) => api.post('/clientes/importar', lista).then((r) => r.data),
    onSuccess: (res) => { qc.invalidateQueries({ queryKey: ['clientes'] }); setImportResultado(res); setImportar(null); },
    onError: (err) => setError(mensajeError(err)),
  });

  // Detecta JSON o CSV (nativo o HubSpot); el backend normaliza las columnas.
  const procesarImportacion = () => {
    setError(null);
    const texto = (importar?.texto || '').trim();
    if (!texto) return setError('Pega clientes en JSON o CSV');
    let lista;
    try {
      if (texto.startsWith('[') || texto.startsWith('{')) {
        const json = JSON.parse(texto);
        lista = Array.isArray(json) ? json : [json];
      } else {
        const lineas = texto.split(/\r?\n/).filter((l) => l.trim());
        const cab = parseCSVLine(lineas.shift());
        lista = lineas.map((l) => {
          const cols = parseCSVLine(l);
          const obj = {};
          cab.forEach((h, i) => { obj[h.trim()] = (cols[i] || '').trim(); });
          return obj;
        });
      }
    } catch {
      return setError('Formato inválido: revisa el JSON/CSV');
    }
    importarMut.mutate(lista);
  };

  const nuevo = () => setEditando({ nombre: '', empresaId: empresaId || empresas[0]?.id, contacto: '', email: '', telefono: '', nit: '', notas: '' });

  if (isLoading) return <Cargando />;

  return (
    <div>
      <Titulo accion={puedeEditar && (
        <div className="flex flex-wrap gap-2">
          <button className="boton-secundario flex items-center gap-1.5" onClick={() => { setImportResultado(null); setError(null); setImportar({ texto: '' }); }}><Upload size={16} /> Importar</button>
          <button className="boton-secundario flex items-center gap-1.5" onClick={exportarCSV} disabled={!total}><Download size={16} /> Exportar</button>
          <button className="boton" onClick={nuevo}>+ Nuevo cliente</button>
        </div>
      )}>Clientes</Titulo>

      {importResultado && (
        <div className="mb-4 text-sm rounded-lg px-3 py-2 bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300">
          {importResultado.importados} clientes importados, {importResultado.omitidos} omitidos (nombre vacío o duplicado).
        </div>
      )}

      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-3 mb-5">
        <div className="flex-1 min-w-[200px]">
          <label className="etiqueta">Buscar</label>
          <input className="campo" placeholder="Nombre o NIT…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div>
          <label className="etiqueta">Estado</label>
          <select className="campo !w-auto text-sm" value={estadoF} onChange={(e) => setEstadoF(e.target.value)}>
            <option value="">Todos</option>
            <option value="true">Activo</option>
            <option value="false">Inactivo</option>
          </select>
        </div>
        <div>
          <label className="etiqueta">Empresa</label>
          <select className="campo !w-auto text-sm" value={empresaF} onChange={(e) => setEmpresaF(e.target.value)}>
            <option value="">Todas</option>
            {empresas.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
          </select>
        </div>
        {hayFiltros && <button className="boton-secundario" onClick={limpiarFiltros}>Limpiar filtros</button>}
      </div>

      {clientes.length === 0 ? <Vacio>{hayFiltros ? 'No hay clientes con estos filtros.' : 'Aún no hay clientes. Crea el primero.'}</Vacio> : (
        <>
        <Tabla columnas={['Nombre', 'Empresa', 'Contacto', 'Proyectos', 'Oportunidades', 'Estado', '']}>
          {clientesPagina.map((c) => (
            <Fila key={c.id} onClick={() => navigate(`/clientes/${c.id}`)}>
              <Celda className="font-semibold">{c.nombre}</Celda>
              <Celda>{c.empresa.nombre}</Celda>
              <Celda>{c.contacto || c.email || '—'}</Celda>
              <Celda>{c._count.proyectos}</Celda>
              <Celda>{c._count.oportunidades}</Celda>
              <Celda>
                {puedeEditar ? (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={c.activo}
                    onClick={(ev) => { ev.stopPropagation(); cambiarActivo.mutate({ id: c.id, activo: !c.activo }); }}
                    className="flex items-center gap-2 text-sm select-none"
                    title={c.activo ? 'Marcar como inactivo' : 'Marcar como activo'}
                  >
                    <span className={`relative w-9 h-5 rounded-full transition ${c.activo ? '' : 'bg-neutral-300 dark:bg-neutral-700'}`} style={c.activo ? { backgroundImage: 'var(--accent-grad)' } : undefined}>
                      <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${c.activo ? 'translate-x-4' : ''}`} />
                    </span>
                    <span className={c.activo ? '' : 'text-neutral-500'}>{c.activo ? 'Activo' : 'Inactivo'}</span>
                  </button>
                ) : (
                  <Badge clase={c.activo ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' : 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'}>
                    {c.activo ? 'Activo' : 'Inactivo'}
                  </Badge>
                )}
              </Celda>
              <Celda>
                {puedeEditar && <BotonesFila onEditar={() => setEditando(c)} onEliminar={() => setEliminando(c)} />}
              </Celda>
            </Fila>
          ))}
        </Tabla>
        {/* Paginación */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-3 text-sm">
          <div className="flex items-center gap-2 text-neutral-500">
            <span>Mostrando {desde}–{hasta} de {total} clientes</span>
            <select className="campo !w-auto !py-1 text-sm" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} title="Filas por página">
              {[10, 25, 50].map((n) => <option key={n} value={n}>{n} por página</option>)}
            </select>
          </div>
          <div className="flex items-center gap-1">
            <button className="boton-secundario !py-1 text-sm" disabled={paginaActual <= 1} onClick={() => setPage(paginaActual - 1)}>Anterior</button>
            {Array.from({ length: totalPaginas }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                onClick={() => setPage(n)}
                className={`grid place-items-center min-w-8 h-8 px-2 rounded-lg text-sm transition ${n === paginaActual ? 'bg-delio-naranja text-white' : 'text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}
              >{n}</button>
            ))}
            <button className="boton-secundario !py-1 text-sm" disabled={paginaActual >= totalPaginas} onClick={() => setPage(paginaActual + 1)}>Siguiente</button>
          </div>
        </div>
        </>
      )}

      <Modal abierto={!!editando} titulo={editando?.id ? 'Editar cliente' : 'Nuevo cliente'} onCerrar={() => setEditando(null)}>
        {editando && (
          <form onSubmit={(e) => { e.preventDefault(); guardar.mutate(editando); }} className="space-y-3">
            <ErrorAviso error={error} />
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Nombre">
                <input className="campo" value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} required />
              </Campo>
              <Campo etiqueta="Empresa">
                <select className="campo" value={editando.empresaId} onChange={(e) => setEditando({ ...editando, empresaId: Number(e.target.value) })}>
                  {empresas.map((em) => <option key={em.id} value={em.id}>{em.nombre}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Persona de contacto">
                <input className="campo" value={editando.contacto || ''} onChange={(e) => setEditando({ ...editando, contacto: e.target.value })} />
              </Campo>
              <Campo etiqueta="NIT">
                <input className="campo" value={editando.nit || ''} onChange={(e) => setEditando({ ...editando, nit: e.target.value })} />
              </Campo>
              <Campo etiqueta="Correo">
                <input type="email" className="campo" value={editando.email || ''} onChange={(e) => setEditando({ ...editando, email: e.target.value })} />
              </Campo>
              <Campo etiqueta="Teléfono">
                <input className="campo" value={editando.telefono || ''} onChange={(e) => setEditando({ ...editando, telefono: e.target.value })} />
              </Campo>
            </div>
            <Campo etiqueta="Notas">
              <textarea className="campo" rows={2} value={editando.notas || ''} onChange={(e) => setEditando({ ...editando, notas: e.target.value })} />
            </Campo>
            {editando.id && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={editando.activo} onChange={(e) => setEditando({ ...editando, activo: e.target.checked })} />
                Cliente activo
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="boton-secundario" onClick={() => setEditando(null)}>Cancelar</button>
              <button className="boton" disabled={guardar.isPending}>Guardar</button>
            </div>
          </form>
        )}
      </Modal>

      <Confirmar
        abierto={!!eliminando}
        mensaje={eliminando ? `Se eliminará el cliente "${eliminando.nombre}". Si tiene proyectos o cotizaciones, el sistema lo impedirá.` : ''}
        onCerrar={() => { setEliminando(null); setErrorEliminar(null); }}
        onConfirmar={() => borrar.mutate(eliminando.id)}
        pendiente={borrar.isPending}
        error={errorEliminar}
      />

      {/* Modal importar */}
      <Modal abierto={!!importar} titulo="Importar clientes" onCerrar={() => setImportar(null)}>
        {importar && (
          <div className="space-y-3">
            <ErrorAviso error={error} />
            <p className="text-sm text-neutral-500">
              Pega un arreglo JSON o un CSV. Se detecta automáticamente el formato nativo
              (nombre, empresaId, contactoPrincipal, estado) o el de HubSpot Empresas
              ("Nombre de la empresa", …).
            </p>
            <textarea
              className="campo font-mono text-xs" rows={8}
              placeholder={'nombre,empresaId,contactoPrincipal,estado\n— o CSV de HubSpot Empresas —'}
              value={importar.texto}
              onChange={(e) => setImportar({ texto: e.target.value })}
            />
            <label className="boton-secundario text-sm cursor-pointer inline-flex items-center gap-1.5">
              <Upload size={15} /> Subir archivo CSV
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={(ev) => {
                const f = ev.target.files?.[0]; ev.target.value = '';
                if (!f) return;
                const reader = new FileReader();
                reader.onload = () => setImportar({ texto: String(reader.result || '') });
                reader.readAsText(f);
              }} />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="boton-secundario" onClick={() => setImportar(null)}>Cancelar</button>
              <button type="button" className="boton" disabled={importarMut.isPending} onClick={procesarImportacion}>{importarMut.isPending ? 'Importando…' : 'Importar clientes'}</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
