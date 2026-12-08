-- Base de Sistema Toro (no toca ninguna migración heredada de Delio).

-- 1) Columna sobrante por el bug de orden de migraciones: en una base nueva,
--    20260617170628_pauta_quitar_precios_con_iva corre ANTES que
--    20260617224633_pauta_precios_con_iva (que crea la columna), así que la
--    columna queda viva. El schema no la tiene: se quita acá. IF EXISTS la hace
--    inocua en bases donde el orden fue el correcto.
--    Bootstrap de una base nueva (una sola vez, antes del primer migrate deploy):
--      npx prisma migrate resolve --applied 20260617170628_pauta_quitar_precios_con_iva
ALTER TABLE "Pauta" DROP COLUMN IF EXISTS "preciosConIva";

-- 2) Defaults de marca Toro en cotizaciones y plantillas (antes 'delio' / naranja Delio).
ALTER TABLE "Cotizacion" ALTER COLUMN "plantilla" SET DEFAULT 'toro';
ALTER TABLE "PlantillaCotizacion" ALTER COLUMN "colorPrimario" SET DEFAULT '#C84D19';
ALTER TABLE "PlantillaCotizacion" ALTER COLUMN "colorPrimario2" SET DEFAULT '#500711';
