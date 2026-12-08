-- Comprobantes adjuntos por costo (R2): [{ clave, nombre, tam }]
ALTER TABLE "Costo" ADD COLUMN "comprobantes" JSONB NOT NULL DEFAULT '[]';
