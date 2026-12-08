-- Módulo de automatizaciones: estado runtime de reglas + ledger de ejecuciones.

-- CreateTable
CREATE TABLE "Automatizacion" (
    "id" TEXT NOT NULL,
    "reglaKey" TEXT NOT NULL,
    "empresaId" INTEGER,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "config" JSONB,
    "eliminado" BOOLEAN NOT NULL DEFAULT false,
    "fechaEliminacion" TIMESTAMP(3),
    "eliminadoPor" TEXT,

    CONSTRAINT "Automatizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable (ledger inmutable, append-only: SIN soft delete a propósito)
CREATE TABLE "AutomatizacionEjecucion" (
    "id" TEXT NOT NULL,
    "reglaKey" TEXT NOT NULL,
    "entidadId" TEXT NOT NULL,
    "periodo" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomatizacionEjecucion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Automatizacion_reglaKey_empresaId_key" ON "Automatizacion"("reglaKey", "empresaId");
CREATE UNIQUE INDEX "AutomatizacionEjecucion_reglaKey_entidadId_periodo_key" ON "AutomatizacionEjecucion"("reglaKey", "entidadId", "periodo");
CREATE INDEX "AutomatizacionEjecucion_createdAt_idx" ON "AutomatizacionEjecucion"("createdAt");

-- Seed: una fila activa=true por cada regla existente (default-active de todos modos,
-- pero la fila explícita hace visible el estado en la UI y permite togglear).
INSERT INTO "Automatizacion" ("id", "reglaKey", "empresaId", "activa") VALUES
  ('seed_recordatorio-cotizacion',          'recordatorio-cotizacion',          NULL, true),
  ('seed_programar-recordatorio-cotizacion','programar-recordatorio-cotizacion',NULL, true),
  ('seed_fin-proyecto',                     'fin-proyecto',                     NULL, true),
  ('seed_caja-umbral',                      'caja-umbral',                      NULL, true),
  ('seed_factura-vencida',                  'factura-vencida',                  NULL, true),
  ('seed_recurrente-cero',                  'recurrente-cero',                  NULL, true),
  ('seed_clientes-dormidos',                'clientes-dormidos',                NULL, true),
  ('seed_factura-pagada',                   'factura-pagada',                   NULL, true),
  ('seed_proyecto-creado',                  'proyecto-creado',                  NULL, true),
  ('seed_resumen-semanal',                  'resumen-semanal',                  NULL, true),
  ('seed_backup-diario',                    'backup-diario',                    NULL, true),
  ('seed_cuotas-recurrentes',               'cuotas-recurrentes',               NULL, true),
  ('seed_limpiar-logs',                     'limpiar-logs',                     NULL, true);

-- Backfill del ledger desde los flags ad-hoc existentes, para que el primer
-- barrido idempotente NO re-dispare emails ya enviados históricamente.
-- (Los flags avisoVencidaEnviado / avisoSeguimiento quedan congelados; TODO drop futuro.)
INSERT INTO "AutomatizacionEjecucion" ("id", "reglaKey", "entidadId", "periodo", "status")
SELECT gen_random_uuid()::text, 'factura-vencida', "id"::text, 'unico', 'SUCCESS'
FROM "CuotaPago" WHERE "avisoVencidaEnviado" = true;

INSERT INTO "AutomatizacionEjecucion" ("id", "reglaKey", "entidadId", "periodo", "status")
SELECT gen_random_uuid()::text, 'recordatorio-cotizacion', "id"::text, '5', 'SUCCESS'
FROM "Cotizacion" WHERE "avisoSeguimiento" >= 5;

INSERT INTO "AutomatizacionEjecucion" ("id", "reglaKey", "entidadId", "periodo", "status")
SELECT gen_random_uuid()::text, 'recordatorio-cotizacion', "id"::text, '10', 'SUCCESS'
FROM "Cotizacion" WHERE "avisoSeguimiento" >= 10;
