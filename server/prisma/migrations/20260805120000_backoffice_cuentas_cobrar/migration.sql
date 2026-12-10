-- Fase 2A del TORO Backoffice: cuentas por cobrar con cobros parciales (solo aditiva).
ALTER TABLE "CuotaPago"
  ADD COLUMN "fechaEmision" TIMESTAMP(3),
  ADD COLUMN "masIva" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "base" DECIMAL(14,2),
  ADD COLUMN "sinFactura" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "facturaEmitida" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "fechaFacturaEmitida" TIMESTAMP(3),
  ADD COLUMN "origen" TEXT,
  ADD COLUMN "reembolso" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "CobroCuota" (
    "id" SERIAL NOT NULL,
    "cuotaId" INTEGER NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "forma" TEXT NOT NULL,
    "referencia" TEXT,
    "movimientoId" INTEGER,
    "registradoPor" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eliminado" BOOLEAN NOT NULL DEFAULT false,
    "fechaEliminacion" TIMESTAMP(3),
    "eliminadoPor" TEXT,
    CONSTRAINT "CobroCuota_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CobroCuota_cuotaId_idx" ON "CobroCuota"("cuotaId");
ALTER TABLE "CobroCuota" ADD CONSTRAINT "CobroCuota_cuotaId_fkey"
  FOREIGN KEY ("cuotaId") REFERENCES "CuotaPago"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill 1: emisión = envío, o vencimiento si no se envió.
UPDATE "CuotaPago" SET "fechaEmision" = COALESCE("fechaEnvio", "fechaVencimiento") WHERE "fechaEmision" IS NULL;

-- Backfill 2: origen según el tipo de proyecto (las recurrentes llevan periodo).
UPDATE "CuotaPago" SET "origen" = CASE WHEN "periodo" IS NOT NULL THEN 'FEE_RECURRENTE' ELSE 'PLAN_PAGOS' END
WHERE "origen" IS NULL;

-- Backfill 3: cada cuota ya PAGADA recibe un cobro por su monto completo, para
-- que su saldo derivado sea 0 y los reportes actuales no cambien.
INSERT INTO "CobroCuota" ("cuotaId", "monto", "fecha", "forma", "referencia", "registradoPor")
SELECT c."id", c."monto", COALESCE(c."fechaPago", c."fechaVencimiento"), 'No registrada', 'Pago anterior a los cobros parciales', 'Migración'
FROM "CuotaPago" c
WHERE c."estado" = 'PAGADA'
  AND NOT EXISTS (SELECT 1 FROM "CobroCuota" k WHERE k."cuotaId" = c."id");
