-- Fase 3A (TORO Backoffice): Costo como cuenta por pagar. Solo aditiva.
-- Los costos existentes quedan PAGADA por el DEFAULT (backfill del plan §3.5):
-- ya se registraron y no deben aparecer como pagos por aprobar.
CREATE TYPE "EstadoPago" AS ENUM ('POR_APROBAR', 'APROBADA', 'RECHAZADA', 'PAGADA');

ALTER TABLE "Costo" ADD COLUMN "estadoPago" "EstadoPago" NOT NULL DEFAULT 'PAGADA';
ALTER TABLE "Costo" ADD COLUMN "numeroFactura" TEXT;
ALTER TABLE "Costo" ADD COLUMN "fechaVencimiento" TIMESTAMP(3);
ALTER TABLE "Costo" ADD COLUMN "fechaPago" TIMESTAMP(3);
ALTER TABLE "Costo" ADD COLUMN "facturaPedida" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Costo" ADD COLUMN "aprobadoPor" TEXT;

CREATE INDEX "Costo_estadoPago_idx" ON "Costo"("estadoPago");
