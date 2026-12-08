-- AlterTable
ALTER TABLE "PlantillaCotizacion" ADD COLUMN     "colorAcento2" TEXT NOT NULL DEFAULT '#15803d',
ADD COLUMN     "colorPrimario2" TEXT NOT NULL DEFAULT '#c2410c',
ADD COLUMN     "colorSecundario2" TEXT NOT NULL DEFAULT '#0a0a0a',
ALTER COLUMN "colorSecundario" SET DEFAULT '#1f2937';
