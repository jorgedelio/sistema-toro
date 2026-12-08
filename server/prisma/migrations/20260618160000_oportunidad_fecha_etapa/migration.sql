-- Marca de tiempo de cuándo la oportunidad entró a su etapa actual ("X días aquí").
ALTER TABLE "Oportunidad" ADD COLUMN "fechaEtapa" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "Oportunidad" SET "fechaEtapa" = "fechaCreacion";
