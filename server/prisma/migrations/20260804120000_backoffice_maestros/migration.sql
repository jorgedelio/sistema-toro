-- Fase 1 del TORO Backoffice: datos maestros (solo aditiva).
-- Roles nuevos. ADD VALUE no se usa en esta misma migración (regla de Postgres).
ALTER TYPE "Rol" ADD VALUE IF NOT EXISTS 'CONTABILIDAD';
ALTER TYPE "Rol" ADD VALUE IF NOT EXISTS 'EJECUTIVO';

CREATE TYPE "PreferenciaFactura" AS ENUM ('SI', 'NO', 'POR_CONFIRMAR');
CREATE TYPE "EstiloCobro" AS ENUM ('MODERNO', 'ELEGANTE', 'DIVERTIDO', 'MINIMAL');

-- Cliente: facturación, crédito, contenido, nota pendiente y marca para la imagen de cobro
ALTER TABLE "Cliente"
  ADD COLUMN "preferenciaFactura" "PreferenciaFactura" NOT NULL DEFAULT 'POR_CONFIRMAR',
  ADD COLUMN "diasCredito" INTEGER,
  ADD COLUMN "paquete" TEXT,
  ADD COLUMN "contenidoMensual" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "notaPendiente" TEXT,
  ADD COLUMN "notaResuelta" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "instagram" TEXT,
  ADD COLUMN "colorMarca1" TEXT,
  ADD COLUMN "colorMarca2" TEXT,
  ADD COLUMN "colorMarca3" TEXT,
  ADD COLUMN "estiloCobro" "EstiloCobro",
  ADD COLUMN "logo" TEXT;

-- Colaborador (tipo PROVEEDOR): NIT, retención ISR y tipo
ALTER TABLE "Colaborador"
  ADD COLUMN "nit" TEXT,
  ADD COLUMN "retieneIsr" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "tipoProveedor" TEXT;
