-- This is an empty migration.
ALTER TABLE "product"
  DROP CONSTRAINT IF EXISTS "product_min_age_check",
  DROP CONSTRAINT IF EXISTS "product_price_check",
  ADD CONSTRAINT "product_min_age_check" CHECK ("min_age" >= 0 AND "min_age" <= 21),
  ADD CONSTRAINT "product_price_check" CHECK ("price" >= 0);

ALTER TABLE "stock"
  DROP CONSTRAINT IF EXISTS "stock_quantity_check",
  ADD CONSTRAINT "stock_quantity_check" CHECK ("quantity" >= 0);

ALTER TABLE "supply_order"
  DROP CONSTRAINT IF EXISTS "supply_order_quantity_check",
  ADD CONSTRAINT "supply_order_quantity_check" CHECK ("quantity" > 0);