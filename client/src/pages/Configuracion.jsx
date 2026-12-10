import { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Check, ChevronRight, ExternalLink, ImageUp, KeyRound, Pencil, Plus, ShieldAlert, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, ErrorAviso, Aviso, Panel, Interruptor } from '../components/ui/Basicos';
import { Avatar } from '../components/layout/MenuUsuario';
import { useFotoPerfil } from '../hooks/useFotoPerfil';
import EditorFoto from '../components/ui/EditorFoto';
import LogActividad from '../components/LogActividad';
import { ROLES, nombreRol, TONO_ROL } from '../utils/finanzas';

const MAX_FOTO = 5 * 1024 * 1024;
const TIPOS_FOTO = ['image/png', 'image/jpeg'];

// Confirmación breve de guardado (texto + ícono, no solo color)
const Guardado = () => (
  <span className="inline-flex items-center gap-1 text-sm text-tg-success" role="status"><Check className="w-4 h-4" aria-hidden="true" /> Guardado</span>
);

// Mismo criterio que el server (services/usuarios.js, que es quien manda):
// recortar, obligatorio, 2–80 caracteres.
const NOMBRE_MIN = 2;
const NOMBRE_MAX = 80;
const limpiarNombre = (v) => v.trim().replace(/\s+/g, ' ');
function errorNombre(v) {
  const n = limpiarNombre(v);
  if (!n) return 'El nombre es obligatorio';
  if (n.length < NOMBRE_MIN) return `El nombre debe tener al menos ${NOMBRE_MIN} caracteres`;
  if (n.length > NOMBRE_MAX) return `El nombre no puede pasar de ${NOMBRE_MAX} caracteres`;
  return null;
}

// Nombre propio editable en línea: lápiz → campo con Guardar/Cancelar.
// Enter guarda (submit) y Escape cancela; el foco vuelve al lápiz.
function NombreEditable() {
  const qc = useQueryClient();
  const { usuario, cambiarNombre } = useAuth();
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState('');
  const [error, setError] = useState(null);
  const [guardado, setGuardado] = useState(false);
  const lapiz = useRef(null);
  const volverAlLapiz = () => requestAnimationFrame(() => lapiz.current?.focus());

  const guardar = useMutation({
    mutationFn: (nombre) => cambiarNombre(nombre),
    onSuccess: () => {
      // El nombre aparece en listas, asignaciones y comentarios: se refresca todo
      qc.invalidateQueries();
      setEditando(false); setGuardado(true); volverAlLapiz();
    },
    onError: (err) => setError(mensajeError(err)),
  });

  const abrir = () => { setValor(usuario.nombre); setError(null); setGuardado(false); setEditando(true); };
  const cancelar = () => { setEditando(false); setError(null); volverAlLapiz(); };
  const enviar = (e) => {
    e.preventDefault();
    const err = errorNombre(valor);
    if (err) return setError(err);
    if (limpiarNombre(valor) === usuario.nombre) return cancelar();
    guardar.mutate(limpiarNombre(valor));
  };

  if (!editando) {
    return (
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        <span className="font-semibold break-words min-w-0">{usuario.nombre}</span>
        <button ref={lapiz} type="button" className="tg-icono-boton chico" onClick={abrir} title="Editar mi nombre" aria-label="Editar mi nombre">
          <Pencil aria-hidden="true" />
        </button>
        {guardado && <Guardado />}
      </div>
    );
  }
  return (
    <form onSubmit={enviar} className="flex flex-wrap items-center gap-2 mb-2" noValidate>
      <label htmlFor="mi-nombre" className="sr-only">Mi nombre</label>
      <input
        id="mi-nombre"
        className="campo flex-1 min-w-[180px]"
        value={valor}
        onChange={(e) => { setValor(e.target.value); setError(null); }}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelar(); } }}
        autoFocus
        autoComplete="name"
        aria-invalid={!!error}
        aria-describedby={error ? 'mi-nombre-error' : undefined}
      />
      <button type="submit" className="boton" disabled={guardar.isPending}>{guardar.isPending ? 'Guardando…' : 'Guardar'}</button>
      <button type="button" className="boton-secundario" onClick={cancelar} disabled={guardar.isPending}>Cancelar</button>
      {error && <p id="mi-nombre-error" role="alert" className="w-full text-sm text-tg-danger">{error}</p>}
    </form>
  );
}

// Mi perfil: nombre editable y foto de perfil con recorte cuadrado (sube a R2)
function SeccionPerfil() {
  const qc = useQueryClient();
  const { usuario } = useAuth();
  const foto = useFotoPerfil(usuario.id);
  const [archivo, setArchivo] = useState(null);
  const [error, setError] = useState(null);

  const refrescar = () => qc.invalidateQueries({ queryKey: ['foto-perfil', usuario.id] });

  const subir = useMutation({
    mutationFn: (blob) => {
      const fd = new FormData();
      fd.append('foto', blob, 'perfil.jpg');
      return api.post(`/usuarios/${usuario.id}/foto`, fd);
    },
    onSuccess: () => { refrescar(); setArchivo(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const quitar = useMutation({
    mutationFn: () => api.delete(`/usuarios/${usuario.id}/foto`),
    onSuccess: refrescar,
    onError: (err) => setError(mensajeError(err)),
  });

  const elegir = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    setError(null);
    if (!f) return;
    if (!TIPOS_FOTO.includes(f.type)) return setError('La imagen debe ser PNG o JPG');
    if (f.size > MAX_FOTO) return setError('La imagen supera el límite de 5 MB');
    setArchivo(f);
  };

  return (
    <Panel titulo="Mi perfil" className="mb-3">
      <ErrorAviso error={error} />
      <div className="flex flex-wrap items-center gap-4">
        <Avatar nombre={usuario.nombre} foto={foto} size="w-20 h-20 text-2xl" />
        <div className="flex-1 min-w-[200px]">
          <NombreEditable />
          <div className="text-sm text-tg-muted mb-3 break-all">{usuario.email}</div>
          <div className="flex flex-wrap gap-2">
            <label className="boton-secundario cursor-pointer focus-within:ring-2 focus-within:ring-tg-primary">
              <ImageUp aria-hidden="true" /> Cambiar foto
              <input type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" className="sr-only" onChange={elegir} />
            </label>
            {foto && (
              <button className="tg-boton-texto" data-tono="danger" onClick={() => quitar.mutate()} disabled={quitar.isPending}>
                {quitar.isPending ? 'Quitando…' : 'Quitar foto'}
              </button>
            )}
          </div>
        </div>
      </div>
      <EditorFoto
        archivo={archivo}
        onCancelar={() => setArchivo(null)}
        onConfirmar={(blob) => subir.mutate(blob)}
        subiendo={subir.isPending}
      />
    </Panel>
  );
}

// Datos fiscales de Toro (la única empresa del sistema). Se guardan en su fila de
// Empresa y los leen los PDF de cotización (pie con nombre, NIT y dirección).
function SeccionDatosToro() {
  const qc = useQueryClient();
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [guardado, setGuardado] = useState(false);
  const { data: toro } = useQuery({
    queryKey: ['config-toro'],
    queryFn: () => api.get('/config/toro').then((r) => r.data),
  });
  const guardar = useMutation({
    mutationFn: (d) => api.put('/config/toro', d).then((r) => r.data),
    onSuccess: (d) => {
      qc.setQueryData(['config-toro'], d);
      setForm(null); setError(null);
      setGuardado(true); setTimeout(() => setGuardado(false), 2500);
    },
    onError: (err) => setError(mensajeError(err)),
  });
  if (!toro) return null;
  const f = form || toro;
  const set = (k) => (e) => setForm({ ...f, [k]: e.target.value });

  return (
    <Panel titulo="Datos de Toro" subtitulo="Datos fiscales del emisor. Se imprimen en el pie de las cotizaciones en PDF." className="mb-3">
      <ErrorAviso error={error} />
      <form onSubmit={(e) => { e.preventDefault(); guardar.mutate(f); }} className="grid sm:grid-cols-2 gap-4">
        <Campo etiqueta="Nombre o razón social">
          <input className="campo" value={f.nombre} onChange={set('nombre')} required />
        </Campo>
        <Campo etiqueta="NIT">
          <input className="campo" value={f.nit} onChange={set('nit')} />
        </Campo>
        <Campo etiqueta="Régimen fiscal">
          <input className="campo" value={f.regimenFiscal} onChange={set('regimenFiscal')} placeholder="Ej. Opcional simplificado sobre ingresos" />
        </Campo>
        {/* Texto, no input: la moneda base es fija y no debe parecer editable */}
        <Campo etiqueta="Moneda base">
          <p className="min-h-[44px] flex items-center text-sm">GTQ (quetzales) <span className="text-tg-muted ml-1.5">· fija</span></p>
        </Campo>
        <div className="sm:col-span-2">
          <Campo etiqueta="Dirección fiscal">
            <input className="campo" value={f.direccion} onChange={set('direccion')} />
          </Campo>
        </div>
        <div className="sm:col-span-2 flex items-center gap-3">
          <button className="boton" disabled={guardar.isPending || !form}>Guardar datos</button>
          {guardado && <Guardado />}
        </div>
      </form>
    </Panel>
  );
}

// Finanzas (TORO Backoffice): parámetros de aprobación, caja y crédito, y los
// datos que lleva la imagen de cobro. El número de cuenta solo lo devuelve el
// server a quien puede cobrar o configurar.
function SeccionFinanzas() {
  const qc = useQueryClient();
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [guardado, setGuardado] = useState(false);
  const { data: fin } = useQuery({
    queryKey: ['config-finanzas'],
    queryFn: () => api.get('/config/finanzas').then((r) => r.data),
  });
  const guardar = useMutation({
    mutationFn: (d) => api.put('/config/finanzas', d).then((r) => r.data),
    onSuccess: (d) => {
      qc.setQueryData(['config-finanzas'], d);
      qc.invalidateQueries({ queryKey: ['config'] });
      setForm(null); setError(null);
      setGuardado(true); setTimeout(() => setGuardado(false), 2500);
    },
    onError: (err) => setError(mensajeError(err)),
  });
  if (!fin) return null;
  const f = form || { ...fin, deposito: fin.deposito || { banco: '', tipoCuenta: '', numeroCuenta: '', aNombreDe: '' } };
  const set = (k) => (e) => setForm({ ...f, [k]: e.target.value });
  const setDep = (k) => (e) => setForm({ ...f, deposito: { ...f.deposito, [k]: e.target.value } });

  return (
    <Panel titulo="Finanzas" subtitulo="Aprobación de gastos, caja mínima, crédito por defecto y datos de la imagen de cobro." className="mb-3">
      <ErrorAviso error={error} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          guardar.mutate({
            umbralAprobacion: f.umbralAprobacion, minimoCaja: f.minimoCaja, diasCreditoDefault: f.diasCreditoDefault,
            cobroWhatsapp: f.cobroWhatsapp, mensajeEquipo: f.mensajeEquipo, deposito: f.deposito,
          });
        }}
        className="space-y-4"
      >
        <div className="grid sm:grid-cols-3 gap-4">
          <Campo etiqueta="Aprobación automática hasta (GTQ)">
            <input type="number" min="0" step="0.01" className="campo" value={f.umbralAprobacion} onChange={set('umbralAprobacion')} required />
          </Campo>
          <Campo etiqueta="Mínimo de caja (GTQ)">
            <input type="number" min="0" step="100" className="campo" value={f.minimoCaja} onChange={set('minimoCaja')} required />
          </Campo>
          <Campo etiqueta="Días de crédito por defecto">
            <input type="number" min="0" max="120" step="1" className="campo" value={f.diasCreditoDefault} onChange={set('diasCreditoDefault')} required />
          </Campo>
        </div>
        <p className="text-xs text-tg-muted">
          Un gasto con factura hasta ese monto se aprueba solo. Bajo el mínimo de caja se envía una alerta. El crédito por defecto aplica a clientes sin días propios.
        </p>

        <fieldset className="tg-hundida p-3 space-y-3">
          <legend className="sr-only">Imagen de cobro</legend>
          <div className="text-sm font-semibold" aria-hidden="true">Imagen de cobro</div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Campo etiqueta="Banco">
              <input className="campo" maxLength={80} value={f.deposito.banco} onChange={setDep('banco')} />
            </Campo>
            <Campo etiqueta="Tipo de cuenta">
              <input className="campo" maxLength={40} placeholder="Monetaria" value={f.deposito.tipoCuenta} onChange={setDep('tipoCuenta')} />
            </Campo>
            <Campo etiqueta="Número de cuenta">
              <input className="campo" maxLength={40} autoComplete="off" value={f.deposito.numeroCuenta} onChange={setDep('numeroCuenta')} />
            </Campo>
            <Campo etiqueta="A nombre de">
              <input className="campo" maxLength={120} value={f.deposito.aNombreDe} onChange={setDep('aNombreDe')} />
            </Campo>
            <Campo etiqueta="WhatsApp para enviar la boleta">
              <input className="campo" maxLength={30} inputMode="tel" value={f.cobroWhatsapp} onChange={set('cobroWhatsapp')} />
            </Campo>
          </div>
          <Campo etiqueta="Mensaje del equipo">
            <textarea className="campo" rows={3} maxLength={500} placeholder={fin.mensajeEquipoDefault} value={f.mensajeEquipo} onChange={set('mensajeEquipo')} />
          </Campo>
          {!fin.depositoCompleto && (
            <Aviso tono="warning">Faltan datos de depósito: la imagen de cobro los mostrará como «(completar)».</Aviso>
          )}
        </fieldset>

        <div className="flex items-center gap-3">
          <button className="boton" disabled={guardar.isPending || !form}>Guardar finanzas</button>
          {guardado && <Guardado />}
        </div>
      </form>
    </Panel>
  );
}

// Logos de Toro: versión para modo oscuro y para modo claro (PNG o SVG)
function SeccionLogos({ config }) {
  const qc = useQueryClient();
  const [error, setError] = useState(null);
  const [guardadoLogo, setGuardadoLogo] = useState(false);

  const guardar = useMutation({
    mutationFn: (datos) => api.put('/config', datos),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['config'] });
      qc.invalidateQueries({ queryKey: ['logos'] });
      setError(null);
      setGuardadoLogo(true);
      setTimeout(() => setGuardadoLogo(false), 2500);
    },
    onError: (err) => setError(mensajeError(err)),
  });

  const subir = (clave) => (e) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    if (!['image/png', 'image/svg+xml'].includes(archivo.type)) {
      setError('El logo debe ser un archivo PNG o SVG');
      return;
    }
    if (archivo.size > 500 * 1024) {
      setError('El logo no debe superar 500 KB');
      return;
    }
    const lector = new FileReader();
    lector.onload = () => guardar.mutate({ [clave]: lector.result });
    lector.readAsDataURL(archivo);
  };

  // Vistas previas con fondo FIJO (hex): muestran el logo como se verá en cada tema,
  // sin depender del tema actual (neutral-* ahora es un alias por tema).
  const Uploader = ({ clave, titulo, oscuro }) => (
    <div>
      <div className="etiqueta">{titulo}</div>
      <div className={`rounded-2xl border border-tg-rim p-4 flex items-center justify-center min-h-24 ${oscuro ? 'bg-[#2A0A10]' : 'bg-white'}`}>
        {config[clave]
          ? <img src={config[clave]} alt={titulo} className="max-h-16 max-w-full object-contain" />
          : <span className={`text-sm ${oscuro ? 'text-[#DCC6A2]' : 'text-[#5E3B33]'}`}>Sin logo: se muestra el texto "Sistema Toro"</span>}
      </div>
      <div className="flex flex-wrap gap-1 mt-2">
        <label className="boton-secundario cursor-pointer focus-within:ring-2 focus-within:ring-tg-primary">
          <Upload aria-hidden="true" /> {config[clave] ? 'Reemplazar' : 'Subir PNG o SVG'}
          <input type="file" accept="image/png,image/svg+xml,.svg,.png" className="sr-only" onChange={subir(clave)} />
        </label>
        {config[clave] && (
          <button type="button" className="tg-boton-texto" data-tono="danger" onClick={() => guardar.mutate({ [clave]: '' })}>
            Quitar
          </button>
        )}
      </div>
    </div>
  );

  return (
    <Panel
      titulo="Logo de Toro"
      subtitulo="Se muestra en la barra lateral y en la pantalla de inicio de sesión. Sin logo, se usa el texto como respaldo."
      accion={guardadoLogo && <Guardado />}
      className="mb-3"
    >
      <ErrorAviso error={error} />
      <div className="grid sm:grid-cols-2 gap-4">
        <Uploader clave="logoOscuro" titulo="Para modo oscuro (fondo oscuro)" oscuro />
        <Uploader clave="logoClaro" titulo="Para modo claro (fondo claro)" />
      </div>
    </Panel>
  );
}

// Estado del almacenamiento de archivos (Cloudflare R2) — degradación elegante
function SeccionAlmacenamiento() {
  const { data } = useQuery({
    queryKey: ['almacenamiento'],
    queryFn: () => api.get('/facturas/estado').then((r) => r.data),
  });
  const activo = data?.disponible;
  return (
    <Panel titulo="Almacenamiento de archivos" className="mb-3">
      {data === undefined ? (
        <p className="text-sm text-tg-muted" role="status">Comprobando…</p>
      ) : activo ? (
        <Aviso tono="success">Cloudflare R2 activo. Las facturas y comprobantes se guardan en el bucket configurado.</Aviso>
      ) : (
        <Aviso tono="warning">
          El almacenamiento de archivos (Cloudflare R2) no está activo. Define las variables
          <code className="font-mono"> R2_ACCOUNT_ID</code>, <code className="font-mono">R2_ACCESS_KEY_ID</code>,
          <code className="font-mono"> R2_SECRET_ACCESS_KEY</code> y <code className="font-mono">R2_BUCKET_NAME</code>
          {' '}en el servidor para poder subir y descargar facturas y comprobantes.
        </Aviso>
      )}
    </Panel>
  );
}

const EVENTOS_NOTIF = [
  ['proyectoPorTerminar', 'Proyecto por terminar', 'Avisos a 30 y 7 días del cierre'],
  ['facturaVencida', 'Factura vencida'],
  ['cotizacionSinRespuesta', 'Cotización sin respuesta', 'Recordatorios a los 5 y 10 días'],
  ['resumenSemanal', 'Resumen semanal', 'Cada lunes'],
  ['facturaPagada', 'Factura pagada'],
  ['proyectoCreado', 'Proyecto creado'],
];

function SeccionNotificaciones() {
  const qc = useQueryClient();
  const [borrador, setBorrador] = useState(null);
  const [pruebaMsg, setPruebaMsg] = useState(null);

  const { data } = useQuery({ queryKey: ['config-notificaciones'], queryFn: () => api.get('/config/notificaciones').then((r) => r.data) });
  const guardar = useMutation({
    mutationFn: (prefs) => api.put('/config/notificaciones', prefs).then((r) => r.data),
    onSuccess: (d) => { qc.setQueryData(['config-notificaciones'], d); setBorrador(null); },
  });
  const probar = useMutation({
    mutationFn: (correo) => api.post('/config/notificaciones/prueba', { correo }).then((r) => r.data),
    onSuccess: (res) => setPruebaMsg(res.enviado ? { ok: true, t: 'Correo de prueba enviado' } : { ok: false, t: res.motivo || 'No se pudo enviar' }),
    onError: () => setPruebaMsg({ ok: false, t: 'No se pudo enviar' }),
  });

  if (!data) return null;
  const p = borrador || data.prefs;
  const set = (patch) => setBorrador({ ...p, ...patch });
  const setEvento = (k, val) => setBorrador({ ...p, eventos: { ...p.eventos, [k]: val } });
  const hayCambios = borrador !== null;

  return (
    <Panel
      titulo="Notificaciones por correo"
      className="mb-3"
      accion={<Badge tono={data.smtpConfigurado ? 'success' : 'danger'}>{data.smtpConfigurado ? 'SMTP conectado' : 'SMTP no configurado'}</Badge>}
    >
      <div className="tg-ajuste">
        <span className="font-medium">Activar notificaciones por correo</span>
        <Interruptor activo={p.activo} onCambiar={() => set({ activo: !p.activo })} etiquetas={['Activadas', 'Desactivadas']} nombre="Activar notificaciones por correo" />
      </div>

      <div className="py-3">
        <Campo etiqueta="Correo de notificaciones">
          <input className="campo max-w-md" type="email" value={p.correo} onChange={(e) => set({ correo: e.target.value })} />
        </Campo>
      </div>

      <div className={`tg-hundida px-4 ${p.activo ? '' : 'opacity-50'}`} aria-disabled={!p.activo || undefined}>
        {EVENTOS_NOTIF.map(([k, label, ayuda]) => (
          <div key={k} className="tg-ajuste">
            <span className="text-sm">{label}{ayuda && <small>{ayuda}</small>}</span>
            <Interruptor activo={!!p.eventos[k]} onCambiar={() => setEvento(k, !p.eventos[k])} etiquetas={['Sí', 'No']} nombre={label} deshabilitado={!p.activo} />
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 mt-4">
        <button className="boton" disabled={!hayCambios || guardar.isPending} onClick={() => guardar.mutate(p)}>Guardar preferencias</button>
        <button className="boton-secundario" disabled={probar.isPending} onClick={() => { setPruebaMsg(null); probar.mutate(p.correo); }}>
          {probar.isPending ? 'Enviando…' : 'Enviar correo de prueba'}
        </button>
        {pruebaMsg && (
          <span className={`inline-flex items-center gap-1 text-sm ${pruebaMsg.ok ? 'text-tg-success' : 'text-tg-danger'}`} role="status">
            {pruebaMsg.ok && <Check className="w-4 h-4" aria-hidden="true" />}{pruebaMsg.t}
          </span>
        )}
      </div>
    </Panel>
  );
}

// Respaldos y salud del sistema: estado de backup, historial y verificación manual.
function SeccionBackups() {
  const qc = useQueryClient();
  const [verTodos, setVerTodos] = useState(false);
  const { data, isFetching } = useQuery({ queryKey: ['sistema-backups'], queryFn: () => api.get('/sistema/backups').then((r) => r.data) });
  const { data: notif } = useQuery({ queryKey: ['config-notificaciones'], queryFn: () => api.get('/config/notificaciones').then((r) => r.data) });

  const verificar = useMutation({
    mutationFn: () => api.get('/sistema/backups/verificar').then((r) => r.data),
    onSuccess: (d) => qc.setQueryData(['sistema-backups'], { registros: d.registros, railwayConfigurado: d.railwayConfigurado }),
  });
  const guardarPref = useMutation({
    mutationFn: (prefs) => api.put('/config/notificaciones', prefs).then((r) => r.data),
    onSuccess: (d) => qc.setQueryData(['config-notificaciones'], d),
  });

  if (!data) return null;
  const registros = data.registros || [];
  const ultimo = registros[0];
  const horas = ultimo?.horasDesdeUltimoBackup;
  const alDia = ultimo && horas != null && horas < 25;
  const alertaOn = notif?.prefs?.eventos?.alertaBackup ?? true;

  const rel = (f) => {
    if (!f) return 'desconocido';
    const h = Math.floor((Date.now() - new Date(f)) / 3600000);
    if (h < 1) return 'hace menos de 1 hora';
    if (h < 24) return `hace ${h} h`;
    const d = Math.floor(h / 24);
    return `hace ${d} día${d > 1 ? 's' : ''}`;
  };
  const fechaHora = (f) => new Date(f).toLocaleString('es-GT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const toggleAlerta = () => notif && guardarPref.mutate({ ...notif.prefs, eventos: { ...notif.prefs.eventos, alertaBackup: !alertaOn } });

  return (
    <Panel titulo="Respaldos y salud del sistema" className="mb-3">
      {/* Estado actual: ícono + texto (el color no es la única señal) */}
      <div className="tg-hundida flex flex-wrap items-center gap-4 p-4">
        <span className={`grid place-items-center w-11 h-11 rounded-2xl border border-tg-rim bg-tg-raised ${alDia ? 'text-tg-success' : 'text-tg-danger'}`} aria-hidden="true">
          {alDia ? <ShieldCheck className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
        </span>
        <div className="flex-1 min-w-[200px]">
          <div className="font-semibold">{alDia ? 'Backup al día' : 'Sin backup reciente'}</div>
          <div className="text-sm text-tg-muted">
            Último backup verificado: {ultimo ? rel(ultimo.ultimoBackup) : 'aún sin verificar'}
            {horas != null && <span> · {horas} h</span>}
          </div>
          <div className="text-xs text-tg-muted mt-0.5">Próxima verificación: mañana a las 7:00 a. m.</div>
        </div>
      </div>

      {!data.railwayConfigurado && (
        <Aviso tono="warning" className="mt-3">
          Para activar la verificación automática, agrega <code className="font-mono">RAILWAY_TOKEN</code> en las variables de Railway.
        </Aviso>
      )}

      {/* Acciones */}
      <div className="flex flex-wrap items-center gap-2 mt-4">
        <button className="boton" disabled={verificar.isPending} onClick={() => verificar.mutate()}>
          {verificar.isPending ? 'Verificando…' : 'Verificar ahora'}
        </button>
        <a className="boton-secundario" href="https://railway.app" target="_blank" rel="noopener noreferrer">
          Ir a Railway Backups <ExternalLink aria-hidden="true" /><span className="sr-only"> (abre en otra pestaña)</span>
        </a>
      </div>

      {/* Toggle de alerta */}
      <div className="tg-ajuste mt-3 border-t border-tg-line">
        <span className="text-sm">Recibir alerta por correo si no hay backup en 24 h</span>
        <Interruptor activo={alertaOn} onCambiar={toggleAlerta} deshabilitado={!notif} etiquetas={['Sí', 'No']} nombre="Alerta por correo si no hay backup en 24 horas" />
      </div>

      {/* Historial */}
      <h3 className="tg-rotulo mt-4 mb-2">Historial de verificaciones {isFetching && <span className="font-normal">(actualizando…)</span>}</h3>
      {!registros.length ? (
        <p className="text-sm text-tg-muted">Aún no hay verificaciones registradas. Pulsa "Verificar ahora".</p>
      ) : (
        <>
          <Tabla plana columnas={['Fecha', 'Estado', 'Horas desde backup', 'Mensaje']}>
            {(verTodos ? registros : registros.slice(0, 1)).map((reg) => (
              <Fila key={reg.id}>
                <Celda className="whitespace-nowrap">{fechaHora(reg.fecha)}</Celda>
                <Celda><Badge tono={reg.ok ? 'success' : 'danger'}>{reg.ok ? 'OK' : 'Falla'}</Badge></Celda>
                <Celda className="tabular-nums">{reg.horasDesdeUltimoBackup != null ? `${reg.horasDesdeUltimoBackup} h` : '—'}</Celda>
                <Celda className="text-sm text-tg-muted min-w-[200px]">{reg.mensaje}</Celda>
              </Fila>
            ))}
          </Tabla>
          {registros.length > 1 && (
            <button type="button" onClick={() => setVerTodos((v) => !v)} className="tg-boton-texto chico mt-2" aria-expanded={verTodos}>
              {verTodos ? 'Ver menos' : 'Ver todos los registros'}
            </button>
          )}
        </>
      )}
    </Panel>
  );
}

export default function Configuracion() {
  const qc = useQueryClient();
  const { esAdmin, usuario: usuarioActual, cambiarNombre } = useAuth();
  const [valores, setValores] = useState(null);
  const [editandoUsuario, setEditandoUsuario] = useState(null);
  const [eliminandoUsuario, setEliminandoUsuario] = useState(null);
  const [msgUsuarios, setMsgUsuarios] = useState(null);
  const [error, setError] = useState(null);
  const [guardado, setGuardado] = useState(false);

  const { data: config, isLoading } = useQuery({
    queryKey: ['config'],
    queryFn: () => api.get('/config').then((r) => r.data),
  });
  const { data: usuarios = [] } = useQuery({
    queryKey: ['usuarios'],
    queryFn: () => api.get('/config/usuarios').then((r) => r.data),
    enabled: esAdmin,
  });

  const guardarConfig = useMutation({
    mutationFn: (v) => api.put('/config', v),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['config'] }); setGuardado(true); setTimeout(() => setGuardado(false), 2500); },
    onError: (err) => setError(mensajeError(err)),
  });
  // Abrir edición: carga la restricción financiera actual del usuario.
  const abrirEdicion = async (u) => {
    setError(null);
    try {
      const { data: p } = await api.get(`/config/usuarios/${u.id}/permisos`);
      setEditandoUsuario({ ...u, restriccionFinanciera: p.restriccionFinanciera });
    } catch {
      setEditandoUsuario({ ...u, restriccionFinanciera: !!u.restriccionFinanciera });
    }
  };

  const guardarUsuario = useMutation({
    // Existente: PUT de datos/rol (con anti-lockout en backend) + PUT de permisos
    // (restricción financiera). Nuevo: un solo POST con todo.
    mutationFn: async (u) => {
      if (!u.id) return (await api.post('/config/usuarios', u)).data;
      // Su propio nombre, por /auth/nombre: actualiza la sesión y el token al instante
      if (u.id === usuarioActual.id && limpiarNombre(u.nombre || '') !== usuarioActual.nombre) {
        await cambiarNombre(u.nombre);
      }
      await api.put(`/config/usuarios/${u.id}`, u);
      const { data: resumen } = await api.put(`/config/usuarios/${u.id}/permisos`, {
        restriccionFinanciera: u.restriccionFinanciera,
      });
      return resumen;
    },
    onSuccess: (resumen, u) => {
      // Un nombre editado aparece en listas, asignaciones y comentarios: refrescar todo
      if (u.id) qc.invalidateQueries();
      else qc.invalidateQueries({ queryKey: ['usuarios'] });
      if (!u.id) {
        setMsgUsuarios({ ok: true, t: `Invitación enviada a ${u.email}.` });
      } else {
        // Feedback claro: qué acceso le quedó al colaborador
        const acceso = resumen.rol === 'ADMIN'
          ? 'Administrador · acceso total'
          : `${nombreRol(resumen.rol)} · ${resumen.restriccionFinanciera ? 'sin visibilidad financiera' : 'con datos financieros'}`;
        setMsgUsuarios({ ok: true, t: `${u.nombre}: ${acceso}` });
      }
      setEditandoUsuario(null); setError(null);
    },
    onError: (err) => setError(mensajeError(err)),
  });
  const eliminarUsuario = useMutation({
    mutationFn: (id) => api.delete(`/config/usuarios/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['usuarios'] }); setEliminandoUsuario(null); setMsgUsuarios({ ok: true, t: 'Usuario eliminado. Su acceso fue revocado.' }); },
    onError: (err) => { setEliminandoUsuario(null); setMsgUsuarios({ ok: false, t: mensajeError(err) }); },
  });
  const reiniciarUsuario = useMutation({
    mutationFn: (id) => api.post(`/config/usuarios/${id}/reiniciar`).then((r) => r.data),
    onSuccess: (d) => setMsgUsuarios({ ok: true, t: `Se envió un correo a ${d.email} para reiniciar su contraseña.` }),
    onError: (err) => setMsgUsuarios({ ok: false, t: mensajeError(err) }),
  });

  if (isLoading || !config) return <Cargando />;
  // Editor y Lector ven solo Mi perfil, Papelera y Log de actividad; el resto es solo de Admin.

  const v = valores || { tipoCambio: config.tipoCambio };

  return (
    <>
    <div>
      <Titulo descripcion={esAdmin ? 'Tu perfil, parámetros del sistema, integraciones, respaldos y usuarios.' : 'Tu perfil, la papelera y el registro de actividad.'}>Configuración</Titulo>
      <ErrorAviso error={error} />

      <SeccionPerfil />

      {esAdmin && (<>
      <Panel titulo="Parámetros globales" className="mb-3">
        <form
          onSubmit={(e) => { e.preventDefault(); guardarConfig.mutate(v); }}
          className="grid sm:grid-cols-2 gap-4 items-end"
        >
          <Campo etiqueta="Tipo de cambio (Q por US$1)">
            <input type="number" step="0.01" min="0" className="campo" value={v.tipoCambio}
              onChange={(e) => setValores({ ...v, tipoCambio: e.target.value })} />
          </Campo>
          <p className="text-xs text-tg-muted sm:pb-3">El mínimo de caja que dispara la alerta está en Finanzas.</p>
          <div className="sm:col-span-2 flex items-center gap-3">
            <button className="boton" disabled={guardarConfig.isPending}>Guardar parámetros</button>
            {guardado && <Guardado />}
          </div>
        </form>
      </Panel>

      <SeccionFinanzas />

      <SeccionDatosToro />

      <SeccionLogos config={config} />

      <SeccionAlmacenamiento />

      <SeccionNotificaciones />

      <SeccionBackups />
      </>)}

      <Link to="/papelera" className="tarjeta mb-3 flex items-center gap-3 hover:border-tg-line group">
        <span className="tg-vista-icono text-tg-muted" aria-hidden="true"><Trash2 className="w-5 h-5" /></span>
        <div className="flex-1 min-w-0">
          <div className="font-semibold">Papelera</div>
          <div className="text-sm text-tg-muted">Elementos eliminados: restaurar o borrar definitivamente</div>
        </div>
        <ChevronRight className="w-5 h-5 text-tg-muted transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>

      {esAdmin && (<>
      <Panel
        titulo="Usuarios y permisos"
        subtitulo="Administrador: todo. Contabilidad: cobra y paga, no aprueba. Ejecutivo de cuentas: clientes, cuentas y gastos, sin dinero. Editor: opera y cobra. Lector: solo consulta."
        className="mb-3"
        accion={<button className="boton" onClick={() => setEditandoUsuario({ nombre: '', email: '', rol: 'EDITOR', restriccionFinanciera: false })}><Plus aria-hidden="true" /> Nuevo usuario</button>}
      >
      {msgUsuarios && <Aviso tono={msgUsuarios.ok ? 'success' : 'danger'} className="mb-3">{msgUsuarios.t}</Aviso>}
      <Tabla plana columnas={['Usuario', 'Rol', 'Estado', '']}>
        {usuarios.map((u) => (
          <Fila key={u.id} onClick={() => abrirEdicion(u)}>
            <Celda className="min-w-[200px]">
              <span className="font-semibold">{u.nombre}</span>
              <div className="text-xs text-tg-muted mt-0.5 break-all">{u.email}</div>
            </Celda>
            <Celda>
              <Badge tono={TONO_ROL[u.rol]}>{nombreRol(u.rol)}</Badge>
            </Celda>
            <Celda>
              <Badge tono={u.estado === 'pendiente' ? 'warning' : 'success'}>
                {u.estado === 'pendiente' ? 'Pendiente' : 'Activo'}
              </Badge>
            </Celda>
            <Celda>
              <div className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
                <button
                  className="tg-icono-boton chico disabled:opacity-40"
                  title="Reiniciar contraseña" aria-label={`Reiniciar contraseña de ${u.nombre}`}
                  disabled={reiniciarUsuario.isPending}
                  onClick={() => reiniciarUsuario.mutate(u.id)}
                >
                  <KeyRound />
                </button>
                {u.id !== usuarioActual?.id && (
                  <button
                    className="tg-icono-boton chico hover:!text-tg-danger"
                    title="Eliminar usuario" aria-label={`Eliminar a ${u.nombre}`}
                    onClick={() => setEliminandoUsuario(u)}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            </Celda>
          </Fila>
        ))}
      </Tabla>
      </Panel>

      <Modal abierto={!!editandoUsuario} titulo={editandoUsuario?.id ? 'Editar usuario' : 'Nuevo usuario'} onCerrar={() => setEditandoUsuario(null)}>
        {editandoUsuario && (() => {
          const u = editandoUsuario;
          const esRolAdmin = u.rol === 'ADMIN';
          const rolOriginal = usuarios.find((x) => x.id === u.id)?.rol;
          const promocionAAdmin = esRolAdmin && (u.id ? rolOriginal !== 'ADMIN' : true);
          // Anti-lockout (espejo del backend): ¿este usuario es el único Admin activo?
          const esUltimoAdmin = rolOriginal === 'ADMIN' && !usuarios.some((x) => x.rol === 'ADMIN' && x.activo && x.id !== u.id);
          const degradaUltimoAdmin = esUltimoAdmin && !esRolAdmin;
          const bloqueado = degradaUltimoAdmin;
          return (
          <form onSubmit={(e) => { e.preventDefault(); if (!bloqueado) guardarUsuario.mutate(u); }} className="space-y-3">
            <ErrorAviso error={error} />
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-3">
              <Campo etiqueta="Nombre">
                <input className="campo" value={u.nombre} onChange={(e) => setEditandoUsuario({ ...u, nombre: e.target.value })} required minLength={NOMBRE_MIN} maxLength={NOMBRE_MAX} />
              </Campo>
              <Campo etiqueta="Correo">
                <input type="email" className="campo" value={u.email} onChange={(e) => setEditandoUsuario({ ...u, email: e.target.value })} required />
              </Campo>
              <Campo etiqueta="Rol">
                <select className="campo" value={u.rol} onChange={(e) => setEditandoUsuario({ ...u, rol: e.target.value })}>
                  {Object.entries(ROLES).map(([v, r]) => <option key={v} value={v}>{r.nombre}</option>)}
                </select>
              </Campo>
            </div>
            <p className="text-xs text-tg-muted">{ROLES[u.rol]?.descripcion}</p>
            {promocionAAdmin && (
              <Aviso tono="warning">Administrador tiene acceso total al sistema: datos financieros, configuración y usuarios.</Aviso>
            )}
            {degradaUltimoAdmin && (
              <Aviso tono="danger">Es el único administrador activo del sistema: no puede perder el rol Admin.</Aviso>
            )}

            {/* ── Permisos y acceso ── */}
            <fieldset className="tg-hundida p-3 space-y-3">
              <legend className="sr-only">Permisos y acceso</legend>
              <div className="text-sm font-semibold" aria-hidden="true">Permisos y acceso</div>
              {config.permisosGranulares === false && (
                <Aviso tono="info">Los permisos granulares están desactivados actualmente; esta restricción queda guardada para cuando se activen.</Aviso>
              )}
              {esRolAdmin ? (
                <p className="text-xs text-tg-muted">
                  Admin tiene acceso total, incluidos los datos financieros. No es restringible por diseño.
                </p>
              ) : (
                <div className="tg-ajuste !min-h-0 !py-1">
                  <span className="text-sm">Ocultar montos y datos financieros</span>
                  <Interruptor activo={!!u.restriccionFinanciera} onCambiar={(val) => setEditandoUsuario({ ...u, restriccionFinanciera: val })} etiquetas={['Sí', 'No']} nombre="Ocultar montos y datos financieros" />
                </div>
              )}
            </fieldset>

            {u.id ? (
              <div className="tg-ajuste !min-h-0 !py-1 !border-0">
                <span className="text-sm">Usuario activo</span>
                <Interruptor activo={!!u.activo} onCambiar={(val) => setEditandoUsuario({ ...u, activo: val })} etiquetas={['Sí', 'No']} nombre="Usuario activo" />
              </div>
            ) : (
              <p className="text-xs text-tg-muted">
                Se enviará una invitación por correo para que el usuario cree su propia contraseña y active su cuenta.
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="boton-secundario" onClick={() => setEditandoUsuario(null)}>Cancelar</button>
              <button className="boton" disabled={guardarUsuario.isPending || bloqueado}>{u.id ? 'Guardar' : 'Enviar invitación'}</button>
            </div>
          </form>
          );
        })()}
      </Modal>

      {/* Confirmación de eliminación */}
      <Modal abierto={!!eliminandoUsuario} titulo="Eliminar usuario" onCerrar={() => setEliminandoUsuario(null)}>
        {eliminandoUsuario && (
          <div className="space-y-4">
            <p className="text-sm">
              ¿Eliminar a <span className="font-semibold">{eliminandoUsuario.nombre}</span>? Esta acción revocará su acceso al sistema.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" className="boton-secundario" onClick={() => setEliminandoUsuario(null)}>Cancelar</button>
              <button
                type="button"
                className="boton-peligro"
                disabled={eliminarUsuario.isPending}
                onClick={() => eliminarUsuario.mutate(eliminandoUsuario.id)}
              >
                {eliminarUsuario.isPending ? 'Eliminando…' : 'Eliminar'}
              </button>
            </div>
          </div>
        )}
      </Modal>
      </>)}
    </div>

    <div className="mt-2">
      <LogActividad />
    </div>
    </>
  );
}
