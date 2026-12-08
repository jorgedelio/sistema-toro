-- CreateTable
CREATE TABLE "Pauta" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "mes" INTEGER NOT NULL,
    "anio" INTEGER NOT NULL,
    "leads" INTEGER NOT NULL DEFAULT 0,
    "pedidos" INTEGER NOT NULL DEFAULT 0,
    "ventas" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "meta" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "moneda" TEXT NOT NULL DEFAULT 'GTQ',
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,
    "eliminado" BOOLEAN NOT NULL DEFAULT false,
    "fechaEliminacion" TIMESTAMP(3),
    "eliminadoPor" TEXT,

    CONSTRAINT "Pauta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Campania" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "pautaId" INTEGER NOT NULL,
    "presupuesto" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "moneda" TEXT NOT NULL DEFAULT 'GTQ',
    "leads" INTEGER NOT NULL DEFAULT 0,
    "fechaInicio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaFin" TIMESTAMP(3),
    "estado" TEXT NOT NULL DEFAULT 'ACTIVA',
    "eliminado" BOOLEAN NOT NULL DEFAULT false,
    "fechaEliminacion" TIMESTAMP(3),
    "eliminadoPor" TEXT,

    CONSTRAINT "Campania_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CostoCampania" (
    "id" SERIAL NOT NULL,
    "campaniaId" INTEGER NOT NULL,
    "descripcion" TEXT NOT NULL,
    "tipo" TEXT,
    "monto" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "moneda" TEXT NOT NULL DEFAULT 'GTQ',
    "periodicidad" TEXT NOT NULL DEFAULT 'Única',

    CONSTRAINT "CostoCampania_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "Pauta" ADD CONSTRAINT "Pauta_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Campania" ADD CONSTRAINT "Campania_pautaId_fkey" FOREIGN KEY ("pautaId") REFERENCES "Pauta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CostoCampania" ADD CONSTRAINT "CostoCampania_campaniaId_fkey" FOREIGN KEY ("campaniaId") REFERENCES "Campania"("id") ON DELETE CASCADE ON UPDATE CASCADE;
