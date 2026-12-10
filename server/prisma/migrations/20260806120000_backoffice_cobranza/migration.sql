-- TORO Backoffice, Fase 2B: mensajes preparados (secuencia de cobranza,
-- recordatorios manuales y estados de cuenta). Solo aditiva.
-- Las etapas de la secuencia viven en el ledger AutomatizacionEjecucion
-- (reglaKey 'recordatorio-cobro', periodo 'etapa:<n>'): no hace falta columna.

CREATE TABLE "MensajePreparado" (
    "id" SERIAL NOT NULL,
    "tipo" TEXT NOT NULL,
    "entidadTipo" TEXT NOT NULL,
    "entidadId" INTEGER NOT NULL,
    "clienteId" INTEGER,
    "para" TEXT NOT NULL,
    "canal" TEXT NOT NULL,
    "etapa" TEXT,
    "texto" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadoPor" TEXT NOT NULL,
    "enviadoEn" TIMESTAMP(3),
    "enviadoPor" TEXT,
    "eliminado" BOOLEAN NOT NULL DEFAULT false,
    "fechaEliminacion" TIMESTAMP(3),
    "eliminadoPor" TEXT,

    CONSTRAINT "MensajePreparado_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MensajePreparado_entidadTipo_entidadId_idx" ON "MensajePreparado"("entidadTipo", "entidadId");
CREATE INDEX "MensajePreparado_clienteId_idx" ON "MensajePreparado"("clienteId");

ALTER TABLE "MensajePreparado" ADD CONSTRAINT "MensajePreparado_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE SET NULL ON UPDATE CASCADE;
