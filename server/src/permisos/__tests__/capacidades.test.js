// Capacidades de acción (7 permisos del Backoffice): por rol, fail-closed y
// ADMIN con todas.
import { describe, it, expect } from 'vitest';
import { CAPACIDADES, capacidadesDe, tieneCapacidad, requiereCapacidad, exigirCapacidad } from '../capacidades.js';
import { resolverPermisos } from '../resolver.js';

const tabla = {
  //            crear clientes cobrar pagar ciclo aprobar config
  ADMIN:        [1, 1, 1, 1, 1, 1, 1],
  CONTABILIDAD: [1, 0, 1, 1, 1, 0, 0],
  EJECUTIVO:    [1, 1, 0, 0, 0, 0, 0],
  EDITOR:       [1, 1, 1, 0, 0, 0, 0],
  LECTOR:       [0, 0, 0, 0, 0, 0, 0],
};

describe('capacidades por rol (matriz del plan §4.2)', () => {
  for (const [rol, fila] of Object.entries(tabla)) {
    it(rol, () => {
      CAPACIDADES.forEach((cap, i) => expect(tieneCapacidad({ rol }, cap), `${rol}.${cap}`).toBe(!!fila[i]));
      expect(capacidadesDe(rol)).toEqual(CAPACIDADES.filter((_, i) => fila[i]));
    });
  }

  it('rol desconocido o sin usuario → ninguna (fail-closed)', () => {
    expect(capacidadesDe('INVITADO')).toEqual([]);
    expect(tieneCapacidad({ rol: 'INVITADO' }, 'crear')).toBe(false);
    expect(tieneCapacidad(null, 'crear')).toBe(false);
  });

  it('separación de funciones: quien paga no aprueba y quien aprueba es Gerencia', () => {
    expect(tieneCapacidad({ rol: 'CONTABILIDAD' }, 'pagar')).toBe(true);
    expect(tieneCapacidad({ rol: 'CONTABILIDAD' }, 'aprobar')).toBe(false);
    expect(tieneCapacidad({ rol: 'EJECUTIVO' }, 'cobrar')).toBe(false);
  });
});

describe('middleware requiereCapacidad', () => {
  const correr = (rol, cap) => {
    let siguio = false, status = null, cuerpo = null;
    const res = { status(s) { status = s; return this; }, json(b) { cuerpo = b; } };
    requiereCapacidad(cap)({ usuario: { rol } }, res, () => { siguio = true; });
    return { siguio, status, cuerpo };
  };
  it('deja pasar a quien la tiene', () => {
    expect(correr('CONTABILIDAD', 'pagar').siguio).toBe(true);
  });
  it('rechaza con 403 y mensaje explícito', () => {
    const r = correr('EJECUTIVO', 'cobrar');
    expect(r.siguio).toBe(false);
    expect(r.status).toBe(403);
    expect(r.cuerpo.error).toMatch(/registrar cobros/);
  });
  it('exigirCapacidad lanza un 403', () => {
    expect(() => exigirCapacidad({ rol: 'LECTOR' }, 'config')).toThrow(/configuración/);
    try { exigirCapacidad({ rol: 'LECTOR' }, 'config'); } catch (e) { expect(e.status).toBe(403); }
  });
});

describe('matriz de datos de los roles nuevos (flag ON)', () => {
  const db = {
    usuarioEmpresa: { findMany: async () => [{ empresaId: 1 }] },
    empresa: { findMany: async () => [{ id: 1 }] },
  };
  it('CONTABILIDAD edita como EDITOR y además lee reportes', async () => {
    const p = await resolverPermisos({ id: 3, rol: 'CONTABILIDAD' }, { db });
    expect(p.objetos.cuotaPago.canUpdate).toBe(true);
    expect(p.objetos.reporte.canRead).toBe(true);
    expect(p.objetos.papelera.canRead).toBe(false);
    expect(p.flags.gestionarConfig).toBe(false);
  });
  it('EJECUTIVO edita datos pero no ve reportes ni BI', async () => {
    const p = await resolverPermisos({ id: 4, rol: 'EJECUTIVO' }, { db });
    expect(p.objetos.cliente.canCreate).toBe(true);
    expect(p.objetos.reporte.canRead).toBe(false);
    expect(p.objetos.bi.canRead).toBe(false);
  });
});
