-- AlterTable
ALTER TABLE "Cotizacion" ADD COLUMN     "descripcion" TEXT,
ADD COLUMN     "incluye" TEXT,
ADD COLUMN     "noIncluye" TEXT,
ADD COLUMN     "plantillaId" INTEGER,
ADD COLUMN     "proyectoNombre" TEXT;

-- CreateTable
CREATE TABLE "PlantillaCotizacion" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "empresaEmisoraId" INTEGER,
    "colorPrimario" TEXT NOT NULL DEFAULT '#ff6410',
    "colorSecundario" TEXT NOT NULL DEFAULT '#000000',
    "colorAcento" TEXT NOT NULL DEFAULT '#22c55e',
    "logoUrl" TEXT,
    "textoTerminos" TEXT,
    "bancoNombre" TEXT,
    "bancoCuentaNombre" TEXT,
    "bancoCuentaNumero" TEXT,
    "bancoMoneda" TEXT,
    "contactoTelefono" TEXT,
    "contactoEmail" TEXT,
    "contactoWeb" TEXT,
    "porDefecto" BOOLEAN NOT NULL DEFAULT false,
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlantillaCotizacion_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "Cotizacion" ADD CONSTRAINT "Cotizacion_plantillaId_fkey" FOREIGN KEY ("plantillaId") REFERENCES "PlantillaCotizacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlantillaCotizacion" ADD CONSTRAINT "PlantillaCotizacion_empresaEmisoraId_fkey" FOREIGN KEY ("empresaEmisoraId") REFERENCES "Empresa"("id") ON DELETE SET NULL ON UPDATE CASCADE;
