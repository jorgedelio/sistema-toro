-- AlterTable
ALTER TABLE "Cliente" ADD COLUMN     "eliminado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "eliminadoPor" TEXT,
ADD COLUMN     "fechaEliminacion" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Colaborador" ADD COLUMN     "eliminado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "eliminadoPor" TEXT,
ADD COLUMN     "fechaEliminacion" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Costo" ADD COLUMN     "eliminado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "eliminadoPor" TEXT,
ADD COLUMN     "fechaEliminacion" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Cotizacion" ADD COLUMN     "eliminado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "eliminadoPor" TEXT,
ADD COLUMN     "fechaEliminacion" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "CuotaPago" ADD COLUMN     "eliminado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "eliminadoPor" TEXT,
ADD COLUMN     "fechaEliminacion" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Empresa" ADD COLUMN     "eliminado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "eliminadoPor" TEXT,
ADD COLUMN     "fechaEliminacion" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Oportunidad" ADD COLUMN     "eliminado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "eliminadoPor" TEXT,
ADD COLUMN     "fechaEliminacion" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Proyecto" ADD COLUMN     "eliminado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "eliminadoPor" TEXT,
ADD COLUMN     "fechaEliminacion" TIMESTAMP(3);
