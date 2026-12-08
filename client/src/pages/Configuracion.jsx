import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, ErrorAviso } from '../components/ui/Basicos';
import { Avatar } from '../components/layout/MenuUsuario';
import { useFotoPerfil } from '../hooks/useFotoPerfil';
import EditorFoto from '../components/ui/EditorFoto';
import LogActividad from '../components/LogActividad';

const MAX_FOTO = 5 * 1024 * 1024;
const TIPOS_FOTO = ['image/png', 'image/jpeg'];

// Íconos (SVG inline, estilo lucide: KeyRound y Trash2)
const IconoLlave = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z" /><circle cx="16.5" cy="7.5" r=".5" fill="currentColor" /></svg>
);
const IconoPapelera = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><line x1="10" y1="11" x2="10" y2="17" /><line x1="14" y1="11" x2="14" y2="17" /></svg>
);

// Mi perfil: foto de perfil con recorte cuadrado (sube a R2) y opción de quitarla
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
    <div className="tarjeta mb-6">
      <h2 className="!text-xl mb-3">Mi perfil</h2>
      <ErrorAviso error={error} />
      <div className="flex items-center gap-4">
        <Avatar nombre={usuario.nombre} foto={foto} size="w-20 h-20 text-2xl" />
        <div className="flex-1">
          <div className="font-medium">{usuario.nombre}</div>
          <div className="text-sm text-neutral-500 mb-2">{usuario.email}</div>
          <div className="flex flex-wrap gap-2">
            <label className="boton-secundario text-sm cursor-pointer">
              Cambiar foto de perfil
              <input type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" className="hidden" onChange={elegir} />
            </label>
            {foto && (
              <button className="boton-secundario text-sm" onClick={() => quitar.mutate()} disabled={quitar.isPending}>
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
    </div>
  );
}

// Logos de la empresa: versión para modo oscuro y para modo claro (PNG o SVG)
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

  const Uploader = ({ clave, titulo, fondo }) => (
    <div>
      <div className="etiqueta">{titulo}</div>
      <div className={`rounded-lg border border-neutral-300 dark:border-neutral-700 p-4 flex items-center justify-center min-h-24 ${fondo}`}>
        {config[clave]
          ? <img src={config[clave]} alt={titulo} className="max-h-16 max-w-full object-contain" />
          : <span className={`text-sm ${fondo === 'bg-neutral-950' ? 'text-neutral-400' : 'text-neutral-600'}`}>Sin logo — se muestra el texto "Sistema Toro"</span>}
      </div>
      <div className="flex gap-2 mt-2">
        <label className="boton-secundario !py-1.5 text-sm cursor-pointer">
          {config[clave] ? 'Reemplazar…' : 'Subir PNG/SVG…'}
          <input type="file" accept="image/png,image/svg+xml,.svg,.png" className="hidden" onChange={subir(clave)} />
        </label>
        {config[clave] && (
          <button type="button" className="text-sm text-red-500 hover:underline" onClick={() => guardar.mutate({ [clave]: '' })}>
            Quitar
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="tarjeta mb-6">
      <div className="flex items-center gap-3 mb-1">
        <h2 className="!text-xl">Logo de la empresa</h2>
        {guardadoLogo && <span className="text-sm text-green-600 dark:text-green-400">Guardado ✓</span>}
      </div>
      <p className="text-sm text-neutral-500 mb-4">
        Se muestra en la barra lateral y en la pantalla de inicio de sesión. Si no hay logo, se usa el texto como respaldo.
      </p>
      <ErrorAviso error={error} />
      <div className="grid sm:grid-cols-2 gap-4">
        <Uploader clave="logoOscuro" titulo="Versión para modo oscuro (fondo oscuro)" fondo="bg-neutral-950" />
        <Uploader clave="logoClaro" titulo="Versión para modo claro (fondo blanco)" fondo="bg-white" />
      </div>
    </div>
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
    <div className="tarjeta mb-6">
      <h2 className="!text-xl mb-3">Almacenamiento de archivos</h2>
      {data === undefined ? (
        <p className="text-sm text-neutral-500">Comprobando…</p>
      ) : activo ? (
        <div className="flex items-center gap-2 text-sm">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-green-500" />
          <span>Cloudflare R2 activo. Las facturas y comprobantes se guardan en el bucket configurado.</span>
        </div>
      ) : (
        <div className="px-4 py-3 rounded-lg bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-200 text-sm">
          El almacenamiento de archivos (Cloudflare R2) no está activo. Define las variables
          <code className="font-mono"> R2_ACCOUNT_ID</code>, <code className="font-mono">R2_ACCESS_KEY_ID</code>,
          <code className="font-mono"> R2_SECRET_ACCESS_KEY</code> y <code className="font-mono">R2_BUCKET_NAME</code>
          en el servidor para poder subir y descargar facturas y comprobantes.
        </div>
      )}
    </div>
  );
}

const EVENTOS_NOTIF = [
  ['proyectoPorTerminar', '⚠️ Proyecto por terminar (7 y 30 días)'],
  ['facturaVencida', '🔴 Factura vencida'],
  ['cotizacionSinRespuesta', '📋 Cotización sin respuesta (5 y 10 días)'],
  ['resumenSemanal', '📊 Resumen semanal (lunes)'],
  ['facturaPagada', '✅ Factura pagada'],
  ['proyectoCreado', '🎉 Proyecto creado'],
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
    onSuccess: (res) => setPruebaMsg(res.enviado ? { ok: true, t: 'Correo de prueba enviado ✓' } : { ok: false, t: res.motivo || 'No se pudo enviar' }),
    onError: () => setPruebaMsg({ ok: false, t: 'No se pudo enviar' }),
  });

  if (!data) return null;
  const p = borrador || data.prefs;
  const set = (patch) => setBorrador({ ...p, ...patch });
  const setEvento = (k, val) => setBorrador({ ...p, eventos: { ...p.eventos, [k]: val } });
  const hayCambios = borrador !== null;

  const Switch = ({ on, onToggle }) => (
    <button type="button" role="switch" aria-checked={on} onClick={onToggle} className="shrink-0">
      <span className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${on ? '' : 'bg-neutral-300 dark:bg-neutral-700'}`} style={on ? { backgroundImage: 'var(--accent-grad)' } : undefined}>
        <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${on ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );

  return (
    <div className="tarjeta mb-6">
      <div className="flex items-center justify-between mb-3">
        <h2 className="!text-xl">Notificaciones por correo</h2>
        <Badge clase={data.smtpConfigurado ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'}>
          {data.smtpConfigurado ? 'SMTP conectado' : 'SMTP no configurado'}
        </Badge>
      </div>

      <div className="flex items-center justify-between py-2 border-b border-neutral-200 dark:border-neutral-800">
        <span className="font-medium">Activar notificaciones por correo</span>
        <Switch on={p.activo} onToggle={() => set({ activo: !p.activo })} />
      </div>

      <div className="py-3">
        <Campo etiqueta="Correo de notificaciones">
          <input className="campo" type="email" value={p.correo} onChange={(e) => set({ correo: e.target.value })} />
        </Campo>
      </div>

      <div className={`space-y-1 ${p.activo ? '' : 'opacity-50 pointer-events-none'}`}>
        {EVENTOS_NOTIF.map(([k, label]) => (
          <div key={k} className="flex items-center justify-between py-1.5">
            <span className="text-sm">{label}</span>
            <Switch on={!!p.eventos[k]} onToggle={() => setEvento(k, !p.eventos[k])} />
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 mt-4">
        <button className="boton" disabled={!hayCambios || guardar.isPending} onClick={() => guardar.mutate(p)}>Guardar preferencias</button>
        <button className="boton-secundario" disabled={probar.isPending} onClick={() => { setPruebaMsg(null); probar.mutate(p.correo); }}>
          {probar.isPending ? 'Enviando…' : 'Enviar correo de prueba'}
        </button>
        {pruebaMsg && <span className={`text-sm ${pruebaMsg.ok ? 'text-green-600 dark:text-green-400' : 'text-red-500'}`}>{pruebaMsg.t}</span>}
      </div>
    </div>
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
    <div className="tarjeta mb-6">
      <h2 className="!text-xl mb-3">Respaldos y salud del sistema</h2>

      {/* Estado actual */}
      <div className="flex flex-wrap items-center gap-4 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50">
        <div className={`text-3xl ${alDia ? '' : ''}`}>{alDia ? '🟢' : '🔴'}</div>
        <div className="flex-1 min-w-[200px]">
          <div className="font-semibold text-lg">{alDia ? 'Backup al día' : 'Sin backup reciente'}</div>
          <div className="text-sm text-neutral-500">
            Último backup verificado: {ultimo ? rel(ultimo.ultimoBackup) : 'aún sin verificar'}
            {horas != null && <span> · {horas} h</span>}
          </div>
          <div className="text-xs text-neutral-500 mt-0.5">Próxima verificación: mañana a las 7:00am</div>
        </div>
      </div>

      {!data.railwayConfigurado && (
        <div className="mt-3 text-sm rounded-lg px-3 py-2 bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
          Para activar la verificación automática, agrega <code className="font-mono">RAILWAY_TOKEN</code> en las variables de Railway.
        </div>
      )}

      {/* Acciones */}
      <div className="flex flex-wrap items-center gap-3 mt-4">
        <button className="boton" disabled={verificar.isPending} onClick={() => verificar.mutate()}>
          {verificar.isPending ? 'Verificando…' : 'Verificar ahora'}
        </button>
        <a className="boton-secundario" href="https://railway.app" target="_blank" rel="noopener noreferrer">Ir a Railway Backups</a>
      </div>

      {/* Toggle de alerta */}
      <div className="flex items-center justify-between py-3 mt-3 border-t border-neutral-200 dark:border-neutral-800">
        <span className="text-sm">Recibir alerta por correo si no hay backup en 24h</span>
        <button type="button" role="switch" aria-checked={alertaOn} onClick={toggleAlerta} disabled={!notif} className="shrink-0">
          <span className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${alertaOn ? '' : 'bg-neutral-300 dark:bg-neutral-700'}`} style={alertaOn ? { backgroundImage: 'var(--accent-grad)' } : undefined}>
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${alertaOn ? 'translate-x-4' : 'translate-x-0.5'}`} />
          </span>
        </button>
      </div>

      {/* Historial */}
      <h3 className="font-semibold mt-4 mb-2 text-sm text-neutral-500">Historial de verificaciones {isFetching && <span className="text-xs">(actualizando…)</span>}</h3>
      {!registros.length ? (
        <p className="text-sm text-neutral-500">Aún no hay verificaciones registradas. Pulsa “Verificar ahora”.</p>
      ) : (
        <div className="overflow-x-auto">
          <Tabla columnas={['Fecha', 'Estado', 'Horas desde backup', 'Mensaje']}>
            {(verTodos ? registros : registros.slice(0, 1)).map((reg) => (
              <Fila key={reg.id}>
                <Celda className="whitespace-nowrap">{fechaHora(reg.fecha)}</Celda>
                <Celda>
                  <Badge clase={reg.ok ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'}>
                    {reg.ok ? 'OK' : 'Falla'}
                  </Badge>
                </Celda>
                <Celda>{reg.horasDesdeUltimoBackup != null ? `${reg.horasDesdeUltimoBackup} h` : '—'}</Celda>
                <Celda className="text-sm text-neutral-500">{reg.mensaje}</Celda>
              </Fila>
            ))}
          </Tabla>
          {registros.length > 1 && (
            <button
              type="button"
              onClick={() => setVerTodos((v) => !v)}
              className="mt-2 text-xs text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 underline"
            >
              {verTodos ? 'Ver menos' : 'Ver todos los registros'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function Configuracion() {
  const qc = useQueryClient();
  const { esAdmin, usuario: usuarioActual } = useAuth();
  const { empresas } = useEmpresa();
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
  // Abrir edición: carga los permisos actuales (empresas + restricción) del usuario.
  const abrirEdicion = async (u) => {
    setError(null);
    try {
      const { data: p } = await api.get(`/config/usuarios/${u.id}/permisos`);
      setEditandoUsuario({ ...u, empresaIds: p.empresaIds, restriccionFinanciera: p.restriccionFinanciera });
    } catch {
      setEditandoUsuario({ ...u, empresaIds: [], restriccionFinanciera: !!u.restriccionFinanciera });
    }
  };

  const guardarUsuario = useMutation({
    // Existente: PUT de datos/rol (con anti-lockout en backend) + PUT de permisos
    // (empresas + restricción). Nuevo: un solo POST con todo (empresas requeridas).
    mutationFn: async (u) => {
      if (!u.id) return (await api.post('/config/usuarios', u)).data;
      await api.put(`/config/usuarios/${u.id}`, u);
      const { data: resumen } = await api.put(`/config/usuarios/${u.id}/permisos`, {
        empresaIds: u.empresaIds,
        restriccionFinanciera: u.restriccionFinanciera,
      });
      return resumen;
    },
    onSuccess: (resumen, u) => {
      qc.invalidateQueries({ queryKey: ['usuarios'] });
      if (!u.id) {
        setMsgUsuarios({ ok: true, t: `Invitación enviada a ${u.email}.` });
      } else {
        // Feedback claro: qué acceso le quedó al colaborador
        const acceso = resumen.rol === 'ADMIN'
          ? 'Administrador · acceso total'
          : `${resumen.rol === 'EDITOR' ? 'Editor' : 'Lector'} · ${Array.isArray(resumen.empresas) ? resumen.empresas.join(', ') : resumen.empresas}${resumen.restriccionFinanciera ? ' · sin visibilidad financiera' : ''}`;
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

  const v = valores || { tipoCambio: config.tipoCambio, umbralCaja: config.umbralCaja };

  return (
    <>
    <div>
      <Titulo>Configuración</Titulo>
      <ErrorAviso error={error} />

      <SeccionPerfil />

      {esAdmin && (<>
      <div className="tarjeta mb-6">
        <h2 className="!text-xl mb-3">Parámetros globales</h2>
        <form
          onSubmit={(e) => { e.preventDefault(); guardarConfig.mutate(v); }}
          className="grid sm:grid-cols-2 gap-4 items-end"
        >
          <Campo etiqueta="Tipo de cambio (Q por US$1)">
            <input type="number" step="0.01" min="0" className="campo" value={v.tipoCambio}
              onChange={(e) => setValores({ ...v, tipoCambio: e.target.value })} />
          </Campo>
          <Campo etiqueta="Umbral de caja objetivo (GTQ) — dispara alerta">
            <input type="number" step="100" min="0" className="campo" value={v.umbralCaja}
              onChange={(e) => setValores({ ...v, umbralCaja: e.target.value })} />
          </Campo>
          <div className="sm:col-span-2 flex items-center gap-3">
            <button className="boton" disabled={guardarConfig.isPending}>Guardar parámetros</button>
            {guardado && <span className="text-sm text-green-600 dark:text-green-400">Guardado ✓</span>}
          </div>
        </form>
      </div>

      <SeccionLogos config={config} />

      <SeccionAlmacenamiento />

      <SeccionNotificaciones />

      <SeccionBackups />
      </>)}

      <Link to="/papelera" className="tarjeta mb-6 flex items-center gap-3 hover:border-[color:var(--accent-from)] transition">
        <span className="grid place-items-center w-11 h-11 rounded-2xl text-white text-xl shadow-suave" style={{ backgroundImage: 'linear-gradient(135deg,#6b7280,#374151)' }}>🗑</span>
        <div className="flex-1">
          <div className="font-semibold">Papelera</div>
          <div className="text-sm text-neutral-500">Elementos eliminados: restaurar o borrar definitivamente</div>
        </div>
        <span className="text-neutral-500">→</span>
      </Link>

      {esAdmin && (<>
      <div className="flex items-center justify-between mb-3">
        <h2 className="!text-xl">Usuarios y permisos</h2>
        <button className="boton" onClick={() => setEditandoUsuario({ nombre: '', email: '', rol: 'EDITOR', empresaIds: [], restriccionFinanciera: false })}>+ Nuevo usuario</button>
      </div>
      {msgUsuarios && (
        <div className={`mb-3 text-sm rounded-lg px-3 py-2 ${msgUsuarios.ok ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'}`}>
          {msgUsuarios.t}
        </div>
      )}
      <Tabla columnas={['Nombre', 'Correo', 'Rol', 'Estado', '']}>
        {usuarios.map((u) => (
          <Fila key={u.id} onClick={() => abrirEdicion(u)}>
            <Celda className="font-semibold">{u.nombre}</Celda>
            <Celda>{u.email}</Celda>
            <Celda>
              <Badge clase={u.rol === 'ADMIN' ? 'bg-toro-naranja/15 text-toro-naranja-hondo dark:text-toro-naranja-claro' : u.rol === 'EDITOR' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' : 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'}>
                {u.rol === 'ADMIN' ? 'Administrador' : u.rol === 'EDITOR' ? 'Editor' : 'Lector'}
              </Badge>
            </Celda>
            <Celda>
              <Badge clase={u.estado === 'pendiente' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' : 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300'}>
                {u.estado === 'pendiente' ? 'Pendiente' : 'Activo'}
              </Badge>
            </Celda>
            <Celda>
              <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                <button
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-[color:var(--accent-from)] hover:bg-neutral-100 dark:hover:bg-neutral-800 transition disabled:opacity-40"
                  title="Reiniciar contraseña" aria-label="Reiniciar contraseña"
                  disabled={reiniciarUsuario.isPending}
                  onClick={() => reiniciarUsuario.mutate(u.id)}
                >
                  <IconoLlave />
                </button>
                {u.id !== usuarioActual?.id && (
                  <button
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-red-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
                    title="Eliminar usuario" aria-label="Eliminar usuario"
                    onClick={() => setEliminandoUsuario(u)}
                  >
                    <IconoPapelera />
                  </button>
                )}
              </div>
            </Celda>
          </Fila>
        ))}
      </Tabla>
      <p className="text-xs text-neutral-500 mt-2">
        Administrador: todo. Editor: opera el sistema sin tocar usuarios ni configuración. Lector: solo consulta.
      </p>

      <Modal abierto={!!editandoUsuario} titulo={editandoUsuario?.id ? 'Editar usuario' : 'Nuevo usuario'} onCerrar={() => setEditandoUsuario(null)}>
        {editandoUsuario && (() => {
          const u = editandoUsuario;
          const esRolAdmin = u.rol === 'ADMIN';
          const rolOriginal = usuarios.find((x) => x.id === u.id)?.rol;
          const promocionAAdmin = esRolAdmin && (u.id ? rolOriginal !== 'ADMIN' : true);
          // Anti-lockout (espejo del backend): ¿este usuario es el único Admin activo?
          const esUltimoAdmin = rolOriginal === 'ADMIN' && !usuarios.some((x) => x.rol === 'ADMIN' && x.activo && x.id !== u.id);
          const degradaUltimoAdmin = esUltimoAdmin && !esRolAdmin;
          const sinEmpresas = !esRolAdmin && (u.empresaIds || []).length === 0;
          const bloqueado = degradaUltimoAdmin || sinEmpresas;
          const toggleEmpresa = (id) => setEditandoUsuario({
            ...u,
            empresaIds: (u.empresaIds || []).includes(id) ? u.empresaIds.filter((e) => e !== id) : [...(u.empresaIds || []), id],
          });
          return (
          <form onSubmit={(e) => { e.preventDefault(); if (!bloqueado) guardarUsuario.mutate(u); }} className="space-y-3">
            <ErrorAviso error={error} />
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Nombre">
                <input className="campo" value={u.nombre} onChange={(e) => setEditandoUsuario({ ...u, nombre: e.target.value })} required />
              </Campo>
              <Campo etiqueta="Correo">
                <input type="email" className="campo" value={u.email} onChange={(e) => setEditandoUsuario({ ...u, email: e.target.value })} required />
              </Campo>
              <Campo etiqueta="Rol">
                <select className="campo" value={u.rol} onChange={(e) => setEditandoUsuario({ ...u, rol: e.target.value })}>
                  <option value="ADMIN">Administrador</option>
                  <option value="EDITOR">Editor</option>
                  <option value="LECTOR">Lector</option>
                </select>
              </Campo>
            </div>
            {promocionAAdmin && (
              <p className="text-xs rounded-lg px-3 py-2 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                ⚠️ Administrador tiene acceso total al sistema: todas las empresas, datos financieros, configuración y usuarios.
              </p>
            )}
            {degradaUltimoAdmin && (
              <p className="text-xs rounded-lg px-3 py-2 bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
                Es el único administrador activo del sistema: no puede perder el rol Admin.
              </p>
            )}

            {/* ── Permisos y acceso ── */}
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3 space-y-3">
              <div className="text-sm font-semibold">Permisos y acceso</div>
              {config.permisosGranulares === false && (
                <p className="text-xs rounded-lg px-3 py-2 bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
                  Los permisos granulares están desactivados actualmente; estas asignaciones quedan guardadas para cuando se activen.
                </p>
              )}
              {esRolAdmin ? (
                <p className="text-xs text-neutral-500">
                  Admin tiene acceso total: ve todas las empresas y los datos financieros. No es restringible por diseño.
                </p>
              ) : (
                <>
                  <div>
                    <div className="etiqueta">Empresas a las que accede</div>
                    <div className="grid grid-cols-2 gap-2">
                      {empresas.map((e) => (
                        <label key={e.id} className="flex items-center gap-2 text-sm">
                          <input type="checkbox" checked={(u.empresaIds || []).includes(e.id)} onChange={() => toggleEmpresa(e.id)} />
                          {e.nombre}
                        </label>
                      ))}
                    </div>
                    {sinEmpresas && (
                      <p className="text-xs text-red-500 mt-1.5">Asigná al menos una empresa: sin empresas no vería ningún dato.</p>
                    )}
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={!!u.restriccionFinanciera} onChange={(e) => setEditandoUsuario({ ...u, restriccionFinanciera: e.target.checked })} />
                    Ocultar montos y datos financieros
                  </label>
                </>
              )}
            </div>

            {u.id ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={u.activo} onChange={(e) => setEditandoUsuario({ ...u, activo: e.target.checked })} />
                Usuario activo
              </label>
            ) : (
              <p className="text-xs text-neutral-500">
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
                className="px-4 py-2 rounded-xl text-white font-semibold bg-red-500 hover:bg-red-600 transition disabled:opacity-50"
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
