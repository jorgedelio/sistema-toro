-- Acciones rápidas desde el Pipeline: descripción/archivos en Oportunidad + actividades.
ALTER TABLE "Oportunidad" ADD COLUMN "descripcion" TEXT;
ALTER TABLE "Oportunidad" ADD COLUMN "archivos" JSONB NOT NULL DEFAULT '[]';

CREATE TABLE "ActividadOportunidad" (
  "id" SERIAL PRIMARY KEY,
  "oportunidadId" INTEGER NOT NULL,
  "tipo" TEXT NOT NULL,
  "descripcion" TEXT NOT NULL,
  "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "autorId" INTEGER,
  "autorNombre" TEXT NOT NULL,
  "eliminado" BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX "ActividadOportunidad_oportunidadId_idx" ON "ActividadOportunidad"("oportunidadId");
ALTER TABLE "ActividadOportunidad" ADD CONSTRAINT "ActividadOportunidad_oportunidadId_fkey" FOREIGN KEY ("oportunidadId") REFERENCES "Oportunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;
