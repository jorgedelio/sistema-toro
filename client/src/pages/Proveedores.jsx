// Proveedores (Colaborador tipo PROVEEDOR) con los datos del TORO Backoffice:
// NIT, tipo y retención de ISR (informativa: el gasto se paga por el total).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, BotonesFila, Confirmar, Interruptor } from '../components/ui/Basicos';

const NUEVO = { nombre: '', tipo: 'PROVEEDOR', nit: '', tipoProveedor: 'Servicio', email: '', telefono: '', retieneIsr: false };
const TIPOS_SUGERIDOS = ['Servicio', 'Suscripción en dólares'];

export default function Proveedores() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { puedeEditar, puede } = useAuth();
  const [editando, setEditando] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [error, setError] = useState(null);
  const [errorEliminar, setErrorEliminar] = useState(null);

  const { data: proveedores, isLoading } = useQuery({
    queryKey: ['colaboradores', 'PROVEEDOR'],
    queryFn: () => api.get('/colaboradores', { params: { tipo: 'PROVEEDOR' } }).then((r) => r.data),
  });

  const guardar = useMutation({
    mutationFn: (p) => (p.id ? api.put(`/colaboradores/${p.id}`, p) : api.post('/colaboradores', p)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['colaboradores'] }); setEditando(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/colaboradores/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['colaboradores'] }); setEliminando(null); setErrorEliminar(null); },
    onError: (err) => setErrorEliminar(mensajeError(err)),
  });

  if (isLoading) return <Cargando />;
  const set = (k) => (e) => setEditando({ ...editando, [k]: e.target.value });

  return (
    <div>
      <Titulo
        descripcion="Empresas y personas a las que Toro les paga. La retención de ISR es informativa."
        accion={puedeEditar && (
          <button className="boton" onClick={() => { setError(null); setEditando({ ...NUEVO }); }}><Plus aria-hidden="true" /> Nuevo proveedor</button>
        )}
      >
        Proveedores
      </Titulo>

      {proveedores.length === 0 ? <Vacio>Sin proveedores registrados.</Vacio> : (
        <Tabla columnas={['Proveedor', 'NIT', 'Tipo', 'Retiene ISR', 'Gastos', 'Estado', '']}>
          {proveedores.map((p) => (
            <Fila key={p.id} onClick={() => navigate(`/colaboradores/${p.id}`)}>
              <Celda className="font-semibold">{p.nombre}</Celda>
              <Celda>{p.nit || '—'}</Celda>
              <Celda>{p.tipoProveedor || '—'}</Celda>
              <Celda>{p.retieneIsr ? <Badge tono="info">Sí</Badge> : '—'}</Celda>
              <Celda>{p._count.costos}</Celda>
              <Celda><Badge tono={p.activo ? 'success' : undefined}>{p.activo ? 'Activo' : 'No activo'}</Badge></Celda>
              <Celda>
                {puedeEditar && <BotonesFila onEditar={() => { setError(null); setEditando(p); }} onEliminar={() => setEliminando(p)} />}
              </Celda>
            </Fila>
          ))}
        </Tabla>
      )}

      <Modal abierto={!!editando} titulo={editando?.id ? 'Editar proveedor' : 'Nuevo proveedor'} onCerrar={() => setEditando(null)}>
        {editando && (
          <form onSubmit={(e) => { e.preventDefault(); guardar.mutate({ ...editando, tipo: 'PROVEEDOR' }); }} className="space-y-3">
            <ErrorAviso error={error} />
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <Campo etiqueta="Nombre">
                  <input className="campo" value={editando.nombre} onChange={set('nombre')} required maxLength={120} />
                </Campo>
              </div>
              <Campo etiqueta="NIT">
                <input className="campo" value={editando.nit || ''} onChange={set('nit')} maxLength={20} />
              </Campo>
              <Campo etiqueta="Tipo">
                <input className="campo" list="tipos-proveedor" value={editando.tipoProveedor || ''} onChange={set('tipoProveedor')} maxLength={60} />
                <datalist id="tipos-proveedor">{TIPOS_SUGERIDOS.map((t) => <option key={t} value={t} />)}</datalist>
              </Campo>
              <Campo etiqueta="Correo">
                <input type="email" className="campo" value={editando.email || ''} onChange={set('email')} />
              </Campo>
              <Campo etiqueta="Teléfono">
                <input className="campo" value={editando.telefono || ''} onChange={set('telefono')} />
              </Campo>
            </div>
            <label className={`flex items-start gap-2 text-sm ${puede('pagar') ? '' : 'opacity-70'}`}>
              <input type="checkbox" className="mt-1" checked={!!editando.retieneIsr} disabled={!puede('pagar')}
                onChange={(e) => setEditando({ ...editando, retieneIsr: e.target.checked })} />
              <span>
                Se le retiene ISR (5 % sobre la base sin IVA)
                <span className="block text-xs text-tg-muted">
                  {puede('pagar') ? 'Solo se muestra como referencia en cuentas por pagar.' : 'Solo quien registra pagos puede cambiarlo.'}
                </span>
              </span>
            </label>
            {editando.id && (
              <Interruptor activo={editando.activo} etiquetas={['Activo', 'No activo']} onCambiar={(activo) => setEditando({ ...editando, activo })} />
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
        mensaje={eliminando ? `Se eliminará el proveedor "${eliminando.nombre}". Si tiene gastos vinculados, el sistema lo impedirá.` : ''}
        onCerrar={() => { setEliminando(null); setErrorEliminar(null); }}
        onConfirmar={() => borrar.mutate(eliminando.id)}
        pendiente={borrar.isPending}
        error={errorEliminar}
      />
    </div>
  );
}
