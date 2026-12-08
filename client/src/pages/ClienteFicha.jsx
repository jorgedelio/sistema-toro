import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { dinero, fechaCorta, ESTADOS_COTIZACION, ETAPAS_VENTA } from '../utils/formato';
import { Titulo, Tabla, Fila, Celda, Badge, Cargando, BotonesFila, Confirmar } from '../components/ui/Basicos';
import KpiCard from '../components/ui/KpiCard';
import { MODULOS } from '../theme/modulos';
import PanelNotas, { IconoNota } from '../components/PanelNotas';
import ActividadReciente from '../components/ActividadReciente';
import NotaFijadaHeader from '../components/NotaFijadaHeader';

const ROJO = '#ef4444', AMARILLO = '#eab308', VERDE = '#22c55e', NARANJA = '#f97316';
const colorContacto = (dias) => (dias == null ? undefined : dias > 60 ? ROJO : dias >= 30 ? AMARILLO : VERDE);

export default function ClienteFicha() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { puedeEditar } = useAuth();
  const [eliminando, setEliminando] = useState(false);
  const [errorEliminar, setErrorEliminar] = useState(null);
  const [verTodos, setVerTodos] = useState(false);

  const { data: cliente, isLoading } = useQuery({
    queryKey: ['cliente', id],
    queryFn: () => api.get(`/clientes/${id}`).then((r) => r.data),
  });
  const { data: resumen } = useQuery({
    queryKey: ['cliente-resumen', id],
    queryFn: () => api.get(`/clientes/${id}/resumen`).then((r) => r.data),
  });

  const borrar = useMutation({
    mutationFn: () => api.delete(`/clientes/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['clientes'] }); navigate('/clientes'); },
    onError: (err) => setErrorEliminar(mensajeError(err)),
  });

  if (isLoading || !cliente) return <Cargando />;

  const etapaNombre = (id) => ETAPAS_VENTA.find((e) => e.id === id)?.nombre || id;
  const facturadoProyecto = (p) => (p.cuotas || []).filter((c) => c.estado === 'PAGADA').reduce((s, c) => s + Number(c.monto), 0);
  const pendienteProyecto = (p) => (p.cuotas || []).filter((c) => c.estado !== 'PAGADA').reduce((s, c) => s + Number(c.monto), 0);
  const totalCotizacion = (c) => (c.lineas || []).reduce((s, l) => s + Number(l.cantidad) * Number(l.precioUnitario), 0);

  return (
    <div>
      <Link to="/clientes" className="text-sm text-[color:var(--accent-from)] hover:underline">← Clientes</Link>
      <Titulo accion={puedeEditar && (
        <BotonesFila
          onEditar={() => navigate(`/clientes?editar=${cliente.id}`)}
          onEliminar={() => setEliminando(true)}
        />
      )}>
        <span className="inline-flex items-center gap-2">{cliente.nombre}<NotaFijadaHeader entidadTipo="CLIENTE" entidadId={cliente.id} /></span>
      </Titulo>
      <Confirmar
        abierto={eliminando}
        mensaje={`Se eliminará el cliente "${cliente.nombre}". Si tiene proyectos o cotizaciones, el sistema lo impedirá.`}
        onCerrar={() => { setEliminando(false); setErrorEliminar(null); }}
        onConfirmar={() => borrar.mutate()}
        pendiente={borrar.isPending}
        error={errorEliminar}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="tarjeta">
          <div className="text-xs text-neutral-500 mb-1">Valor acumulado (pagado)</div>
          <div className="text-2xl font-bold text-[color:var(--accent-from)]">{dinero(cliente.valorAcumulado)}</div>
        </div>
        <div className="tarjeta">
          <div className="text-xs text-neutral-500 mb-1">Empresa</div>
          <div className="font-semibold">{cliente.empresa.nombre}</div>
          <div className="text-sm text-neutral-500">{cliente.activo ? 'Cliente activo' : 'Cliente inactivo'}</div>
        </div>
        <div className="tarjeta">
          <div className="text-xs text-neutral-500 mb-1">Contacto</div>
          <div className="text-sm">{cliente.contacto || '—'}</div>
          <div className="text-sm text-neutral-500">{cliente.email || ''} {cliente.telefono || ''}</div>
        </div>
        <div className="tarjeta">
          <div className="text-xs text-neutral-500 mb-1">NIT</div>
          <div className="text-sm">{cliente.nit || '—'}</div>
          {cliente.notas && <div className="text-sm text-neutral-500 mt-1">{cliente.notas}</div>}
        </div>
      </div>

      {/* FASE 1 — KPIs Cliente 360° */}
      {resumen && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 mb-6">
          <KpiCard titulo="Facturado total" valor={dinero(resumen.kpis.facturadoTotal)} sub="Histórico cobrado" />
          <KpiCard titulo="Por cobrar" valor={dinero(resumen.kpis.porCobrar)} sub="Facturas pendientes" color={resumen.kpis.hayVencidas ? NARANJA : undefined} />
          <KpiCard titulo="Proyectos activos" valor={resumen.kpis.proyectosActivos} sub="En curso" />
          <KpiCard titulo="Valor pipeline" valor={dinero(resumen.kpis.valorPipeline)} sub="Oportunidades abiertas" />
          <KpiCard titulo="Último contacto" valor={resumen.kpis.ultimoContacto ? fechaCorta(resumen.kpis.ultimoContacto) : '—'} sub="Última actividad" color={colorContacto(resumen.kpis.diasUltimoContacto)} />
          <KpiCard titulo="Ticket promedio" valor={dinero(resumen.kpis.ticketPromedio)} sub="Por proyecto" />
        </div>
      )}

      {/* FASE 2 — Línea de tiempo de actividad */}
      {resumen && resumen.eventos.length > 0 && (
        <div className="mb-6">
          <h2 className="!text-xl mb-3">Historial</h2>
          <div className="relative pl-6">
            {/* Línea vertical turquesa */}
            <span className="absolute left-[7px] top-1 bottom-1 w-0.5 bg-[color:var(--accent-from)]/30" aria-hidden="true" />
            {(verTodos ? resumen.eventos : resumen.eventos.slice(0, 20)).map((e, i) => {
              const mod = MODULOS[e.modulo] || MODULOS['/'];
              return (
                <div key={i} className="relative mb-4 last:mb-0">
                  <span className="absolute -left-6 top-1 grid place-items-center w-3.5 h-3.5 rounded-full ring-2 ring-white dark:ring-neutral-950" style={{ backgroundImage: `linear-gradient(135deg, ${mod.from}, ${mod.to})` }} aria-hidden="true" />
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm">{e.descripcion}</div>
                      <div className="text-xs text-neutral-500 mt-0.5">{fechaCorta(e.fecha)}</div>
                    </div>
                    <Badge clase="bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300 shrink-0">{mod.nombre}</Badge>
                  </div>
                </div>
              );
            })}
          </div>
          {resumen.eventos.length > 20 && (
            <button className="boton-secundario !py-1.5 text-sm mt-3" onClick={() => setVerTodos((v) => !v)}>
              {verTodos ? 'Ver menos' : `Ver más (${resumen.eventos.length - 20})`}
            </button>
          )}
        </div>
      )}

      <h2 className="!text-xl mb-3">Proyectos</h2>
      {cliente.proyectos.length === 0 ? <p className="text-neutral-500 mb-6">Sin proyectos.</p> : (
        <div className="mb-6">
          <Tabla columnas={['Proyecto', 'Tipo', 'Valor', 'Facturado', 'Pendiente', 'Inicio', 'Fin', 'Estado']}>
            {cliente.proyectos.map((p) => (
              <Fila key={p.id}>
                <Celda><Link className="text-[color:var(--accent-from)] hover:underline" to={`/proyectos/${p.id}`}>{p.nombre}</Link></Celda>
                <Celda>{p.tipo === 'RECURRENTE' ? 'Recurrente' : 'Proyecto'}</Celda>
                <Celda>{dinero(p.valorTotal, p.moneda)}{p.tipo === 'RECURRENTE' ? '/mes' : ''}</Celda>
                <Celda className="text-green-600 dark:text-green-400">{dinero(facturadoProyecto(p), p.moneda)}</Celda>
                <Celda className="text-neutral-500">{dinero(pendienteProyecto(p), p.moneda)}</Celda>
                <Celda>{fechaCorta(p.fechaInicio)}</Celda>
                <Celda>{p.fechaFin ? fechaCorta(p.fechaFin) : '—'}</Celda>
                <Celda>{p.estado}</Celda>
              </Fila>
            ))}
          </Tabla>
        </div>
      )}

      <h2 className="!text-xl mb-3">Cotizaciones</h2>
      {cliente.cotizaciones.length === 0 ? <p className="text-neutral-500 mb-6">Sin cotizaciones.</p> : (
        <div className="mb-6">
          <Tabla columnas={['Número', 'Fecha', 'Monto', 'Estado']}>
            {cliente.cotizaciones.map((c) => (
              <Fila key={c.id}>
                <Celda><Link className="text-[color:var(--accent-from)] hover:underline" to={`/cotizaciones/${c.id}`}>{c.numero}</Link></Celda>
                <Celda>{fechaCorta(c.fecha)}</Celda>
                <Celda>{dinero(totalCotizacion(c), c.moneda)}</Celda>
                <Celda><Badge clase={ESTADOS_COTIZACION[c.estado].clase}>{ESTADOS_COTIZACION[c.estado].nombre}</Badge></Celda>
              </Fila>
            ))}
          </Tabla>
        </div>
      )}

      <h2 className="!text-xl mb-3">Oportunidades</h2>
      {cliente.oportunidades.length === 0 ? <p className="text-neutral-500 mb-6">Sin oportunidades.</p> : (
        <div className="mb-6">
          <Tabla columnas={['Negocio', 'Etapa', 'Valor estimado', 'Creada']}>
            {cliente.oportunidades.map((o) => (
              <Fila key={o.id}>
                <Celda>{o.nombre}</Celda>
                <Celda><Badge clase="bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">{etapaNombre(o.etapa)}</Badge></Celda>
                <Celda>{Number(o.valorEstimado) ? dinero(o.valorEstimado, o.moneda) : '—'}</Celda>
                <Celda>{fechaCorta(o.fechaCreacion)}</Celda>
              </Fila>
            ))}
          </Tabla>
        </div>
      )}

      <ListadoEquipo clienteId={cliente.id} contactos={cliente.contactos || []} puedeEditar={puedeEditar} />

      <div className="mt-8" />
      <ActividadReciente entidadTipo="CLIENTE" entidadId={cliente.id} />

      <h2 className="!text-xl mb-3 mt-8 flex items-center gap-2"><IconoNota className="w-5 h-5 text-[color:var(--accent-from)]" /> Notas internas</h2>
      <PanelNotas entidadTipo="CLIENTE" entidadId={cliente.id} />
    </div>
  );
}

// Listado de equipo del cliente: filas editables inline (patrón "Líneas de servicio")
function ListadoEquipo({ clienteId, contactos, puedeEditar }) {
  const qc = useQueryClient();
  const [nuevas, setNuevas] = useState([]);
  const recargar = () => qc.invalidateQueries({ queryKey: ['cliente', String(clienteId)] });

  const crear = useMutation({
    mutationFn: (c) => api.post(`/clientes/${clienteId}/contactos`, c),
    onSuccess: recargar,
  });
  const actualizar = useMutation({
    mutationFn: ({ cid, ...c }) => api.put(`/clientes/${clienteId}/contactos/${cid}`, c),
    onSuccess: recargar,
  });
  const borrar = useMutation({
    mutationFn: (cid) => api.delete(`/clientes/${clienteId}/contactos/${cid}`),
    onSuccess: recargar,
  });

  const COLS = 'grid grid-cols-[1fr_1fr_140px_140px_32px] gap-2 items-center';

  return (
    <div className="tarjeta">
      <div className="flex items-center justify-between mb-3">
        <h2 className="!text-xl">Listado de equipo</h2>
        {puedeEditar && (
          <button type="button" className="boton-secundario !py-1 text-sm" onClick={() => setNuevas([...nuevas, { nombre: '', correo: '', telefono: '', rol: '' }])}>
            + Línea
          </button>
        )}
      </div>

      {contactos.length === 0 && nuevas.length === 0 ? (
        <p className="text-neutral-500 text-sm">Sin contactos. Usa “+ Línea” para agregar miembros del equipo.</p>
      ) : (
        <>
          <div className={`hidden sm:grid ${COLS} text-xs text-neutral-500 mb-1 px-1`}>
            <span>Nombre</span><span>Correo</span><span>Teléfono</span><span>Rol</span><span />
          </div>
          {contactos.map((c) => (
            <FilaContacto key={c.id} contacto={c} cols={COLS} soloLectura={!puedeEditar}
              onGuardar={(datos) => actualizar.mutate({ cid: c.id, ...datos })}
              onEliminar={() => borrar.mutate(c.id)} />
          ))}
          {nuevas.map((c, i) => (
            <FilaContacto key={`n${i}`} contacto={c} cols={COLS} nueva
              onGuardar={(datos) => { if (datos.nombre.trim()) crear.mutate(datos); setNuevas(nuevas.filter((_, j) => j !== i)); }}
              onEliminar={() => setNuevas(nuevas.filter((_, j) => j !== i))} />
          ))}
        </>
      )}
    </div>
  );
}

function FilaContacto({ contacto, cols, onGuardar, onEliminar, nueva, soloLectura }) {
  const [f, setF] = useState({ nombre: contacto.nombre || '', correo: contacto.correo || '', telefono: contacto.telefono || '', rol: contacto.rol || '' });
  const set = (campo) => (e) => setF({ ...f, [campo]: e.target.value });
  // Filas existentes: guardan al salir del campo si hubo cambios
  const guardarSiCambio = () => {
    if (nueva || soloLectura) return;
    if (f.nombre !== (contacto.nombre || '') || f.correo !== (contacto.correo || '') || f.telefono !== (contacto.telefono || '') || f.rol !== (contacto.rol || '')) {
      onGuardar(f);
    }
  };
  return (
    <div className={`${cols} mb-2`}>
      <input className="campo !py-1.5" placeholder="Nombre" value={f.nombre} disabled={soloLectura} onChange={set('nombre')} onBlur={guardarSiCambio} />
      <input className="campo !py-1.5" placeholder="correo@ejemplo.com" value={f.correo} disabled={soloLectura} onChange={set('correo')} onBlur={guardarSiCambio} />
      <input className="campo !py-1.5" placeholder="Teléfono" value={f.telefono} disabled={soloLectura} onChange={set('telefono')} onBlur={guardarSiCambio} />
      <input className="campo !py-1.5" placeholder="Rol" value={f.rol} disabled={soloLectura} onChange={set('rol')} onBlur={guardarSiCambio} />
      {soloLectura ? <span /> : nueva ? (
        <button type="button" title="Guardar" className="text-green-600 hover:text-green-700 text-lg leading-none" onClick={() => onGuardar(f)}>✓</button>
      ) : (
        <button type="button" title="Eliminar" className="text-red-500 hover:text-red-700 text-lg leading-none" onClick={onEliminar}>×</button>
      )}
    </div>
  );
}
