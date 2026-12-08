// Acción: generar el backup SQL y subirlo a R2 (verificarBackup lo hace todo),
// alertando por email si falló o si el último backup tiene más de 25 h.
// Paridad exacta con revisarBackup() de services/notificaciones.js.
import { verificarBackup } from '../../services/backup.js';
import { notificar, fechaLarga } from '../../services/notificaciones.js';

// La alerta de backup es transaccional 1-a-1 (no hay histórico que barrer):
// SIEMPRE activa, sin gate de barrido.
export default async function generarBackup({ deps }) {
  const respaldar = deps?.verificarBackup || verificarBackup;
  const enviar = deps?.notificar || notificar;

  const registro = await respaldar();
  const horas = registro.horasDesdeUltimoBackup;
  const alertar = registro.ok === false || (horas != null && horas > 25);
  if (!alertar) {
    console.log(`[backup] OK — ${registro.mensaje}`);
    return { ok: true };
  }
  await enviar('alertaBackup', {
    subject: '🔴 Alerta: Sin backup reciente — Sistema Delio',
    titulo: 'Sin backup reciente',
    subtitulo: 'No se detecta un backup reciente de la base de datos del Sistema Delio.',
    items: [
      { icono: '🗄️', texto: 'Último backup detectado', valor: registro.ultimoBackup ? fechaLarga(registro.ultimoBackup) : 'desconocido' },
      { icono: '⏰', texto: 'Horas desde último backup', valor: horas != null ? `${horas} h` : 'desconocido' },
      { icono: '🛠️', texto: 'Acción recomendada', valor: 'Verificar Railway > Base de datos > Backups' },
    ],
    cta_texto: 'Ir a Railway', cta_url: 'https://railway.app',
  });
  // El backup falló aunque la alerta haya salido: FAILED en el ledger permite
  // que un reintento del barrido vuelva a intentar el respaldo el mismo día.
  return registro.ok === false
    ? { ok: false, error: registro.mensaje }
    : { ok: true };
}
