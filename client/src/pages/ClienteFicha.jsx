import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { dinero, fechaCorta, ESTADOS_COTIZACION, ETAPAS_VENTA } from '../utils/formato';
import { Check, Plus, X, Image as IconoImagen } from 'lucide-react';
import { ModalImagenCobro } from '../components/cobro/ImagenCobro';
import { Titulo, Panel, Tabla, Fila, Celda, Badge, Cargando, BotonesFila, Confirmar, Volver, Datos } from '../components/ui/Basicos';
import KpiCard from '../components/ui/KpiCard';
import { MODULOS } from '../theme/modulos';
import PanelNotas, { IconoNota } from '../components/PanelNotas';
import ActividadReciente from '../components/ActividadReciente';
import NotaFijadaHeader from '../components/NotaFijadaHeader';
import MarcaCliente from '../components/clientes/MarcaCliente';
import { PREFERENCIA_FACTURA, textoCredito } from '../utils/finanzas';

// Estado del proyecto → tono del badge (TERMINADO queda neutro)
const TONO_PROYECTO = { ACTIVO: 'success', PAUSADO: 'warning' };

// Semáforo del último contacto con tokens semánticos (pasan AA sobre el vidrio)
const colorContacto = (dias) => (dias == null ? undefined
  : dias > 60 ? 'var(--tg-danger)' : dias >= 30 ? 'var(--tg-warning)' : 'var(--tg-success)');

export default function ClienteFicha() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { puedeEditar, puede } = useAuth();
  const [imagen, setImagen] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [errorEliminar, setErrorEliminar] = useState(null);
  const [verTodos, setVerTodos] = useState(false);

  const { data: cliente, isLoading } = useQuery({
    queryKey: ['cliente', id],
    queryFn: () => api.get(`/clientes/${id}`).then((r) => r.data),
  });
  const { data: finanzas } = useQuery({
    queryKey: ['config-finanzas'],
    queryFn: () => api.get('/config/finanzas').then((r) => r.data),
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

  const contacto = [cliente.email, cliente.telefono].filter(Boolean).join(' · ');

  return (
    <div>
      <Volver to="/clientes">Clientes</Volver>
      <Titulo
        descripcion={`${cliente.nit ? `NIT ${cliente.nit} · ` : ''}${cliente.activo ? 'Cliente activo' : 'Cliente inactivo'}`}
        accion={(
          <div className="flex items-center gap-2">
            {puede('cobrar') && (
              <button type="button" className="boton-secundario" onClick={() => setImagen(true)}><IconoImagen aria-hidden="true" /> Imagen de cobro</button>
            )}
            {puedeEditar && (
              <BotonesFila
                onEditar={() => navigate(`/clientes?editar=${cliente.id}`)}
                onEliminar={() => setEliminando(true)}
              />
            )}
          </div>
        )}
      >
        <span className="inline-flex items-center gap-2">{cliente.nombre}<NotaFijadaHeader entidadTipo="CLIENTE" entidadId={cliente.id} /></span>
      </Titulo>
      {imagen && <ModalImagenCobro clienteId={cliente.id} onCerrar={() => setImagen(false)} />}
      <Confirmar
        abierto={eliminando}
        mensaje={`Se eliminará el cliente "${cliente.nombre}". Si tiene proyectos o cotizaciones, el sistema lo impedirá.`}
        onCerrar={() => { setEliminando(false); setErrorEliminar(null); }}
        onConfirmar={() => borrar.mutate()}
        pendiente={borrar.isPending}
        error={errorEliminar}
      />

      <div className="grid gap-3 lg:grid-cols-3 mb-3">
        {/* Ficha: valor acumulado + datos de contacto */}
        <Panel titulo="Ficha" className="tg-entra flex flex-col" style={{ '--i': 0 }}>
          <div className="text-xs font-medium text-tg-muted">Valor acumulado (pagado)</div>
          <div className="tg-metrica-valor mt-1 mb-5">{dinero(cliente.valorAcumulado)}</div>
          <Datos items={[
            { etiqueta: 'Contacto', valor: cliente.contacto || null, sub: contacto || undefined },
            { etiqueta: 'NIT', valor: cliente.nit || null },
            { etiqueta: 'Factura', valor: PREFERENCIA_FACTURA[cliente.preferenciaFactura] || null, sub: cliente.preferenciaFactura === 'NO' ? 'Sus cuentas se emiten sin factura' : undefined },
            { etiqueta: 'Crédito', valor: textoCredito(cliente.diasCredito, finanzas?.diasCreditoDefault ?? 5) },
            ...(cliente.paquete ? [{ etiqueta: 'Paquete', valor: <span className="font-normal text-sm">{cliente.paquete}</span> }] : []),
            ...(cliente.notaPendiente ? [{ etiqueta: 'Dato por aclarar', valor: (
              <span className="font-normal text-sm">
                {cliente.notaResuelta ? <Badge tono="success">Resuelto</Badge> : <Badge tono="warning">Pendiente</Badge>} {cliente.notaPendiente}
              </span>
            ) }] : []),
            ...(cliente.notas ? [{ etiqueta: 'Notas', valor: <span className="font-normal text-sm">{cliente.notas}</span> }] : []),
          ]} />
        </Panel>

        {/* KPIs Cliente 360° */}
        <div className="lg:col-span-2 grid grid-cols-1 min-[480px]:grid-cols-2 sm:grid-cols-3 gap-3 content-start">
          {resumen && (
            <>
              <KpiCard tono={resumen.kpis.hayVencidas ? 'naranja' : undefined} titulo="Por cobrar" valor={dinero(resumen.kpis.porCobrar)}
                sub={resumen.kpis.hayVencidas ? 'Hay facturas vencidas' : 'Facturas pendientes'} className="tg-entra" style={{ '--i': 1 }} />
              <KpiCard titulo="Facturado total" valor={dinero(resumen.kpis.facturadoTotal)} sub="Histórico cobrado" className="tg-entra" style={{ '--i': 2 }} />
              <KpiCard titulo="Valor pipeline" valor={dinero(resumen.kpis.valorPipeline)} sub="Oportunidades abiertas" className="tg-entra" style={{ '--i': 3 }} />
              <KpiCard titulo="Proyectos activos" valor={resumen.kpis.proyectosActivos} sub="En curso" className="tg-entra" style={{ '--i': 4 }} />
              <KpiCard titulo="Último contacto" valor={resumen.kpis.ultimoContacto ? fechaCorta(resumen.kpis.ultimoContacto) : '—'}
                sub="Última actividad"
                color={colorContacto(resumen.kpis.diasUltimoContacto)} className="tg-entra" style={{ '--i': 5 }} />
              <KpiCard titulo="Ticket promedio" valor={dinero(resumen.kpis.ticketPromedio)} sub="Por proyecto" className="tg-entra" style={{ '--i': 6 }} />
            </>
          )}
        </div>
      </div>

      <MarcaCliente cliente={cliente} />

      <Panel titulo="Proyectos" subtitulo={cliente.proyectos.length ? `${cliente.proyectos.length} en total` : undefined} className="mb-3">
        {cliente.proyectos.length === 0 ? <p className="text-sm text-tg-muted">Sin proyectos.</p> : (
          <Tabla plana columnas={['Proyecto', 'Tipo', 'Valor', 'Facturado', 'Pendiente', 'Inicio', 'Fin', 'Estado']}>
            {cliente.proyectos.map((p) => (
              <Fila key={p.id}>
                <Celda><Link className="tg-enlace" to={`/proyectos/${p.id}`}>{p.nombre}</Link></Celda>
                <Celda>{p.tipo === 'RECURRENTE' ? 'Recurrente' : 'Proyecto'}</Celda>
                <Celda className="whitespace-nowrap">{dinero(p.valorTotal, p.moneda)}{p.tipo === 'RECURRENTE' ? '/mes' : ''}</Celda>
                <Celda className="whitespace-nowrap font-semibold text-tg-success">{dinero(facturadoProyecto(p), p.moneda)}</Celda>
                <Celda className="whitespace-nowrap text-tg-muted">{dinero(pendienteProyecto(p), p.moneda)}</Celda>
                <Celda className="whitespace-nowrap">{fechaCorta(p.fechaInicio)}</Celda>
                <Celda className="whitespace-nowrap">{p.fechaFin ? fechaCorta(p.fechaFin) : '—'}</Celda>
                <Celda><Badge tono={TONO_PROYECTO[p.estado]}>{p.estado.charAt(0) + p.estado.slice(1).toLowerCase()}</Badge></Celda>
              </Fila>
            ))}
          </Tabla>
        )}
      </Panel>

      {/* Lado a lado solo con ancho de sobra: cada tabla tiene 4 columnas */}
      <div className="grid gap-3 2xl:grid-cols-2 mb-3">
        <Panel titulo="Cotizaciones">
          {cliente.cotizaciones.length === 0 ? <p className="text-sm text-tg-muted">Sin cotizaciones.</p> : (
            <Tabla plana columnas={['Número', 'Fecha', 'Monto', 'Estado']}>
              {cliente.cotizaciones.map((c) => (
                <Fila key={c.id}>
                  <Celda><Link className="tg-enlace" to={`/cotizaciones/${c.id}`}>{c.numero}</Link></Celda>
                  <Celda className="whitespace-nowrap">{fechaCorta(c.fecha)}</Celda>
                  <Celda className="whitespace-nowrap">{dinero(totalCotizacion(c), c.moneda)}</Celda>
                  <Celda><Badge tono={ESTADOS_COTIZACION[c.estado].tono}>{ESTADOS_COTIZACION[c.estado].nombre}</Badge></Celda>
                </Fila>
              ))}
            </Tabla>
          )}
        </Panel>

        <Panel titulo="Oportunidades">
          {cliente.oportunidades.length === 0 ? <p className="text-sm text-tg-muted">Sin oportunidades.</p> : (
            <Tabla plana columnas={['Negocio', 'Etapa', 'Valor estimado', 'Creada']}>
              {cliente.oportunidades.map((o) => (
                <Fila key={o.id}>
                  <Celda className="min-w-[160px]">{o.nombre}</Celda>
                  <Celda><Badge tono="info">{etapaNombre(o.etapa)}</Badge></Celda>
                  <Celda className="whitespace-nowrap">{Number(o.valorEstimado) ? dinero(o.valorEstimado, o.moneda) : '—'}</Celda>
                  <Celda className="whitespace-nowrap">{fechaCorta(o.fechaCreacion)}</Celda>
                </Fila>
              ))}
            </Tabla>
          )}
        </Panel>
      </div>

      {/* Historial de actividad del cliente (proyectos, facturas, cotizaciones…) */}
      {resumen && resumen.eventos.length > 0 && (
        <Panel
          titulo="Historial"
          subtitulo={`${resumen.eventos.length} ${resumen.eventos.length === 1 ? 'evento' : 'eventos'}`}
          className="mb-3"
          accion={resumen.eventos.length > 20 && (
            <button className="tg-boton-texto chico" onClick={() => setVerTodos((v) => !v)} aria-expanded={verTodos}>
              {verTodos ? 'Ver menos' : `Ver todo (${resumen.eventos.length})`}
            </button>
          )}
        >
          <ol className="tg-linea">
            {(verTodos ? resumen.eventos : resumen.eventos.slice(0, 20)).map((e, i) => {
              const mod = MODULOS[e.modulo] || MODULOS['/'];
              return (
                <li key={i} className="flex items-start justify-between gap-3">
                  <span className="tg-linea-punto" aria-hidden="true"><i /></span>
                  <div className="min-w-0">
                    <div className="text-sm">{e.descripcion}</div>
                    <div className="text-xs text-tg-muted mt-0.5">{fechaCorta(e.fecha)}</div>
                  </div>
                  <Badge>{mod.nombre}</Badge>
                </li>
              );
            })}
          </ol>
        </Panel>
      )}

      <ListadoEquipo clienteId={cliente.id} contactos={cliente.contactos || []} puedeEditar={puedeEditar} />

      <ActividadReciente entidadTipo="CLIENTE" entidadId={cliente.id} />

      <section className="mt-6">
        <header className="tg-panel-cabeza">
          <h2 className="flex items-center gap-2"><IconoNota className="w-4 h-4 text-tg-accent-text" aria-hidden="true" /> Notas internas</h2>
        </header>
        <PanelNotas entidadTipo="CLIENTE" entidadId={cliente.id} />
      </section>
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

  const COLS = 'grid grid-cols-1 sm:grid-cols-[1.2fr_1.2fr_140px_1fr_40px] gap-2 items-center';

  return (
    <Panel
      titulo="Listado de equipo"
      subtitulo="Personas del lado del cliente; se guardan al salir de cada campo"
      className="mb-3"
      accion={puedeEditar && (
        <button type="button" className="boton-secundario" onClick={() => setNuevas([...nuevas, { nombre: '', correo: '', telefono: '', rol: '' }])}>
          <Plus aria-hidden="true" /> Línea
        </button>
      )}
    >
      {contactos.length === 0 && nuevas.length === 0 ? (
        <p className="text-tg-muted text-sm">Sin contactos. Usa “Línea” para agregar miembros del equipo.</p>
      ) : (
        <>
          <div className={`hidden sm:grid ${COLS} text-xs font-medium text-tg-muted mb-1 px-1`}>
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
    </Panel>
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
    <div className={`${cols} mb-2 pb-2 border-b border-tg-line last:border-0 sm:pb-0 sm:border-0`}>
      <input className="campo" aria-label="Nombre" placeholder="Nombre" value={f.nombre} disabled={soloLectura} onChange={set('nombre')} onBlur={guardarSiCambio} />
      <input className="campo" aria-label="Correo" placeholder="correo@ejemplo.com" value={f.correo} disabled={soloLectura} onChange={set('correo')} onBlur={guardarSiCambio} />
      <input className="campo" aria-label="Teléfono" placeholder="Teléfono" value={f.telefono} disabled={soloLectura} onChange={set('telefono')} onBlur={guardarSiCambio} />
      <input className="campo" aria-label="Rol" placeholder="Rol" value={f.rol} disabled={soloLectura} onChange={set('rol')} onBlur={guardarSiCambio} />
      {soloLectura ? <span /> : nueva ? (
        <button type="button" title="Guardar" aria-label="Guardar contacto" className="tg-icono-boton chico !text-tg-success" onClick={() => onGuardar(f)}><Check /></button>
      ) : (
        <button type="button" title="Eliminar" aria-label="Eliminar contacto" className="tg-icono-boton chico hover:!text-tg-danger" onClick={onEliminar}><X /></button>
      )}
    </div>
  );
}
