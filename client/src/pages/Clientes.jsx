import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { Upload, Download, Plus, Search } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, BotonesFila, Confirmar, Interruptor, Aviso, Paginacion, Segmentado } from '../components/ui/Basicos';
import PagosClientes, { useClientesEnPausa, BadgePausa } from '../components/cobro/PagosClientes';
import { PREFERENCIA_FACTURA } from '../utils/finanzas';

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
  const { puedeEditar, puede } = useAuth();
  const [editando, setEditando] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [importar, setImportar] = useState(null); // { texto } cuando el modal está abierto
  const [importResultado, setImportResultado] = useState(null);
  const [pageSize, setPageSize] = usePersistedState('clientes.pageSize', 10);
  const [page, setPage] = useState(1);
  const [error, setError] = useState(null);
  const [errorEliminar, setErrorEliminar] = useState(null);
  const [params, setParams] = useSearchParams();
  // «Pagos» (cifras del mes por cliente) solo para quien cobra
  const [vista, setVista] = usePersistedState('clientes.vista', 'directorio');
  const enPagos = vista === 'pagos' && puede('cobrar');
  const pausados = useClientesEnPausa();

  // Filtros (búsqueda / estado) persistidos en localStorage.
  const filtrosIni = (() => { try { return { search: '', estado: '', ...(JSON.parse(localStorage.getItem('clientes-filtros') || 'null') || {}) }; } catch { return { search: '', estado: '' }; } })();
  const [search, setSearch] = useState(filtrosIni.search);
  const [estadoF, setEstadoF] = useState(filtrosIni.estado); // '' | 'true' | 'false'
  useEffect(() => { localStorage.setItem('clientes-filtros', JSON.stringify({ search, estado: estadoF })); }, [search, estadoF]);
  const hayFiltros = !!(search || estadoF);
  const limpiarFiltros = () => { setSearch(''); setEstadoF(''); };

  // El filtrado se hace en el backend (hay muchos clientes paginados).
  const paramsClientes = {};
  if (search) paramsClientes.search = search;
  if (estadoF) paramsClientes.activo = estadoF;

  const { data: finanzas } = useQuery({
    queryKey: ['config-finanzas'],
    queryFn: () => api.get('/config/finanzas').then((r) => r.data),
  });

  const { data: clientes, isLoading } = useQuery({
    queryKey: ['clientes', paramsClientes],
    queryFn: () => api.get('/clientes', { params: paramsClientes }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });

  // Paginación (10 por defecto). Volver a la pág. 1 al cambiar filtros o tamaño.
  useEffect(() => { setPage(1); }, [search, estadoF, pageSize]);
  const total = clientes?.length || 0;
  const totalPaginas = Math.max(1, Math.ceil(total / pageSize));
  const paginaActual = Math.min(page, totalPaginas);
  const desde = total ? (paginaActual - 1) * pageSize + 1 : 0;
  const hasta = Math.min(paginaActual * pageSize, total);
  const clientesPagina = (clientes || []).slice((paginaActual - 1) * pageSize, paginaActual * pageSize);

  const exportarCSV = async () => {
    const res = await api.get('/clientes/exportar', { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url; a.download = 'clientes-toro.csv';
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

  const nuevo = () => setEditando({
    nombre: '', contacto: '', email: '', telefono: '', nit: '', notas: '',
    preferenciaFactura: 'POR_CONFIRMAR', diasCredito: '', paquete: '', notaPendiente: '', notaResuelta: false,
  });
  // Facturación, crédito, paquete y nota: en un cliente existente solo los
  // cambia quien tiene `config` (Gerencia); al crearlo, quien crea clientes.
  const bloqueaFacturacion = !!editando?.id && !puede('config');
  const diasDefault = finanzas?.diasCreditoDefault ?? 5;

  if (isLoading) return <Cargando />;

  return (
    <div>
      <Titulo
        descripcion="Cartera de clientes, con sus proyectos y oportunidades."
        accion={puedeEditar && (
          <>
            {puede('clientes') && <button className="boton-secundario" onClick={() => { setImportResultado(null); setError(null); setImportar({ texto: '' }); }}><Upload aria-hidden="true" /> Importar</button>}
            <button className="boton-secundario" onClick={exportarCSV} disabled={!total}><Download aria-hidden="true" /> Exportar</button>
            {puede('clientes') && <button className="boton" onClick={nuevo}><Plus aria-hidden="true" /> Nuevo cliente</button>}
          </>
        )}
      >Clientes</Titulo>

      {puede('cobrar') && (
        <div className="mb-5">
          <Segmentado etiqueta="Vista de clientes" valor={enPagos ? 'pagos' : 'directorio'} onCambiar={setVista}
            opciones={[{ valor: 'directorio', etiqueta: 'Directorio' }, { valor: 'pagos', etiqueta: 'Pagos' }]} />
        </div>
      )}
      {enPagos ? <PagosClientes /> : (<>

      {importResultado && (
        <Aviso tono="success" className="mb-4">
          {importResultado.importados} clientes importados, {importResultado.omitidos} omitidos (nombre vacío o duplicado).
        </Aviso>
      )}

      {/* Filtros */}
      <div className="tg-filtros">
        <div className="flex-1 min-w-[200px]">
          <label className="etiqueta" htmlFor="clientes-buscar">Buscar</label>
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-tg-muted pointer-events-none" aria-hidden="true" />
            <input id="clientes-buscar" type="search" className="campo !pl-10" placeholder="Nombre o NIT…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="etiqueta" htmlFor="clientes-estado">Estado</label>
          <select id="clientes-estado" className="campo !w-auto text-sm" value={estadoF} onChange={(e) => setEstadoF(e.target.value)}>
            <option value="">Todos</option>
            <option value="true">Activo</option>
            <option value="false">Inactivo</option>
          </select>
        </div>
        {hayFiltros && <button className="boton-secundario" onClick={limpiarFiltros}>Limpiar filtros</button>}
      </div>

      {clientes.length === 0 ? <Vacio>{hayFiltros ? 'No hay clientes con estos filtros.' : 'Aún no hay clientes. Crea el primero.'}</Vacio> : (
        <>
        <Tabla columnas={['Nombre', 'Contacto', 'Proyectos', 'Oportunidades', 'Estado', '']}>
          {clientesPagina.map((c) => (
            <Fila key={c.id} onClick={() => navigate(`/clientes/${c.id}`)}>
              <Celda className="font-semibold">
                <span className="inline-flex items-center gap-2">{c.nombre}<BadgePausa info={pausados.get(c.id)} /></span>
              </Celda>
              <Celda>{c.contacto || c.email || '—'}</Celda>
              <Celda>{c._count.proyectos}</Celda>
              <Celda>{c._count.oportunidades}</Celda>
              <Celda>
                {puedeEditar ? (
                  <Interruptor
                    activo={c.activo}
                    titulo={c.activo ? 'Marcar como inactivo' : 'Marcar como activo'}
                    onCambiar={(activo) => cambiarActivo.mutate({ id: c.id, activo })}
                  />
                ) : (
                  <Badge tono={c.activo ? 'success' : undefined}>{c.activo ? 'Activo' : 'Inactivo'}</Badge>
                )}
              </Celda>
              <Celda>
                {puedeEditar && <BotonesFila onEditar={() => setEditando(c)} onEliminar={() => setEliminando(c)} />}
              </Celda>
            </Fila>
          ))}
        </Tabla>
        <Paginacion
          pagina={paginaActual}
          totalPaginas={totalPaginas}
          onPagina={setPage}
          desde={desde}
          hasta={hasta}
          total={total}
          tamano={pageSize}
          onTamano={setPageSize}
          nombre="clientes"
        />
        </>
      )}
      </>)}

      <Modal abierto={!!editando} titulo={editando?.id ? 'Editar cliente' : 'Nuevo cliente'} onCerrar={() => setEditando(null)}>
        {editando && (
          <form onSubmit={(e) => { e.preventDefault(); guardar.mutate(editando); }} className="space-y-3">
            <ErrorAviso error={error} />
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Nombre">
                <input className="campo" value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} required />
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
            <fieldset className="tg-hundida p-3 space-y-3" disabled={bloqueaFacturacion}>
              <legend className="sr-only">Facturación y crédito</legend>
              <div className="text-sm font-semibold" aria-hidden="true">Facturación y crédito</div>
              {bloqueaFacturacion && <p className="text-xs text-tg-muted">Solo Administración puede cambiar estos datos.</p>}
              <div className="grid grid-cols-2 gap-3">
                <Campo etiqueta="¿Lleva factura?">
                  <select className="campo" value={editando.preferenciaFactura || 'POR_CONFIRMAR'} onChange={(e) => setEditando({ ...editando, preferenciaFactura: e.target.value })}>
                    {Object.entries(PREFERENCIA_FACTURA).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                  </select>
                </Campo>
                <Campo etiqueta="Días de crédito">
                  <input type="number" min="0" max="120" step="1" inputMode="numeric" className="campo"
                    placeholder={`${diasDefault} (por defecto)`}
                    value={editando.diasCredito ?? ''} onChange={(e) => setEditando({ ...editando, diasCredito: e.target.value })} />
                </Campo>
                <div className="col-span-2">
                  <Campo etiqueta="Paquete contratado">
                    <input className="campo" maxLength={300} value={editando.paquete || ''} onChange={(e) => setEditando({ ...editando, paquete: e.target.value })} />
                  </Campo>
                </div>
              </div>
              <p className="text-xs text-tg-muted">«No» hace que sus cuentas se emitan sin factura (sin IVA). 0 días de crédito = contado.</p>
              <Campo etiqueta="Dato por aclarar">
                <textarea className="campo" rows={2} maxLength={1000} placeholder="Algo pendiente de confirmar con el cliente (aparece en la Bandeja)"
                  value={editando.notaPendiente || ''} onChange={(e) => setEditando({ ...editando, notaPendiente: e.target.value })} />
              </Campo>
              {editando.notaPendiente && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={!!editando.notaResuelta} onChange={(e) => setEditando({ ...editando, notaResuelta: e.target.checked })} />
                  Resuelto
                </label>
              )}
            </fieldset>
            {editando.id && (
              <Interruptor
                activo={editando.activo}
                etiquetas={['Cliente activo', 'Cliente inactivo']}
                onCambiar={(activo) => setEditando({ ...editando, activo })}
              />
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
            <p className="text-sm text-tg-muted">
              Pega un arreglo JSON o un CSV. Se detecta automáticamente el formato nativo
              (nombre, contactoPrincipal, estado) o el exportado de HubSpot (Companies).
            </p>
            <textarea
              className="campo font-mono text-xs" rows={8}
              placeholder={'nombre,contactoPrincipal,estado\n— o CSV de HubSpot (Companies) —'}
              value={importar.texto}
              onChange={(e) => setImportar({ texto: e.target.value })}
            />
            <label className="boton-secundario cursor-pointer">
              <Upload aria-hidden="true" /> Subir archivo CSV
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
