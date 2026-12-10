import { describe, it, expect } from 'vitest';
import { datosBackoffice, normalizarNombre, camposQueCambian, nombreDuplicado, tipoImagenPorFirma, CAMPOS_CONFIG } from '../clientes.js';

describe('datos de cliente del Backoffice', () => {
  it('normaliza el nombre sin acentos ni mayúsculas', () => {
    expect(normalizarNombre('  Café  Ñandú ')).toBe('CAFE NANDU');
  });
  it('acepta crédito 0 (contado) y vacío = default', () => {
    expect(datosBackoffice({ diasCredito: 0 }).diasCredito).toBe(0);
    expect(datosBackoffice({ diasCredito: '' }).diasCredito).toBe(null);
    expect(() => datosBackoffice({ diasCredito: 121 })).toThrow(/0 a 120/);
    expect(() => datosBackoffice({ diasCredito: 2.5 })).toThrow();
  });
  it('valida preferencia, colores y estilo', () => {
    expect(datosBackoffice({ preferenciaFactura: 'NO', colorMarca1: '#AABBCC', estiloCobro: 'MINIMAL' }))
      .toEqual({ preferenciaFactura: 'NO', colorMarca1: '#aabbcc', estiloCobro: 'MINIMAL' });
    expect(() => datosBackoffice({ preferenciaFactura: 'Tal vez' })).toThrow();
    expect(() => datosBackoffice({ colorMarca2: 'rojo' })).toThrow(/#rrggbb/);
    expect(() => datosBackoffice({ estiloCobro: 'NEON' })).toThrow();
    expect(datosBackoffice({ estiloCobro: '' }).estiloCobro).toBe(null);
  });
  it('quita la @ del Instagram', () => {
    expect(datosBackoffice({ instagram: '@@marca.gt' }).instagram).toBe('marca.gt');
  });
  it('contenido: descarta ceros y rechaza repetidos', () => {
    expect(datosBackoffice({ contenidoMensual: [{ tipo: 'Reels', cantidad: 4 }, { tipo: 'Posts', cantidad: 0 }] }).contenidoMensual)
      .toEqual([{ tipo: 'Reels', cantidad: 4 }]);
    expect(() => datosBackoffice({ contenidoMensual: [{ tipo: 'Reels', cantidad: 1 }, { tipo: 'reels', cantidad: 2 }] })).toThrow(/repetido/);
    expect(() => datosBackoffice({ contenidoMensual: [{ tipo: 'Reels', cantidad: -1 }] })).toThrow();
  });
  it('los campos ausentes no se tocan', () => {
    expect(datosBackoffice({ nombre: 'X' })).toEqual({});
  });
  it('detecta solo los campos que cambian', () => {
    const antes = { preferenciaFactura: 'SI', diasCredito: null, notaResuelta: false };
    expect(camposQueCambian({ preferenciaFactura: 'SI', diasCredito: null }, antes, CAMPOS_CONFIG)).toEqual([]);
    expect(camposQueCambian({ preferenciaFactura: 'NO', diasCredito: 0 }, antes, CAMPOS_CONFIG)).toEqual(['preferenciaFactura', 'diasCredito']);
  });
  it('nombre duplicado ignora acentos y al propio cliente', async () => {
    const db = { cliente: { findMany: async () => [{ id: 1, nombre: 'Panadería Sol' }, { id: 2, nombre: 'Otro' }] } };
    expect(await nombreDuplicado(db, 'panaderia sol')).toBe(true);
    expect(await nombreDuplicado(db, 'Panaderia Sol', 1)).toBe(false);
    expect(await nombreDuplicado(db, 'Nuevo')).toBe(false);
  });
  it('identifica imágenes por su firma', () => {
    expect(tipoImagenPorFirma(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('png');
    expect(tipoImagenPorFirma(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('jpg');
    expect(tipoImagenPorFirma(Buffer.from('RIFF0000WEBPVP8 '))).toBe('webp');
    expect(tipoImagenPorFirma(Buffer.from('<svg xmlns="x">'))).toBe(null);
  });
});
