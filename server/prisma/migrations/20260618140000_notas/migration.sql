-- Notas/comentarios internos sobre entidades (proyecto, cliente, factura, cotización).
CREATE TABLE "Nota" (
  "id" SERIAL PRIMARY KEY,
  "contenido" TEXT NOT NULL,
  "autorId" INTEGER,
  "autorNombre" TEXT NOT NULL,
  "entidadTipo" TEXT NOT NULL,
  "entidadId" INTEGER NOT NULL,
  "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "editadoEn" TIMESTAMP(3),
  "eliminado" BOOLEAN NOT NULL DEFAULT false,
  "fijada" BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX "Nota_entidadTipo_entidadId_idx" ON "Nota"("entidadTipo", "entidadId");
ALTER TABLE "Nota" ADD CONSTRAINT "Nota_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
