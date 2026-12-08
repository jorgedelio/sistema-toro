-- AlterTable
ALTER TABLE "CuotaPago" ADD COLUMN     "archivoComprobante" TEXT,
ADD COLUMN     "archivoFactura" TEXT,
ADD COLUMN     "fechaEnvio" TIMESTAMP(3);
