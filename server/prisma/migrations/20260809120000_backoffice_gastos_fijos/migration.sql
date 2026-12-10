-- Fase 3B (TORO Backoffice): gastos fijos que generan su cuenta por pagar
-- mensual (a10). Solo aditiva.
CREATE TABLE "GastoFijo" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "proveedorId" INTEGER,
    "monto" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "moneda" "Moneda" NOT NULL DEFAULT 'GTQ',
    "diaPago" INTEGER,
    "conFactura" BOOLEAN NOT NULL DEFAULT true,
    "nota" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "desde" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eliminado" BOOLEAN NOT NULL DEFAULT false,
    "fechaEliminacion" TIMESTAMP(3),
    "eliminadoPor" TEXT,
    CONSTRAINT "GastoFijo_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "GastoFijo" ADD CONSTRAINT "GastoFijo_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "Colaborador"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Costo" ADD COLUMN "gastoFijoId" INTEGER;
ALTER TABLE "Costo" ADD COLUMN "mes" TEXT;
ALTER TABLE "Costo" ADD COLUMN "montoOriginal" DECIMAL(14,2);
ALTER TABLE "Costo" ADD COLUMN "monedaOriginal" "Moneda";
ALTER TABLE "Costo" ADD COLUMN "tipoCambioAplicado" DECIMAL(10,4);
ALTER TABLE "Costo" ADD CONSTRAINT "Costo_gastoFijoId_fkey" FOREIGN KEY ("gastoFijoId") REFERENCES "GastoFijo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- Idempotencia de a10: una cuenta por fijo y mes (incluye las de la papelera)
CREATE UNIQUE INDEX "Costo_gastoFijoId_mes_key" ON "Costo"("gastoFijoId", "mes");
