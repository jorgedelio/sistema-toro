-- CreateTable
CREATE TABLE "LogActividad" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER,
    "usuarioNombre" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "entidadTipo" TEXT NOT NULL,
    "entidadId" INTEGER,
    "entidadNombre" TEXT,
    "valorAntes" JSONB,
    "valorDespues" JSONB,
    "ip" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LogActividad_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LogActividad_entidadTipo_entidadId_idx" ON "LogActividad"("entidadTipo", "entidadId");
CREATE INDEX "LogActividad_usuarioId_idx" ON "LogActividad"("usuarioId");
CREATE INDEX "LogActividad_creadoEn_idx" ON "LogActividad"("creadoEn");

-- AddForeignKey
ALTER TABLE "LogActividad" ADD CONSTRAINT "LogActividad_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
