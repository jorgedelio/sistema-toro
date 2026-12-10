-- Fase 6: importación del TORO Backoffice. Índice origen → destino que hace
-- idempotente la importación (y el re-import diario de la Fase 7): cada fila
-- del Backoffice se mapea una sola vez; la huella detecta si cambió en el
-- origen. Sin soft delete: es un índice, como el ledger de automatizaciones.
CREATE TABLE "MapeoImportacion" (
    "id" SERIAL NOT NULL,
    "origenTabla" TEXT NOT NULL,
    "origenId" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "destinoId" INTEGER,
    "huella" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MapeoImportacion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MapeoImportacion_origenTabla_origenId_key" ON "MapeoImportacion"("origenTabla", "origenId");
CREATE INDEX "MapeoImportacion_modelo_destinoId_idx" ON "MapeoImportacion"("modelo", "destinoId");
