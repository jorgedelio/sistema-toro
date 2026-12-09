-- Empresa única: solo datos, sin cambios de schema.
-- Asigna la empresa única (la activa de id más bajo) a TODOS los usuarios.
-- Con eso la capa de permisos por empresa (row-level) queda inerte: cada
-- usuario tiene todas las empresas → empresaIds null → sin filtro. Antes, un
-- no-admin sin asignación no veía ningún dato.
-- Idempotente: restaura asignaciones soft-borradas y no duplica (@@unique).

UPDATE "UsuarioEmpresa" ue
SET "eliminado" = false, "fechaEliminacion" = NULL, "eliminadoPor" = NULL
WHERE ue."eliminado" = true
  AND ue."empresaId" = (SELECT "id" FROM "Empresa" WHERE "eliminado" = false ORDER BY "id" LIMIT 1);

INSERT INTO "UsuarioEmpresa" ("id", "usuarioId", "empresaId", "eliminado")
SELECT 'ue_' || md5(random()::text || u."id"::text || clock_timestamp()::text), u."id", e."id", false
FROM "Usuario" u
CROSS JOIN (SELECT "id" FROM "Empresa" WHERE "eliminado" = false ORDER BY "id" LIMIT 1) e
WHERE NOT EXISTS (
  SELECT 1 FROM "UsuarioEmpresa" ue WHERE ue."usuarioId" = u."id" AND ue."empresaId" = e."id"
);
