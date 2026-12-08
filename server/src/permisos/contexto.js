// Contexto por request para el row-level (AsyncLocalStorage, node built-in).
// El middleware de permisos guarda acá el scope de empresas del usuario y la
// extensión de Prisma (db.js) lo lee al inyectar el filtro — sin pasar el
// usuario por cada llamada. Fuera de un request (scheduler, scripts, seeds)
// no hay store activo y no se inyecta nada.
import { AsyncLocalStorage } from 'node:async_hooks';

export const contextoPermisos = new AsyncLocalStorage();

/** @returns {{ empresaIds: number[] } | null} null = sin restricción row-level */
export const scopeActual = () => contextoPermisos.getStore() || null;
