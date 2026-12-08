import { useState, Fragment } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

// Acción → etiqueta + clases de color del badge
const ACCION_INFO = {
  CREAR: ['Creó', 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300'],
  EDITAR: ['Editó', 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'],
  ELIMINAR: ['Eliminó', 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'],
  RESTAURAR: ['Restauró', 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300'],
  DUPLICAR: ['Duplicó', 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300'],
  MARCAR_PAGADA: ['Marcó pagada', 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'],
  DESHACER_PAGO: ['Deshizo pago', 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300'],
  CAMBIAR_ETAPA: ['Cambió etapa', 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'],
  SUBIR_ARCHIVO: ['Subió archivo', 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300'],
  ELIMINAR_ARCHIVO: ['Quitó archivo', 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'],
  LOGIN: ['Inició sesión', 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'],
  LOGOUT: ['Cerró sesión', 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'],
  EXPORTAR_PDF: ['Exportó PDF', 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'],
  ENVIAR_COTIZACION: ['Envió cotización', 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'],
  CAMBIAR_ESTADO: ['Cambió estado', 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300'],
};
const ACCIONES = Object.keys(ACCION_INFO);

const MODULO_COLOR = {
  PROYECTO: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  CLIENTE: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  FACTURA: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  COTIZACION: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  PAUTA: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  'CAMPAÑA': 'bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300',
  COSTO: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  EQUIPO: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  USUARIO: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  OPORTUNIDAD: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  EMPRESA: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
  SISTEMA: 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300',
};
const MODULOS = Object.keys(MODULO_COLOR);

// Rutas de detalle para hacer clickeable el elemento afectado
const RUTA_DETALLE = { PROYECTO: '/proyectos/', CLIENTE: '/clientes/', COTIZACION: '/cotizaciones/', PAUTA: '/pautas/', EQUIPO: '/colaboradores/' };

const iniciales = (n) => (n || '?').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
const fmtFecha = (f) => {
  const d = new Date(f);
  const fecha = d.toLocaleDateString('es-GT', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Guatemala' });
  const hora = d.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Guatemala' });
  return `${fecha}, ${hora}`;
};

const FILTROS_VACIOS = { usuarioId: '', accion: '', entidadTipo: '', desde: '', hasta: '' };

export default function LogActividad() {
  const { esAdmin } = useAuth();
  const [sp, setSp] = useSearchParams();
  // Enlace profundo desde "Ver todo el historial": filtra por un elemento específico.
  const entidadTipoUrl = sp.get('entidadTipo') || '';
  const entidadIdUrl = sp.get('entidadId') || '';
  const [filtros, setFiltros] = useState({ ...FILTROS_VACIOS, entidadTipo: entidadTipoUrl });
  const [entidadId, setEntidadId] = useState(entidadIdUrl);
  const [page, setPage] = useState(1);
  const [expandido, setExpandido] = useState(null);
  const LIMIT = 10;

  // El filtro por usuario solo aplica a Admin (Editor/Lector solo ven sus propias acciones).
  const { data: usuarios = [] } = useQuery({ queryKey: ['log-usuarios'], queryFn: () => api.get('/config/usuarios').then((r) => r.data), enabled: esAdmin });

  const params = { ...Object.fromEntries(Object.entries(filtros).filter(([, v]) => v)), ...(entidadId ? { entidadId } : {}), page, limit: LIMIT };
  const { data, isFetching } = useQuery({ queryKey: ['logs', filtros, page], queryFn: () => api.get('/logs', { params }).then((r) => r.data), keepPreviousData: true });

  const set = (k, v) => { setFiltros((f) => ({ ...f, [k]: v })); setPage(1); };
  const limpiar = () => { setFiltros(FILTROS_VACIOS); setEntidadId(''); setPage(1); setSp({}, { replace: true }); };

  const exportarCSV = async () => {
    const res = await api.get('/logs/csv', { params: Object.fromEntries(Object.entries(filtros).filter(([, v]) => v)), responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url; a.download = `log-actividad-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  };

  const total = data?.total ?? 0;
  const logs = data?.logs ?? [];
  const totalPaginas = Math.max(1, Math.ceil(total / LIMIT));
  const desde = total ? (page - 1) * LIMIT + 1 : 0;
  const hasta = Math.min(page * LIMIT, total);

  const elementoCelda = (l) => {
    const nombre = l.entidadNombre || (l.entidadId != null ? `#${l.entidadId}` : '—');
    const ruta = RUTA_DETALLE[l.entidadTipo];
    if (ruta && l.entidadId != null) return <Link to={`${ruta}${l.entidadId}`} className="text-[color:var(--accent-from)] hover:underline">{nombre}</Link>;
    return <span>{nombre}</span>;
  };

  return (
    <div className="tarjeta mb-6">
      <h2 className="!text-xl mb-3">Log de actividad</h2>

      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-3 mb-4">
        {esAdmin && (
          <div>
            <label className="etiqueta">Usuario</label>
            <select className="campo !w-auto text-sm" value={filtros.usuarioId} onChange={(e) => set('usuarioId', e.target.value)}>
              <option value="">Todos</option>
              {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="etiqueta">Módulo</label>
          <select className="campo !w-auto text-sm" value={filtros.entidadTipo} onChange={(e) => set('entidadTipo', e.target.value)}>
            <option value="">Todos</option>
            {MODULOS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta">Acción</label>
          <select className="campo !w-auto text-sm" value={filtros.accion} onChange={(e) => set('accion', e.target.value)}>
            <option value="">Todas</option>
            {ACCIONES.map((a) => <option key={a} value={a}>{ACCION_INFO[a][0]}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta">Desde</label>
          <input type="date" className="campo !w-auto text-sm" value={filtros.desde} onChange={(e) => set('desde', e.target.value)} />
        </div>
        <div>
          <label className="etiqueta">Hasta</label>
          <input type="date" className="campo !w-auto text-sm" value={filtros.hasta} onChange={(e) => set('hasta', e.target.value)} />
        </div>
        <button className="boton-secundario !py-1.5 text-sm" onClick={limpiar}>Limpiar filtros</button>
        <button className="boton !py-1.5 text-sm ml-auto" onClick={exportarCSV} disabled={!total}>Exportar CSV</button>
      </div>

      {entidadId && (
        <div className="mb-3 text-sm rounded-lg px-3 py-2 bg-[color:var(--accent-from)]/10 text-[color:var(--accent-from)] flex items-center gap-2">
          Filtrando por un elemento específico ({filtros.entidadTipo || 'elemento'} #{entidadId}).
          <button className="underline" onClick={limpiar}>Ver todo</button>
        </div>
      )}

      {/* Tabla */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
              {['Fecha/hora', 'Usuario', 'Acción', 'Módulo', 'Elemento', 'Detalle'].map((h) => (
                <th key={h} className="px-3 py-2 font-semibold whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!logs.length && (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-neutral-500">{isFetching ? 'Cargando…' : 'No hay actividad para los filtros seleccionados.'}</td></tr>
            )}
            {logs.map((l) => {
              const [etq, clase] = ACCION_INFO[l.accion] || [l.accion, 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'];
              const hayCambios = l.valorAntes || l.valorDespues;
              const abierto = expandido === l.id;
              return (
                <Fragment key={l.id}>
                  <tr className="border-b border-neutral-100 dark:border-neutral-900">
                    <td className="px-3 py-2 whitespace-nowrap text-neutral-500">{fmtFecha(l.creadoEn)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ backgroundImage: 'var(--accent-grad)' }}>{iniciales(l.usuarioNombre)}</span>
                        {l.usuarioNombre}
                      </span>
                    </td>
                    <td className="px-3 py-2"><span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${clase}`}>{etq}</span></td>
                    <td className="px-3 py-2"><span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${MODULO_COLOR[l.entidadTipo] || 'bg-neutral-200 text-neutral-600'}`}>{l.entidadTipo}</span></td>
                    <td className="px-3 py-2 max-w-[220px] truncate">{elementoCelda(l)}</td>
                    <td className="px-3 py-2">
                      {hayCambios
                        ? <button className="text-xs text-[color:var(--accent-from)] hover:underline" onClick={() => setExpandido(abierto ? null : l.id)}>{abierto ? 'Ocultar' : 'Ver cambios'}</button>
                        : <span className="text-neutral-500">—</span>}
                    </td>
                  </tr>
                  {abierto && hayCambios && (
                    <tr className="bg-neutral-50 dark:bg-neutral-900/50">
                      <td colSpan={6} className="px-3 py-2">
                        <Diff antes={l.valorAntes} despues={l.valorDespues} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Paginación */}
      <div className="flex items-center justify-between mt-3 text-sm">
        <span className="text-neutral-500">Mostrando {desde}-{hasta} de {total} registros</span>
        <div className="flex gap-2">
          <button className="boton-secundario !py-1 text-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</button>
          <button className="boton-secundario !py-1 text-sm" disabled={page >= totalPaginas} onClick={() => setPage((p) => p + 1)}>Siguiente</button>
        </div>
      </div>
      {data?.totalReal > 100 && (
        <p className="text-xs text-neutral-500 mt-2">Mostrando los últimos 100 registros. Usa Exportar CSV para ver el historial completo.</p>
      )}
    </div>
  );
}

// Diff campo: antes → después
function Diff({ antes, despues }) {
  const a = antes || {}, d = despues || {};
  const claves = [...new Set([...Object.keys(a), ...Object.keys(d)])];
  const fmt = (v) => (v == null ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));
  if (!claves.length) return <span className="text-neutral-500 text-xs">Sin detalle de cambios.</span>;
  return (
    <div className="space-y-1 text-xs">
      {claves.map((k) => (
        <div key={k} className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-neutral-500 min-w-[120px]">{k}</span>
          <span className="text-red-500 line-through">{fmt(a[k])}</span>
          <span className="text-neutral-500">→</span>
          <span className="text-green-600 dark:text-green-400">{fmt(d[k])}</span>
        </div>
      ))}
    </div>
  );
}
