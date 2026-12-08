-- AlterTable
ALTER TABLE "Costo" ADD COLUMN     "pautaId" INTEGER;

-- AddForeignKey
ALTER TABLE "Costo" ADD CONSTRAINT "Costo_pautaId_fkey" FOREIGN KEY ("pautaId") REFERENCES "Pauta"("id") ON DELETE SET NULL ON UPDATE CASCADE;
