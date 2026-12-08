-- Contraparte de 20260617170627_pauta_precios_con_iva_bootstrap: en bases que ya estaban
-- al día (arrancadas con el `migrate resolve` manual), esa migración se aplica fuera de
-- orden y vuelve a crear "preciosConIva". Esta la quita de nuevo. En una base nueva es
-- un no-op (la columna ya la borró 20260801120000_toro_base).
ALTER TABLE "Pauta" DROP COLUMN IF EXISTS "preciosConIva";
