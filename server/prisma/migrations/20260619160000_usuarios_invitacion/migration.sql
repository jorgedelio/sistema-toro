-- AlterTable
ALTER TABLE "Usuario"
  ADD COLUMN "estado" TEXT NOT NULL DEFAULT 'activo',
  ADD COLUMN "invitacionToken" TEXT,
  ADD COLUMN "invitacionExpira" TIMESTAMP(3),
  ADD COLUMN "eliminado" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "fechaEliminacion" TIMESTAMP(3),
  ADD COLUMN "eliminadoPor" TEXT;
