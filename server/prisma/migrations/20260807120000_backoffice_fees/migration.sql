-- Fase 2D (TORO Backoffice): fees recurrentes. Solo aditiva.
ALTER TABLE "Proyecto" ADD COLUMN "proximoCobro" TIMESTAMP(3);
ALTER TABLE "Proyecto" ADD COLUMN "esReembolso" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Proyecto" ADD COLUMN "clickupId" TEXT;
ALTER TABLE "Proyecto" ADD COLUMN "horas" DECIMAL(8,2);
