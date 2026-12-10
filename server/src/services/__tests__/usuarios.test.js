import { describe, it, expect } from 'vitest';
import { validarNombre, cambiarNombre } from '../usuarios.js';

// Base falsa: un usuario y registro de lo que se escribe
function crearDb(usuarios = [{ id: 1, nombre: 'Ana López' }, { id: 2, nombre: 'Beto Ruiz' }]) {
  const escrito = { usuario: [], nota: [], actividad: [] };
  const db = {
    usuario: {
      findFirst: async ({ where }) => usuarios.find((u) => u.id === where.id) ?? null,
      update: ({ where, data }) => { escrito.usuario.push({ id: where.id, ...data }); return 'u'; },
    },
    nota: { updateMany: ({ where, data }) => { escrito.nota.push({ ...where, ...data }); return 'n'; } },
    actividadOportunidad: { updateMany: ({ where, data }) => { escrito.actividad.push({ ...where, ...data }); return 'a'; } },
    $transaction: async (ops) => ops,
  };
  return { db, escrito };
}
const sinLog = () => {};

describe('validarNombre', () => {
  it('recorta y colapsa espacios', () => {
    expect(validarNombre('  María   José  ')).toBe('María José');
  });
  it('rechaza vacío, solo espacios o no-texto', () => {
    for (const v of ['', '   ', null, undefined, 42]) {
      expect(() => validarNombre(v)).toThrow(/obligatorio/);
    }
  });
  it('exige de 2 a 80 caracteres', () => {
    expect(() => validarNombre('A')).toThrow(/al menos 2/);
    expect(validarNombre('Al')).toBe('Al');
    expect(validarNombre('x'.repeat(80))).toHaveLength(80);
    expect(() => validarNombre('x'.repeat(81))).toThrow(/80/);
  });
  it('los errores llevan status 400', () => {
    try { validarNombre(''); } catch (e) { expect(e.status).toBe(400); }
  });
});

describe('cambiarNombre', () => {
  it('el usuario cambia su propio nombre, actualiza las copias en comentarios y registra el log', async () => {
    const { db, escrito } = crearDb();
    const logs = [];
    const r = await cambiarNombre(
      { actor: { id: 1, rol: 'EDITOR', nombre: 'Ana López' }, usuarioId: 1, nombre: '  Ana María López ' },
      { db, registrar: (l) => logs.push(l) },
    );
    expect(r).toEqual({ id: 1, nombre: 'Ana María López', cambio: true });
    expect(escrito.usuario).toEqual([{ id: 1, nombre: 'Ana María López' }]);
    expect(escrito.nota).toEqual([{ autorId: 1, autorNombre: 'Ana María López' }]);
    expect(escrito.actividad).toEqual([{ autorId: 1, autorNombre: 'Ana María López' }]);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ accion: 'EDITAR', entidadTipo: 'USUARIO', entidadId: 1, valorAntes: { nombre: 'Ana López' }, valorDespues: { nombre: 'Ana María López' } });
  });
  it('solo toca el nombre (nunca email, rol ni permisos)', async () => {
    const { db, escrito } = crearDb();
    await cambiarNombre({ actor: { id: 1, rol: 'EDITOR' }, usuarioId: 1, nombre: 'Ana L' }, { db, registrar: sinLog });
    expect(Object.keys(escrito.usuario[0])).toEqual(['id', 'nombre']);
  });
  it('rechaza nombre vacío o muy largo sin escribir nada', async () => {
    const { db, escrito } = crearDb();
    const actor = { id: 1, rol: 'EDITOR' };
    await expect(cambiarNombre({ actor, usuarioId: 1, nombre: '   ' }, { db, registrar: sinLog })).rejects.toMatchObject({ status: 400 });
    await expect(cambiarNombre({ actor, usuarioId: 1, nombre: 'x'.repeat(81) }, { db, registrar: sinLog })).rejects.toMatchObject({ status: 400 });
    expect(escrito.usuario).toEqual([]);
  });
  it('un usuario que no es admin no puede cambiar el nombre de otro', async () => {
    for (const rol of ['EDITOR', 'LECTOR', 'CONTABILIDAD', 'EJECUTIVO']) {
      const { db, escrito } = crearDb();
      await expect(cambiarNombre({ actor: { id: 1, rol }, usuarioId: 2, nombre: 'Otro Nombre' }, { db, registrar: sinLog }))
        .rejects.toMatchObject({ status: 403 });
      expect(escrito.usuario).toEqual([]);
    }
  });
  it('un admin puede cambiar el nombre de otro; el log queda a nombre del admin', async () => {
    const { db, escrito } = crearDb();
    const logs = [];
    await cambiarNombre({ actor: { id: 1, rol: 'ADMIN', nombre: 'Ana López' }, usuarioId: 2, nombre: 'Roberto Ruiz' }, { db, registrar: (l) => logs.push(l) });
    expect(escrito.usuario).toEqual([{ id: 2, nombre: 'Roberto Ruiz' }]);
    expect(logs[0]).toMatchObject({ usuarioId: 1, usuarioNombre: 'Ana López', entidadId: 2 });
  });
  it('usuario inexistente → 404; mismo nombre → sin escrituras ni log', async () => {
    const { db, escrito } = crearDb();
    await expect(cambiarNombre({ actor: { id: 1, rol: 'ADMIN' }, usuarioId: 9, nombre: 'Nadie' }, { db, registrar: sinLog })).rejects.toMatchObject({ status: 404 });
    const logs = [];
    const r = await cambiarNombre({ actor: { id: 1, rol: 'EDITOR' }, usuarioId: 1, nombre: ' Ana  López ' }, { db, registrar: (l) => logs.push(l) });
    expect(r.cambio).toBe(false);
    expect(escrito.usuario).toEqual([]);
    expect(logs).toEqual([]);
  });
});
