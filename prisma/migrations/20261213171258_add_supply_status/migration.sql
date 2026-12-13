-- CreateEnum
CREATE TYPE "supply_status" AS ENUM ('pending', 'delivered', 'cancelled');

-- AlterTable
ALTER TABLE "supply_order" ADD COLUMN     "status" "supply_status" NOT NULL DEFAULT 'pending';
