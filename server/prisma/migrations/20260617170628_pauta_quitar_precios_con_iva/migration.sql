-- Revertir el toggle "Precios con IVA incluido": se quita la columna preciosConIva de Pauta.
ALTER TABLE "Pauta" DROP COLUMN "preciosConIva";
