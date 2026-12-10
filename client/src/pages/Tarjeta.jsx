// Tarjeta empresarial (TORO Backoffice, Fase 4): estados de cuenta mensuales
// (≤ 15 MB) que se suben y se marcan revisados. Solo con capacidad `pagar`.
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload, Download, Trash2 } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { fechaDia } from '../utils/formato';
import { Titulo, Modal, Tabla, Fila, Celda, Cargando, Vacio, ErrorAviso, Aviso, Interruptor, Confirmar } from '../components/ui/Basicos';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const nombreMes = (mes) => `${MESES[Number(mes.slice(5)) - 1]} ${mes.slice(0, 4)}`;
const tamano = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const mesAnterior = () => {
  const [a, m] = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guatemala' }).split('-').map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
};
const MAX = 15 * 1024 * 1024;

function Subir({ onCerrar }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [mes, setMes] = useState(mesAnterior());
  const [nota, setNota] = useState('');
  const [archivo, setArchivo] = useState(null);
  const [error, setError] = useState(null);
  const subir = useMutation({
    mutationFn: () => {
      const datos = new FormData();
      datos.append('mes', mes);
      datos.append('nota', nota);
      datos.append('archivo', archivo);
      return api.post('/tarjeta', datos).then((r) => r.data);
    },
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['tarjeta'] }); toast(r.mensaje); onCerrar(); },
    onError: (e) => setError(mensajeError(e)),
  });
  const enviar = (e) => {
    e.preventDefault();
    setError(null);
    if (!archivo) return setError('Elige el archivo del estado de cuenta');
    if (archivo.size > MAX) return setError('El archivo pasa de 15 MB');
    subir.mutate();
  };
  return (
    <Modal abierto titulo="Subir estado de cuenta" onCerrar={onCerrar}>
      <form className="space-y-3" onSubmit={enviar}>
        <ErrorAviso error={error} />
        <div>
          <label className="etiqueta" htmlFor="tarjeta-mes">Mes del estado de cuenta</label>
          <input id="tarjeta-mes" type="month" className="campo" value={mes} onChange={(e) => setMes(e.target.value)} required />
        </div>
        <div>
          <label className="etiqueta" htmlFor="tarjeta-archivo">Archivo (PDF, CSV, Excel, PNG o JPG · máx. 15 MB)</label>
          <input id="tarjeta-archivo" type="file" className="campo" accept=".pdf,.csv,.xlsx,.xls,.png,.jpg,.jpeg" onChange={(e) => setArchivo(e.target.files?.[0] || null)} required />
        </div>
        <div>
          <label className="etiqueta" htmlFor="tarjeta-nota">Nota</label>
          <input id="tarjeta-nota" className="campo" value={nota} maxLength={300} onChange={(e) => setNota(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="boton-secundario" onClick={onCerrar}>Cancelar</button>
          <button className="boton" disabled={subir.isPending}>{subir.isPending ? 'Subiendo…' : 'Subir'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function Tarjeta() {
  const qc = useQueryClient();
  const toast = useToast();
  const [subiendo, setSubiendo] = useState(false);
  const [eliminando, setEliminando] = useState(null);
  const { data, isLoading, error } = useQuery({ queryKey: ['tarjeta'], queryFn: () => api.get('/tarjeta').then((r) => r.data) });
  const refrescar = (mensaje) => { qc.invalidateQueries({ queryKey: ['tarjeta'] }); if (mensaje) toast(mensaje); };
  const revisar = useMutation({
    mutationFn: ({ id, revisado }) => api.patch(`/tarjeta/${id}`, { revisado }).then((r) => r.data),
    onSuccess: (t) => refrescar(t.revisado ? `Tarjeta de ${nombreMes(t.mes)}: revisado` : `Tarjeta de ${nombreMes(t.mes)}: por revisar`),
    onError: (e) => toast(mensajeError(e), 'error'),
  });
  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/tarjeta/${id}`),
    onSuccess: () => { setEliminando(null); refrescar('Estado de cuenta enviado a la papelera'); },
    onError: (e) => toast(mensajeError(e), 'error'),
  });
  const descargar = async (t) => {
    try {
      const r = await api.get(`/tarjeta/${t.id}/archivo`, { responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      const a = Object.assign(document.createElement('a'), { href: url, download: t.nombre });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      toast(mensajeError(e), 'error');
    }
  };

  if (isLoading) return <Cargando />;
  if (error) return <Aviso tono="danger">{mensajeError(error)}</Aviso>;
  const porRevisar = data.filter((t) => !t.revisado).length;

  return (
    <div>
      <Titulo
        descripcion={porRevisar ? `${porRevisar} por revisar.` : 'Los estados de cuenta mensuales de la tarjeta empresarial.'}
        accion={<button className="boton" onClick={() => setSubiendo(true)}><Upload aria-hidden="true" /> Subir estado de cuenta</button>}
      >
        Tarjeta empresarial
      </Titulo>
      {data.length === 0 ? <Vacio>Aún no hay estados de cuenta.</Vacio> : (
        <Tabla columnas={['Mes', 'Archivo', 'Subido', 'Revisado', '']}>
          {data.map((t) => (
            <Fila key={t.id}>
              <Celda className="whitespace-nowrap capitalize font-semibold">{nombreMes(t.mes)}</Celda>
              <Celda className="min-w-[180px]">
                {t.nombre}<span className="block text-xs text-tg-muted">{t.tipo.toUpperCase()} · {tamano(t.tamano)}{t.nota ? ` · ${t.nota}` : ''}</span>
              </Celda>
              <Celda className="whitespace-nowrap">{fechaDia(t.creadoEn)}<span className="block text-xs text-tg-muted">{t.subidoPor}</span></Celda>
              <Celda>
                <Interruptor activo={t.revisado} nombre={`Estado de cuenta de ${nombreMes(t.mes)}`} etiquetas={['Revisado', 'Por revisar']}
                  deshabilitado={revisar.isPending} onCambiar={(v) => revisar.mutate({ id: t.id, revisado: v })} />
              </Celda>
              <Celda>
                <div className="flex gap-1.5 justify-end">
                  <button type="button" className="tg-icono-boton" aria-label={`Descargar ${t.nombre}`} title="Descargar" onClick={() => descargar(t)}>
                    <Download className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button type="button" className="tg-icono-boton" aria-label={`Eliminar ${t.nombre}`} title="Eliminar" onClick={() => setEliminando(t)}>
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </Celda>
            </Fila>
          ))}
        </Tabla>
      )}
      {subiendo && <Subir onCerrar={() => setSubiendo(false)} />}
      <Confirmar
        abierto={!!eliminando}
        mensaje={eliminando ? `El estado de cuenta de ${nombreMes(eliminando.mes)} pasa a la papelera.` : ''}
        onCerrar={() => setEliminando(null)}
        onConfirmar={() => borrar.mutate(eliminando.id)}
        pendiente={borrar.isPending}
      />
    </div>
  );
}
