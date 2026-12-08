-- CreateTable
CREATE TABLE "Contacto" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "correo" TEXT,
    "telefono" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'Nuevo',
    "empresaId" INTEGER,
    "notas" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eliminado" BOOLEAN NOT NULL DEFAULT false,
    "fechaEliminacion" TIMESTAMP(3),

    CONSTRAINT "Contacto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactoOportunidad" (
    "id" TEXT NOT NULL,
    "contactoId" TEXT NOT NULL,
    "oportunidadId" INTEGER NOT NULL,

    CONSTRAINT "ContactoOportunidad_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Contacto_empresaId_idx" ON "Contacto"("empresaId");
CREATE INDEX "ContactoOportunidad_oportunidadId_idx" ON "ContactoOportunidad"("oportunidadId");
CREATE UNIQUE INDEX "ContactoOportunidad_contactoId_oportunidadId_key" ON "ContactoOportunidad"("contactoId", "oportunidadId");

-- AddForeignKey
ALTER TABLE "Contacto" ADD CONSTRAINT "Contacto_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ContactoOportunidad" ADD CONSTRAINT "ContactoOportunidad_contactoId_fkey" FOREIGN KEY ("contactoId") REFERENCES "Contacto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContactoOportunidad" ADD CONSTRAINT "ContactoOportunidad_oportunidadId_fkey" FOREIGN KEY ("oportunidadId") REFERENCES "Oportunidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;
