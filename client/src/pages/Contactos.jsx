import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload, Download, LayoutList, Kanban as LayoutKanban, Plus, Search } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { fechaCorta } from '../utils/formato';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, BotonesFila, Confirmar, Segmentado, Paginacion, Aviso } from '../components/ui/Basicos';
import Tablero from '../components/kanban/Tablero';
import PanelContacto from '../components/PanelContacto';
import { ESTADOS, ESTADO_TONO, iniciales } from '../utils/estadosContacto';

// Orden de columnas del kanban (fijo, independiente del orden del selector).
const ORDEN_KANBAN = ['Nuevo', 'Abierto', 'En curso', 'Negocio abierto', 'Sin calificar', 'Intento de contacto', 'Conectado', 'Mal momento'];
const COLUMNAS_KANBAN = ORDEN_KANBAN.map((e) => ({ id: e, nombre: e, tono: ESTADO_TONO[e] }));

const contactoVacio = () => ({ nombre: '', correo: '', telefono: '', estado: 'Nuevo', empresaId: '', notas: '' });

// Parser de una línea CSV que respeta comillas dobles (HubSpot suele entrecomillar).
function parseCSVLine(linea) {
  const out = [];
  let actual = '', dentroComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const ch = linea[i];
    if (ch === '"') {
      if (dentroComillas && linea[i + 1] === '"') { actual += '"'; i++; }
      else dentroComillas = !dentroComillas;
    } else if (ch === ',' && !dentroComillas) {
      out.push(actual); actual = '';
    } else {
      actual += ch;
    }
  }
  out.push(actual);
  return out;
}

export default function Contactos() {
  const qc = useQueryClient();
  const { puedeEditar } = useAuth();
  const { empresas } = useEmpresa();
  const [search, setSearch] = usePersistedState('contactos.search', '');
  const [estadoF, setEstadoF] = usePersistedState('contactos.estado', '');
  const [empresaF, setEmpresaF] = usePersistedState('contactos.empresa', '');
  const [vista, setVista] = usePersistedState('contactos.vista', 'tabla'); // 'tabla' | 'panel'
  const [pageSize, setPageSize] = usePersistedState('contactos.pageSize', 10);
  const [page, setPage] = useState(1);
  const [selId, setSelId] = useState(null); // contacto abierto en el panel lateral
  const [editando, setEditando] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [importar, setImportar] = useState(null); // { texto } cuando el modal está abierto
  const [importResultado, setImportResultado] = useState(null);
  const [error, setError] = useState(null);

  const params = {};
  if (search) params.search = search;
  if (estadoF) params.estado = estadoF;
  if (empresaF) params.empresaId = empresaF;

  const { data: contactos = [], isLoading } = useQuery({
    queryKey: ['contactos', search, estadoF, empresaF],
    queryFn: () => api.get('/contactos', { params }).then((r) => r.data),
  });

  // Paginación de la tabla (10 por defecto). Al cambiar filtros o tamaño, volver a la pág. 1.
  useEffect(() => { setPage(1); }, [search, estadoF, empresaF, pageSize]);
  const totalPaginas = Math.max(1, Math.ceil(contactos.length / pageSize));
  const paginaActual = Math.min(page, totalPaginas);
  const desde = contactos.length ? (paginaActual - 1) * pageSize + 1 : 0;
  const hasta = Math.min(paginaActual * pageSize, contactos.length);
  const contactosPagina = contactos.slice((paginaActual - 1) * pageSize, paginaActual * pageSize);

  const recargar = () => qc.invalidateQueries({ queryKey: ['contactos'] });

  const guardar = useMutation({
    mutationFn: (c) => (c.id ? api.put(`/contactos/${c.id}`, c) : api.post('/contactos', c)),
    onSuccess: () => { recargar(); setEditando(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const eliminar = useMutation({
    mutationFn: (id) => api.delete(`/contactos/${id}`),
    onSuccess: () => { recargar(); setEliminando(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  // Cambio de estado por drag & drop en el kanban (optimista para evitar el salto).
  const moverEstado = useMutation({
    mutationFn: ({ contacto, estado }) => api.put(`/contactos/${contacto.id}`, { ...contacto, empresaId: contacto.empresaId ?? '', estado }),
    onMutate: ({ contacto, estado }) => {
      const key = ['contactos', search, estadoF, empresaF];
      const previo = qc.getQueryData(key);
      qc.setQueryData(key, (old) => (old || []).map((c) => (c.id === contacto.id ? { ...c, estado } : c)));
      return { key, previo };
    },
    onError: (_e, _v, ctx) => { if (ctx) qc.setQueryData(ctx.key, ctx.previo); },
    onSettled: recargar,
  });
  const importarMut = useMutation({
    mutationFn: (lista) => api.post('/contactos/importar', lista).then((r) => r.data),
    onSuccess: (res) => { recargar(); setImportResultado(res); setImportar(null); },
    onError: (err) => setError(mensajeError(err)),
  });

  const exportarCSV = async () => {
    const res = await api.get('/contactos/exportar', { params, responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url; a.download = `contactos-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  };

  // Parseo del modal de importación: acepta JSON (array) o CSV con cabecera.
  const procesarImportacion = () => {
    setError(null);
    const texto = (importar?.texto || '').trim();
    if (!texto) return setError('Pega contactos en JSON o CSV');
    let lista;
    try {
      if (texto.startsWith('[') || texto.startsWith('{')) {
        const json = JSON.parse(texto);
        lista = Array.isArray(json) ? json : [json];
      } else {
        // CSV: se conservan todas las columnas con su cabecera original; el backend
        // normaliza tanto el formato nativo como el de HubSpot.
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

  const set = (patch) => setEditando({ ...editando, ...patch });

  return (
    <div>
      <Titulo
        descripcion="Personas y empresas con las que conversamos, antes de convertirse en oportunidades."
        accion={puedeEditar && (
          <>
            <button className="boton-secundario" onClick={() => { setImportResultado(null); setError(null); setImportar({ texto: '' }); }}><Upload aria-hidden="true" /> Importar</button>
            <button className="boton-secundario" onClick={exportarCSV} disabled={!contactos.length}><Download aria-hidden="true" /> Exportar</button>
            <button className="boton" onClick={() => { setError(null); setEditando(contactoVacio()); }}><Plus aria-hidden="true" /> Nuevo contacto</button>
          </>
        )}
      >
        Contactos
      </Titulo>

      {importResultado && (
        <Aviso tono="success" className="mb-4">
          {importResultado.importados} contactos importados, {importResultado.omitidos} omitidos por duplicado.
        </Aviso>
      )}
      <ErrorAviso error={error} />

      {/* Filtros + selector de vista */}
      <div className="tg-filtros">
        <div className="w-full sm:flex-1 sm:min-w-[220px]">
          <label className="etiqueta" htmlFor="contactos-buscar">Buscar</label>
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-tg-muted pointer-events-none" aria-hidden="true" />
            <input id="contactos-buscar" className="campo !pl-10" placeholder="Nombre, correo o teléfono…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="etiqueta" htmlFor="contactos-estado">Estado</label>
          <select id="contactos-estado" className="campo !w-auto" value={estadoF} onChange={(e) => setEstadoF(e.target.value)}>
            <option value="">Todos</option>
            {ESTADOS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta" htmlFor="contactos-empresa">Empresa</label>
          <select id="contactos-empresa" className="campo !w-auto" value={empresaF} onChange={(e) => setEmpresaF(e.target.value)}>
            <option value="">Todas</option>
            {empresas.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
          </select>
        </div>
        <div className="sm:ml-auto">
          <Segmentado
            etiqueta="Vista"
            valor={vista}
            onCambiar={setVista}
            opciones={[
              { valor: 'tabla', etiqueta: <><LayoutList aria-hidden="true" /> Tabla</> },
              { valor: 'panel', etiqueta: <><LayoutKanban aria-hidden="true" /> Tablero</> },
            ]}
          />
        </div>
      </div>

      {isLoading ? <Cargando /> : (contactos.length === 0 && vista === 'tabla') ? <Vacio>Sin contactos. Crea uno con “Nuevo contacto”.</Vacio> : vista === 'tabla' ? (
        <>
        <Tabla
          columnas={['Nombre', 'Correo', 'Teléfono', 'Empresa', 'Estado', 'Creado', '']}
        >
          {contactosPagina.map((c) => (
            <Fila key={c.id} onClick={() => setSelId(c.id)}>
              <Celda className="font-semibold">{c.nombre}</Celda>
              <Celda>{c.correo || '—'}</Celda>
              <Celda className="whitespace-nowrap">{c.telefono || '—'}</Celda>
              <Celda>{c.empresa?.nombre || '—'}</Celda>
              <Celda><Badge tono={ESTADO_TONO[c.estado]}>{c.estado}</Badge></Celda>
              <Celda className="whitespace-nowrap">{fechaCorta(c.creadoEn)}</Celda>
              <Celda>{puedeEditar && <BotonesFila onEditar={() => { setError(null); setEditando({ ...c, empresaId: c.empresaId ?? '', correo: c.correo ?? '', telefono: c.telefono ?? '', notas: c.notas ?? '' }); }} onEliminar={() => setEliminando(c)} />}</Celda>
            </Fila>
          ))}
        </Tabla>
        <Paginacion
          pagina={paginaActual}
          totalPaginas={totalPaginas}
          onPagina={setPage}
          desde={desde}
          hasta={hasta}
          total={contactos.length}
          tamano={pageSize}
          onTamano={setPageSize}
          nombre="contactos"
        />
        </>
      ) : (
        <Tablero
          columnas={COLUMNAS_KANBAN}
          items={contactos}
          columnaDe={(c) => (ESTADOS.includes(c.estado) ? c.estado : 'Nuevo')}
          alMover={puedeEditar ? (contacto, estado) => moverEstado.mutate({ contacto, estado }) : () => {}}
          deshabilitado={!puedeEditar}
          renderTarjeta={(c) => (
            <div onClick={() => setSelId(c.id)} className="cursor-pointer">
              <div className="flex items-center gap-2.5">
                <span className="grid place-items-center w-8 h-8 shrink-0 rounded-full text-[11px] font-semibold bg-tg-primary text-tg-primary-ink" aria-hidden="true">{iniciales(c.nombre)}</span>
                <div className="min-w-0">
                  <div className="font-semibold text-sm truncate">{c.nombre}</div>
                  {c.empresa?.nombre && <div className="text-[11px] text-tg-accent-text truncate">{c.empresa.nombre}</div>}
                </div>
              </div>
              {(c.correo || c.telefono) && (
                <div className="text-[11px] text-tg-muted mt-1.5 truncate">{[c.correo, c.telefono].filter(Boolean).join(' · ')}</div>
              )}
            </div>
          )}
        />
      )}

      {/* Modal nuevo/editar */}
      <Modal abierto={!!editando} titulo={editando?.id ? 'Editar contacto' : 'Nuevo contacto'} onCerrar={() => setEditando(null)}>
        {editando && (
          <form onSubmit={(e) => { e.preventDefault(); guardar.mutate(editando); }} className="space-y-3">
            <ErrorAviso error={error} />
            <Campo etiqueta="Nombre"><input className="campo" value={editando.nombre} onChange={(e) => set({ nombre: e.target.value })} required /></Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Correo"><input type="email" className="campo" value={editando.correo} onChange={(e) => set({ correo: e.target.value })} /></Campo>
              <Campo etiqueta="Teléfono"><input className="campo" value={editando.telefono} onChange={(e) => set({ telefono: e.target.value })} /></Campo>
              <Campo etiqueta="Estado">
                <select className="campo" value={editando.estado} onChange={(e) => set({ estado: e.target.value })}>
                  {ESTADOS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Empresa">
                <select className="campo" value={editando.empresaId} onChange={(e) => set({ empresaId: e.target.value })}>
                  <option value="">— Sin empresa —</option>
                  {empresas.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
                </select>
              </Campo>
            </div>
            <Campo etiqueta="Notas"><textarea className="campo" rows={3} value={editando.notas} onChange={(e) => set({ notas: e.target.value })} /></Campo>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="boton-secundario" onClick={() => setEditando(null)}>Cancelar</button>
              <button className="boton" disabled={guardar.isPending}>Guardar</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal importar */}
      <Modal abierto={!!importar} titulo="Importar contactos" onCerrar={() => setImportar(null)}>
        {importar && (
          <div className="space-y-3">
            <ErrorAviso error={error} />
            <p className="text-sm text-tg-muted">Pega un arreglo JSON o un CSV con cabecera. Columnas: nombre, correo, telefono, estado, empresa.</p>
            <textarea
              className="campo font-mono text-xs" rows={8}
              placeholder={'[{"nombre":"Ana","correo":"ana@x.com","empresa":"Toro Content Factory"}]\n— o —\nnombre,correo,telefono,estado,empresa'}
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
              <button type="button" className="boton" disabled={importarMut.isPending} onClick={procesarImportacion}>{importarMut.isPending ? 'Importando…' : 'Importar contactos'}</button>
            </div>
          </div>
        )}
      </Modal>

      <Confirmar
        abierto={!!eliminando}
        mensaje={`¿Eliminar a ${eliminando?.nombre}?`}
        onCerrar={() => setEliminando(null)}
        onConfirmar={() => eliminar.mutate(eliminando.id)}
        pendiente={eliminar.isPending}
      />

      {selId && contactos.find((c) => c.id === selId) && (
        <PanelContacto key={selId} contacto={contactos.find((c) => c.id === selId)} empresas={empresas} onCerrar={() => setSelId(null)} />
      )}
    </div>
  );
}
