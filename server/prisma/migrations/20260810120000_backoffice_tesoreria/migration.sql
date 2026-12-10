-- Fase 4 (TORO Backoffice): tesorería. Cuentas bancarias, movimientos con
-- su conciliación (a7), estados de cuenta de la tarjeta y alertas que se
-- quedan hasta resolverse. Solo aditiva.

-- CreateEnum
CREATE TYPE "EstadoMovimiento" AS ENUM ('NUEVO', 'SUGERIDO', 'CONCILIADO', 'ALERTA', 'SIN_COINCIDENCIA');

-- AlterTable
ALTER TABLE "Alerta" ADD COLUMN     "movimientoId" INTEGER,
ADD COLUMN     "persistente" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "resuelta" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "resueltaEn" TIMESTAMP(3),
ADD COLUMN     "resueltaPor" TEXT;

-- CreateTable
CREATE TABLE "CuentaBancaria" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "banco" TEXT NOT NULL,
    "tipo" TEXT NOT NULL DEFAULT 'Monetaria',
    "numero" TEXT,
    "aNombreDe" TEXT,
    "moneda" "Moneda" NOT NULL DEFAULT 'GTQ',
    "saldo" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "saldoFecha" TIMESTAMP(3),
    "principal" BOOLEAN NOT NULL DEFAULT false,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eliminado" BOOLEAN NOT NULL DEFAULT false,
    "fechaEliminacion" TIMESTAMP(3),
    "eliminadoPor" TEXT,

    CONSTRAINT "CuentaBancaria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovimientoBancario" (
    "id" SERIAL NOT NULL,
    "cuentaId" INTEGER NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "descripcion" TEXT NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "estado" "EstadoMovimiento" NOT NULL DEFAULT 'NUEVO',
    "cuotaId" INTEGER,
    "costoId" INTEGER,
    "clasificacion" TEXT,
    "registradoPor" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eliminado" BOOLEAN NOT NULL DEFAULT false,
    "fechaEliminacion" TIMESTAMP(3),
    "eliminadoPor" TEXT,

    CONSTRAINT "MovimientoBancario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstadoCuentaTarjeta" (
    "id" SERIAL NOT NULL,
    "mes" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "tamano" INTEGER NOT NULL,
    "nota" TEXT,
    "revisado" BOOLEAN NOT NULL DEFAULT false,
    "subidoPor" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eliminado" BOOLEAN NOT NULL DEFAULT false,
    "fechaEliminacion" TIMESTAMP(3),
    "eliminadoPor" TEXT,

    CONSTRAINT "EstadoCuentaTarjeta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MovimientoBancario_estado_idx" ON "MovimientoBancario"("estado");

-- CreateIndex
CREATE INDEX "MovimientoBancario_cuentaId_fecha_idx" ON "MovimientoBancario"("cuentaId", "fecha");

-- CreateIndex
CREATE INDEX "Alerta_persistente_resuelta_idx" ON "Alerta"("persistente", "resuelta");

-- AddForeignKey
ALTER TABLE "MovimientoBancario" ADD CONSTRAINT "MovimientoBancario_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "CuentaBancaria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoBancario" ADD CONSTRAINT "MovimientoBancario_cuotaId_fkey" FOREIGN KEY ("cuotaId") REFERENCES "CuotaPago"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoBancario" ADD CONSTRAINT "MovimientoBancario_costoId_fkey" FOREIGN KEY ("costoId") REFERENCES "Costo"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Traslado de los datos de depósito (Configuración → cuenta principal). Las
-- claves cobro* de Configuracion quedan congeladas (TODO drop futuro): desde
-- aquí la imagen de cobro lee la cuenta principal. Sin saldo capturado
-- (saldoFecha null) la cuenta no entra al flujo de caja.
INSERT INTO "CuentaBancaria" ("nombre", "banco", "tipo", "numero", "aNombreDe", "principal")
SELECT b."valor", b."valor", COALESCE(NULLIF(t."valor", ''), 'Monetaria'), NULLIF(n."valor", ''), NULLIF(a."valor", ''), true
FROM "Configuracion" b
LEFT JOIN "Configuracion" t ON t."clave" = 'cobroTipoCuenta'
LEFT JOIN "Configuracion" n ON n."clave" = 'cobroNumeroCuenta'
LEFT JOIN "Configuracion" a ON a."clave" = 'cobroANombreDe'
WHERE b."clave" = 'cobroBanco' AND b."valor" <> '';
