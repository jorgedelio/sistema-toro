// Tests del sistema de permisos granulares: resolución, las 3 capas,
// anti-lockout y fail-closed. Sin DB real (db inyectable / funciones puras).
import { describe, it, expect } from 'vitest';
import { resolverPermisos } from '../resolver.js';
import { capacidadDeMetodo, verificarObjeto } from '../objetos.js';
import { limpiarFinanciero, camposProtegidosEn, rechazarEscrituraProtegida } from '../campos.js';
import { verificarEmpresaSolicitada, FILTRO_EMPRESA_POR_MODELO, validarCreateEnScope } from '../empresas.js';
import { PERMISOS_ADMIN } from '../matriz.js';

// db falsa: usuarioEmpresa.findMany + empresa.findMany
const dbCon = (asignadas, empresas = [1, 2, 3, 4]) => ({
  usuarioEmpresa: { findMany: async () => asignadas.map((empresaId) => ({ empresaId })) },
  empresa: { findMany: async () => empresas.map((id) => ({ id })) },
});
// db rota: cualquier acceso explota (para anti-lockout)
const dbRota = new Proxy({}, { get() { throw new Error('DB caída'); } });

describe('resolución del objeto de permisos efectivos', () => {
  it('ADMIN: bypass hard-coded SIN tocar la DB (anti-lockout estructural)', async () => {
    const p = await resolverPermisos({ id: 1, rol: 'ADMIN' }, { db: dbRota });
    expect(p).toBe(PERMISOS_ADMIN);
    expect(p.admin).toBe(true);
    expect(p.empresaIds).toBe(null);
    expect(p.restriccionFinanciera).toBe(false);
    expect(p.objetos.papelera.canDestroy).toBe(true);
  });

  it('usuario con TODAS las empresas → empresaIds null (sin filtro row-level)', async () => {
    const p = await resolverPermisos({ id: 2, rol: 'EDITOR' }, { db: dbCon([1, 2, 3, 4]) });
    expect(p.empresaIds).toBe(null);
    expect(p.objetos.proyecto.canUpdate).toBe(true);
    expect(p.objetos.nota.canRead).toBe(true); // sin restricción de empresa → notas ok
  });

  it('usuario con empresas recortadas → scope + nota/log NEGADOS (fail-closed, TODO v2)', async () => {
    const p = await resolverPermisos({ id: 2, rol: 'EDITOR' }, { db: dbCon([2]) });
    expect(p.empresaIds).toEqual([2]);
    expect(p.objetos.nota.canRead).toBe(false);
    expect(p.objetos.log.canRead).toBe(false);
  });

  it('asignación VACÍA (rota) → no ve nada, pero es fail-closed, no error', async () => {
    const p = await resolverPermisos({ id: 2, rol: 'LECTOR' }, { db: dbCon([]) });
    expect(p.empresaIds).toEqual([]);
  });

  it('rol desconocido → NADA en todos los objetos (fail-closed)', async () => {
    const p = await resolverPermisos({ id: 9, rol: 'INVITADO' }, { db: dbCon([1, 2, 3, 4]) });
    expect(Object.values(p.objetos).every((c) => !c.canRead)).toBe(true);
  });

  it('restriccionFinanciera se propaga (y ADMIN jamás la tiene)', async () => {
    const p = await resolverPermisos({ id: 2, rol: 'LECTOR', restriccionFinanciera: true }, { db: dbCon([1, 2, 3, 4]) });
    expect(p.restriccionFinanciera).toBe(true);
  });
});

describe('capa 1 — object-level', () => {
  it('método → capacidad (y papelera siempre exige canDestroy)', () => {
    expect(capacidadDeMetodo('GET')).toBe('canRead');
    expect(capacidadDeMetodo('POST')).toBe('canCreate');
    expect(capacidadDeMetodo('PUT')).toBe('canUpdate');
    expect(capacidadDeMetodo('DELETE')).toBe('canSoftDelete');
    expect(capacidadDeMetodo('GET', '/papelera')).toBe('canDestroy');
  });

  it('EDITOR: reportes y papelera negados por defecto bajo el modelo granular', async () => {
    const p = await resolverPermisos({ id: 2, rol: 'EDITOR' }, { db: dbCon([1, 2, 3, 4]) });
    expect(verificarObjeto(p, 'reporte', 'canRead').ok).toBe(false);
    expect(verificarObjeto(p, 'papelera', 'canDestroy').ok).toBe(false);
    expect(verificarObjeto(p, 'proyecto', 'canSoftDelete').ok).toBe(true);
  });

  it('LECTOR: lee pero no escribe; ruta sin mapeo → denegado (fail-closed)', async () => {
    const p = await resolverPermisos({ id: 3, rol: 'LECTOR' }, { db: dbCon([1, 2, 3, 4]) });
    expect(verificarObjeto(p, 'proyecto', 'canRead').ok).toBe(true);
    expect(verificarObjeto(p, 'proyecto', 'canUpdate').ok).toBe(false);
    expect(verificarObjeto(p, undefined, 'canRead').ok).toBe(false);
    expect(verificarObjeto(p, 'objetoInventado', 'canRead').ok).toBe(false);
  });
});

describe('capa 2 — field-level financiero', () => {
  const payload = {
    id: 1, nombre: 'Podcast', valorTotal: 5800, moneda: 'GTQ',
    utilidad: { ingreso: 5800, utilidadBruta: 1919.64 },
    cuotas: [{ id: 4, monto: 5800, descripcion: 'Anticipo' }],
    config: { tipoCambio: 7.8, umbralCaja: 10000 },
  };

  it('el strip es profundo: montos, utilidad y umbralCaja no salen; tipoCambio SÍ', () => {
    const limpio = limpiarFinanciero(payload);
    expect(limpio.valorTotal).toBeUndefined();
    expect(limpio.utilidad).toBeUndefined();
    expect(limpio.cuotas[0].monto).toBeUndefined();
    expect(limpio.cuotas[0].descripcion).toBe('Anticipo'); // lo no financiero queda
    expect(limpio.config.umbralCaja).toBeUndefined();
    expect(limpio.config.tipoCambio).toBe(7.8); // decisión: la UI lo necesita
  });

  it('escritura con campo protegido → RECHAZADA con 403 explícito, no ignorada', () => {
    const req = { method: 'PUT', permisos: { restriccionFinanciera: true }, body: { nombre: 'X', valorTotal: 999 } };
    const r = rechazarEscrituraProtegida(req);
    expect(r.ok).toBe(false);
    expect(r.error).toContain('valorTotal');
  });

  it('sin restricción financiera no se toca nada', () => {
    const req = { method: 'PUT', permisos: { restriccionFinanciera: false }, body: { valorTotal: 999 } };
    expect(rechazarEscrituraProtegida(req).ok).toBe(true);
  });

  it('detecta campos protegidos anidados (líneas de cotización)', () => {
    const encontrados = camposProtegidosEn({ lineas: [{ descripcion: 'x', precioUnitario: 100 }] });
    expect([...encontrados]).toContain('precioUnitario');
  });
});

describe('capa 3 — row-level por empresa', () => {
  it('cadenas por relación construyen el filtro anidado correcto', () => {
    expect(FILTRO_EMPRESA_POR_MODELO.cliente([2])).toEqual({ empresaId: { in: [2] } });
    expect(FILTRO_EMPRESA_POR_MODELO.cuotaPago([2])).toEqual({ proyecto: { empresaId: { in: [2] } } });
    expect(FILTRO_EMPRESA_POR_MODELO.costoCampania([2, 3])).toEqual({ campania: { pauta: { empresaId: { in: [2, 3] } } } });
    expect(FILTRO_EMPRESA_POR_MODELO.empresa([2])).toEqual({ id: { in: [2] } });
  });

  it('create cruzado: hijo con padre fuera del scope → denegado ANTES del insert', async () => {
    // db scopeada simulada: el padre solo es visible si pertenece a la empresa 2
    const padres = { 1: { id: 1, empresaId: 1 }, 7: { id: 7, empresaId: 2 } };
    const db = { proyecto: { findFirst: async ({ where }) => (padres[where.id]?.empresaId === 2 ? { id: where.id } : null) } };

    // padre de OTRA empresa → denegado
    const cruzado = await validarCreateEnScope('cuotaPago', { proyectoId: 1, monto: 99 }, [2], db);
    expect(cruzado.ok).toBe(false);
    // padre propio → permitido
    expect((await validarCreateEnScope('cuotaPago', { proyectoId: 7 }, [2], db)).ok).toBe(true);
    // forma connect anidada también se resuelve
    expect((await validarCreateEnScope('cuotaPago', { proyecto: { connect: { id: 1 } } }, [2], db)).ok).toBe(false);
    // sin parentId resoluble → fail-closed
    expect((await validarCreateEnScope('cuotaPago', { monto: 99 }, [2], db)).ok).toBe(false);
  });

  it('create directo: data.empresaId fuera del scope o ausente → denegado', async () => {
    expect((await validarCreateEnScope('cliente', { empresaId: 4 }, [2], {})).ok).toBe(false);
    expect((await validarCreateEnScope('cliente', { empresaId: 2 }, [2], {})).ok).toBe(true);
    expect((await validarCreateEnScope('cliente', { nombre: 'X' }, [2], {})).ok).toBe(false); // sin empresa → fail-closed
  });

  it('guard anti-spoof: pedir una empresa no asignada → 403; asignada → pasa', () => {
    const conScope = { permisos: { empresaIds: [2] }, query: { empresaId: '4' }, body: {} };
    expect(verificarEmpresaSolicitada(conScope).ok).toBe(false);
    expect(verificarEmpresaSolicitada({ permisos: { empresaIds: [2] }, query: { empresaId: '2' }, body: {} }).ok).toBe(true);
    // spoof por body (creates)
    expect(verificarEmpresaSolicitada({ permisos: { empresaIds: [2] }, query: {}, body: { empresaId: 4 } }).ok).toBe(false);
    // sin restricción: cualquier empresa
    expect(verificarEmpresaSolicitada({ permisos: { empresaIds: null }, query: { empresaId: '4' }, body: {} }).ok).toBe(true);
  });
});
