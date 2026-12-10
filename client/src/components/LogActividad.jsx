import { useState, Fragment } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ArrowRight, FileDown, X } from 'lucide-react';
import { Panel, Badge, Aviso, Paginacion } from './ui/Basicos';

// Acción → etiqueta + tono del badge (sin tono = neutro)
const ACCION_INFO = {
  CREAR: ['Creó', 'success'],
  EDITAR: ['Editó', 'info'],
  ELIMINAR: ['Eliminó', 'danger'],
  RESTAURAR: ['Restauró', 'success'],
  DUPLICAR: ['Duplicó', 'info'],
  MARCAR_PAGADA: ['Marcó pagada', 'success'],
  DESHACER_PAGO: ['Deshizo pago', 'warning'],
  REGISTRAR_COBRO: ['Registró cobro', 'success'],
  ANULAR_COBRO: ['Anuló cobro', 'warning'],
  RECORDAR: ['Preparó recordatorio', 'accent'],
  PREPARAR_ESTADOS: ['Preparó estados de cuenta', 'accent'],
  MENSAJE_ENVIADO: ['Envió mensaje', 'success'],
  EJECUTAR_AUTOMATIZACION: ['Ejecutó automatización', 'info'],
  CAMBIAR_ETAPA: ['Cambió etapa', 'accent'],
  SUBIR_ARCHIVO: ['Subió archivo', 'info'],
  ELIMINAR_ARCHIVO: ['Quitó archivo', 'danger'],
  LOGIN: ['Inició sesión'],
  LOGOUT: ['Cerró sesión'],
  EXPORTAR_PDF: ['Exportó PDF'],
  ENVIAR_COTIZACION: ['Envió cotización', 'accent'],
  CAMBIAR_ESTADO: ['Cambió estado', 'accent'],
};
const ACCIONES = Object.keys(ACCION_INFO);

// Módulos del log (badge neutro: el color de módulo es solo para íconos de orientación)
// Sin 'EMPRESA': ya no hay CRUD de empresas (los Datos de Toro se registran como SISTEMA).
// Las entradas históricas de ese tipo siguen visibles con "Todos".
const MODULOS = ['PROYECTO', 'CLIENTE', 'FACTURA', 'COTIZACION', 'PAUTA', 'CAMPAÑA', 'COSTO', 'EQUIPO', 'USUARIO', 'OPORTUNIDAD', 'SISTEMA'];
const NOMBRE_MODULO = { COTIZACION: 'Cotización' };
const nombreModulo = (m) => NOMBRE_MODULO[m] || (m ? m.charAt(0) + m.slice(1).toLowerCase() : '—');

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
    if (ruta && l.entidadId != null) return <Link to={`${ruta}${l.entidadId}`} className="tg-enlace">{nombre}</Link>;
    return <span>{nombre}</span>;
  };

  return (
    <Panel
      titulo="Log de actividad"
      subtitulo={esAdmin ? 'Quién hizo qué y cuándo en el sistema.' : 'Tus acciones recientes en el sistema.'}
      className="mb-3"
      accion={<button className="boton-secundario" onClick={exportarCSV} disabled={!total}><FileDown aria-hidden="true" /> Exportar CSV</button>}
    >
      {/* Filtros */}
      <div className="tg-filtros">
        {esAdmin && (
          <div>
            <label className="etiqueta" htmlFor="log-usuario">Usuario</label>
            <select id="log-usuario" className="campo" value={filtros.usuarioId} onChange={(e) => set('usuarioId', e.target.value)}>
              <option value="">Todos</option>
              {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="etiqueta" htmlFor="log-modulo">Módulo</label>
          <select id="log-modulo" className="campo" value={filtros.entidadTipo} onChange={(e) => set('entidadTipo', e.target.value)}>
            <option value="">Todos</option>
            {MODULOS.map((m) => <option key={m} value={m}>{nombreModulo(m)}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta" htmlFor="log-accion">Acción</label>
          <select id="log-accion" className="campo" value={filtros.accion} onChange={(e) => set('accion', e.target.value)}>
            <option value="">Todas</option>
            {ACCIONES.map((a) => <option key={a} value={a}>{ACCION_INFO[a][0]}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta" htmlFor="log-desde">Desde</label>
          <input id="log-desde" type="date" className="campo" value={filtros.desde} onChange={(e) => set('desde', e.target.value)} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="log-hasta">Hasta</label>
          <input id="log-hasta" type="date" className="campo" value={filtros.hasta} onChange={(e) => set('hasta', e.target.value)} />
        </div>
        <button className="tg-boton-texto self-end mb-0.5" onClick={limpiar}><X className="w-4 h-4" aria-hidden="true" /> Limpiar filtros</button>
      </div>

      {entidadId && (
        <Aviso tono="info" className="mb-3">
          Filtrando por un elemento específico ({nombreModulo(filtros.entidadTipo) || 'elemento'} #{entidadId}).{' '}
          <button className="tg-enlace font-semibold" onClick={limpiar}>Ver todo</button>
        </Aviso>
      )}

      {/* Tabla */}
      <div className="tg-tabla !p-0">
        <table>
          <thead>
            <tr>
              {['Fecha y hora', 'Usuario', 'Acción', 'Módulo', 'Elemento', 'Detalle'].map((h) => (
                <th key={h} scope="col">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!logs.length && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-tg-muted">{isFetching ? 'Cargando…' : 'No hay actividad para los filtros seleccionados.'}</td></tr>
            )}
            {logs.map((l) => {
              const [etq, tono] = ACCION_INFO[l.accion] || [l.accion];
              const hayCambios = l.valorAntes || l.valorDespues;
              const abierto = expandido === l.id;
              return (
                <Fragment key={l.id}>
                  <tr>
                    <td className="px-4 py-3 whitespace-nowrap text-tg-muted">{fmtFecha(l.creadoEn)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold bg-tg-primary text-tg-primary-ink" aria-hidden="true">{iniciales(l.usuarioNombre)}</span>
                        {l.usuarioNombre}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap"><Badge tono={tono}>{etq}</Badge></td>
                    <td className="px-4 py-3 whitespace-nowrap"><Badge>{nombreModulo(l.entidadTipo)}</Badge></td>
                    <td className="px-4 py-3 max-w-[240px] truncate">{elementoCelda(l)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {hayCambios
                        ? <button className="tg-boton-texto chico" aria-expanded={abierto} onClick={() => setExpandido(abierto ? null : l.id)}>{abierto ? 'Ocultar' : 'Ver cambios'}</button>
                        : <span className="text-tg-muted">—</span>}
                    </td>
                  </tr>
                  {abierto && hayCambios && (
                    <tr>
                      <td colSpan={6} className="px-4 py-3">
                        <div className="tg-hundida p-3"><Diff antes={l.valorAntes} despues={l.valorDespues} /></div>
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
      {total > 0 && (
        <div className="mt-3">
          <Paginacion pagina={page} totalPaginas={totalPaginas} onPagina={setPage} desde={desde} hasta={hasta} total={total} />
        </div>
      )}
      {data?.totalReal > 100 && (
        <p className="text-xs text-tg-muted mt-2">Mostrando los últimos 100 registros. Usa Exportar CSV para ver el historial completo.</p>
      )}
    </Panel>
  );
}

// Diff campo: antes → después
function Diff({ antes, despues }) {
  const a = antes || {}, d = despues || {};
  const claves = [...new Set([...Object.keys(a), ...Object.keys(d)])];
  const fmt = (v) => (v == null ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));
  if (!claves.length) return <span className="text-tg-muted text-xs">Sin detalle de cambios.</span>;
  return (
    <dl className="space-y-1.5 text-xs">
      {claves.map((k) => (
        <div key={k} className="flex flex-wrap items-center gap-2">
          <dt className="font-semibold text-tg-muted min-w-[120px]">{k}</dt>
          <dd className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-tg-danger line-through break-all"><span className="sr-only">Antes: </span>{fmt(a[k])}</span>
            <ArrowRight className="w-3.5 h-3.5 text-tg-muted shrink-0" aria-hidden="true" />
            <span className="text-tg-success break-all"><span className="sr-only">Después: </span>{fmt(d[k])}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
