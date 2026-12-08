-- Permisos granulares: asignación usuario→empresa (row-level) + eje de
-- restricción financiera y overrides reservados en Usuario.

-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN "restriccionFinanciera" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Usuario" ADD COLUMN "permisosOverride" JSONB;

-- CreateTable
CREATE TABLE "UsuarioEmpresa" (
    "id" TEXT NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "eliminado" BOOLEAN NOT NULL DEFAULT false,
    "fechaEliminacion" TIMESTAMP(3),
    "eliminadoPor" TEXT,

    CONSTRAINT "UsuarioEmpresa_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UsuarioEmpresa_usuarioId_empresaId_key" ON "UsuarioEmpresa"("usuarioId", "empresaId");
CREATE INDEX "UsuarioEmpresa_usuarioId_idx" ON "UsuarioEmpresa"("usuarioId");

-- AddForeignKey
ALTER TABLE "UsuarioEmpresa" ADD CONSTRAINT "UsuarioEmpresa_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UsuarioEmpresa" ADD CONSTRAINT "UsuarioEmpresa_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed anti-lockout / paridad: TODOS los usuarios existentes quedan asignados a
-- TODAS las empresas. Encender el flag no recorta acceso a nadie hasta que el
-- administrador lo ajuste explícitamente.
INSERT INTO "UsuarioEmpresa" ("id", "usuarioId", "empresaId")
SELECT gen_random_uuid()::text, u."id", e."id"
FROM "Usuario" u CROSS JOIN "Empresa" e
WHERE u."eliminado" = false AND e."eliminado" = false;
