-- AlterEnum
ALTER TYPE "supply_status" ADD VALUE 'delivering';

-- AlterTable
ALTER TABLE "supply_order" ADD COLUMN     "source_location_id" INTEGER,
ALTER COLUMN "supplier_id" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "supply_order" ADD CONSTRAINT "supply_order_source_location_id_fkey" FOREIGN KEY ("source_location_id") REFERENCES "location"("location_id") ON DELETE NO ACTION ON UPDATE NO ACTION;
