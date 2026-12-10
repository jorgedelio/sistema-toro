// Regla a1 del TORO Backoffice: proyecto entregado → cuenta por el saldo.
// Al pasar un proyecto (tipo PROYECTO) a TERMINADO, si sus cuentas no suman el
// valor del proyecto, crea una cuenta «Saldo del proyecto» por la diferencia.
//
// Diferencia deliberada: el Backoffice la revisa en cada ciclo sobre todos los
// proyectos entregados. Acá reacciona al evento `proyecto.terminado`: correrla
// sobre el histórico crearía de golpe saldos de proyectos cerrados hace tiempo.
// En el ciclo (sin evento) no hace nada. Como los fees, solo con
// FINANZAS_CICLO_ENABLED: mientras el Backoffice opere en paralelo, él la crea.
import { TRIGGER, ACCION, ahoraGT } from '../types.js';
import { cicloFinancieroHabilitado } from '../flags.js';
import { redondear } from '../../services/fiscal.js';
import { formatoMonto } from '../../services/cuentasCobrar.js';

export default {
  key: 'proyecto-terminado-cxc',
  nombre: 'Proyecto entregado → cuenta por cobrar',
  descripcion: 'Al terminar un proyecto, crea la cuenta por el saldo que aún no tiene cuenta.',
  grupo: 'finanzas',
  trigger: TRIGGER.DB_EVENT,
  evento: 'proyecto.terminado',
  accion: ACCION.CREAR_CUENTA,
  entidadTipo: 'PROYECTO',

  async evaluar({ db, payload, deps }) {
    const habilitado = deps?.cicloHabilitado ?? cicloFinancieroHabilitado;
    if (!payload?.proyectoId || !habilitado()) return [];
    const p = await db.proyecto.findFirst({
      where: { id: Number(payload.proyectoId), eliminado: false, tipo: 'PROYECTO', estado: 'TERMINADO' },
      include: { cuotas: { where: { eliminado: false }, select: { monto: true } } },
    });
    if (!p) return [];
    const pendiente = redondear(Number(p.valorTotal) - p.cuotas.reduce((s, c) => s + Number(c.monto), 0));
    if (pendiente <= 0) return [];
    return [{
      entidadId: String(p.id),
      // Con el saldo creado ya no queda pendiente; si luego sube el valor y se
      // vuelve a terminar, cambia el número de cuotas y se crea el nuevo saldo.
      periodo: `saldo:${p.cuotas.length}`,
      entidadNombre: `Saldo de «${p.nombre}» · ${formatoMonto(pendiente, p.moneda)}`,
      payload: { proyectoId: p.id, monto: pendiente, descripcion: 'Saldo del proyecto', origen: 'PROYECTO_TERMINADO', emision: ahoraGT() },
    }];
  },
};
