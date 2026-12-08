-- CreateTable
CREATE TABLE "Alerta" (
    "id" SERIAL NOT NULL,
    "clave" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "nivel" TEXT NOT NULL DEFAULT 'aviso',
    "mensaje" TEXT NOT NULL,
    "proyectoId" INTEGER,
    "clienteId" INTEGER,
    "oportunidadId" INTEGER,
    "empresaId" INTEGER,
    "leida" BOOLEAN NOT NULL DEFAULT false,
    "fechaCreacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizada" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Alerta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Alerta_clave_key" ON "Alerta"("clave");
