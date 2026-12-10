// Regla: resumen semanal de caja (lunes). Paridad con enviarResumenSemanal.
// Consolidados en GTQ vía aGTQ + tipoCambio vigente de Configuracion.
import { TRIGGER, ACCION, DIA_MS, claveSemanaGT, aReal } from '../types.js';
import { Q, fechaLarga } from '../../services/notificaciones.js';
import { obtenerConfig } from '../../services/config.js';
import { aGTQ } from '../../services/fiscal.js';

export default {
  key: 'resumen-semanal',
  nombre: 'Resumen semanal de caja',
  descripcion: 'Envía cada lunes el resumen de caja del equipo.',
  grupo: 'finanzas',
  trigger: TRIGGER.CRON,
  cron: '0 14 * * 1', // lunes 14:00 UTC = 08:00 GT (horario previo)
  accion: ACCION.ENVIAR_EMAIL,
  gateBarrido: true, // email de barrido → gate de deploy
  entidadTipo: 'SISTEMA',

  async evaluar({ db, ahora }) {
    const { tipoCambio } = await obtenerConfig();
    const hoyReal = aReal(ahora);
    const hace7 = new Date(hoyReal.getTime() - 7 * DIA_MS);
    // Fin de mes calendario GT (ahora está GT-normalizado: sus campos UTC son hora de pared GT)
    const finMes = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() + 1, 0, 23, 59, 59));

    const [pagadas, pendientes, terminanMes, cotsAbiertas] = await Promise.all([
      db.cuotaPago.findMany({ where: { estado: 'PAGADA', fechaPago: { gte: hace7 }, eliminado: false } }),
      db.cuotaPago.findMany({ where: { estado: 'PENDIENTE', eliminado: false } }),
      db.proyecto.count({ where: { estado: 'ACTIVO', fechaFin: { gte: hoyReal, lte: finMes }, eliminado: false } }),
      db.cotizacion.count({ where: { estado: 'ENVIADA', eliminado: false } }),
    ]);
    const facturadoSemana = pagadas.reduce((s, c) => s + aGTQ(c.monto, c.moneda, tipoCambio), 0);
    const porCobrar = pendientes.reduce((s, c) => s + aGTQ(c.monto, c.moneda, tipoCambio), 0);

    // Estado del sistema (último backup verificado)
    const ub = await db.registroBackup.findFirst({ orderBy: { fecha: 'desc' } });
    const horasBackup = ub?.horasDesdeUltimoBackup;
    const backupAlDia = ub && horasBackup != null && horasBackup <= 25;
    const backupValor = ub?.ultimoBackup
      ? `${fechaLarga(ub.ultimoBackup)}${horasBackup != null ? ` (${horasBackup} h atrás)` : ''}`
      : 'desconocido';

    return [{
      entidadId: 'sistema',
      periodo: claveSemanaGT(ahora),
      entidadNombre: 'Resumen semanal',
      payload: {
        tipoEvento: 'resumenSemanal',
        subject: '📊 Resumen semanal — Sistema Toro',
        titulo: 'Resumen semanal',
        subtitulo: 'Tu panorama de caja de los últimos 7 días.',
        items: [
          { icono: '💚', texto: 'Facturado esta semana', valor: Q(facturadoSemana) },
          { icono: '🟠', texto: 'Por cobrar total', valor: Q(porCobrar) },
          { icono: '🏁', texto: 'Proyectos que terminan este mes', valor: String(terminanMes) },
          { icono: '📋', texto: 'Cotizaciones abiertas sin respuesta', valor: String(cotsAbiertas) },
          { icono: '🗄️', texto: 'Estado del sistema — último backup', valor: backupValor },
          { icono: backupAlDia ? '✅' : '⚠️', texto: 'Estado del backup', valor: backupAlDia ? 'Al día' : 'Revisar' },
        ],
        cta_texto: 'Ver dashboard', cta_url: '/',
      },
    }];
  },
};
