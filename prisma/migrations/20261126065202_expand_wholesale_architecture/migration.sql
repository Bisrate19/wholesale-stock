
/*
  Existing database data:
  - Existing Product records must be preserved.
  - StockMovement currently contains 0 records.
  - TRANSFER can be removed because StockMovement is empty.
  - Product.updatedAt is populated from createdAt before becoming NOT NULL.
*/

-- CreateEnum

CREATE TYPE "UserRole" AS ENUM ('OWNER', 'ADMIN', 'ENCODER');

CREATE TYPE "RecordStatus" AS ENUM ('DRAFT', 'CONFIRMED', 'CANCELLED');

CREATE TYPE "WineSessionStatus" AS ENUM ('DRAFT', 'LOADED', 'CLOSED');

CREATE TYPE "VehicleStatus" AS ENUM ('ACTIVE', 'INACTIVE');


-- AlterEnum

BEGIN;

CREATE TYPE "MovementType_new" AS ENUM (
    'RECEIVE',
    'DISPATCH',
    'VEHICLE_LOAD',
    'VEHICLE_RETURN',
    'WINE_SALE',
    'ADJUSTMENT'
);

ALTER TABLE "StockMovement"
ALTER COLUMN "type" TYPE "MovementType_new"
USING ("type"::text::"MovementType_new");

ALTER TYPE "MovementType" RENAME TO "MovementType_old";

ALTER TYPE "MovementType_new" RENAME TO "MovementType";

DROP TYPE "public"."MovementType_old";

COMMIT;


-- AlterTable: Location

ALTER TABLE "Location"
ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;


-- AlterTable: Product

ALTER TABLE "Product"
ADD COLUMN "isWine" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "lowStockThreshold" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "sellingPrice" DECIMAL(12,2),
ADD COLUMN "updatedAt" TIMESTAMP(3);

-- Populate updatedAt for existing products

UPDATE "Product"
SET "updatedAt" = COALESCE("createdAt", CURRENT_TIMESTAMP);

-- Make updatedAt required

ALTER TABLE "Product"
ALTER COLUMN "updatedAt" SET NOT NULL;


-- AlterTable: StockMovement

ALTER TABLE "StockMovement"
ADD COLUMN "createdById" TEXT NOT NULL,
ADD COLUMN "dispatchId" TEXT,
ADD COLUMN "receivingId" TEXT,
ADD COLUMN "wineSessionId" TEXT;


-- CreateTable: User

CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);


-- CreateTable: Receiving

CREATE TABLE "Receiving" (
    "id" TEXT NOT NULL,
    "referenceNo" TEXT NOT NULL,
    "supplierName" TEXT,
    "note" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'DRAFT',
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "confirmedById" TEXT,

    CONSTRAINT "Receiving_pkey" PRIMARY KEY ("id")
);


-- CreateTable: ReceivingItem

CREATE TABLE "ReceivingItem" (
    "id" TEXT NOT NULL,
    "receivingId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "ReceivingItem_pkey" PRIMARY KEY ("id")
);


-- CreateTable: Dispatch

CREATE TABLE "Dispatch" (
    "id" TEXT NOT NULL,
    "referenceNo" TEXT NOT NULL,
    "customerName" TEXT,
    "note" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'DRAFT',
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "confirmedById" TEXT,

    CONSTRAINT "Dispatch_pkey" PRIMARY KEY ("id")
);


-- CreateTable: DispatchItem

CREATE TABLE "DispatchItem" (
    "id" TEXT NOT NULL,
    "dispatchId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "DispatchItem_pkey" PRIMARY KEY ("id")
);


-- CreateTable: Vehicle

CREATE TABLE "Vehicle" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "plateNumber" TEXT,
    "status" "VehicleStatus" NOT NULL DEFAULT 'ACTIVE',
    "locationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);


-- CreateTable: VehicleLoadStandard

CREATE TABLE "VehicleLoadStandard" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleLoadStandard_pkey" PRIMARY KEY ("id")
);


-- CreateTable: WineSession

CREATE TABLE "WineSession" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "businessDate" DATE NOT NULL,
    "status" "WineSessionStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "loadedAt" TIMESTAMP(3),
    "returnedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "closedById" TEXT,

    CONSTRAINT "WineSession_pkey" PRIMARY KEY ("id")
);


-- CreateTable: WineSessionItem

CREATE TABLE "WineSessionItem" (
    "id" TEXT NOT NULL,
    "wineSessionId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "standardQuantity" INTEGER NOT NULL,
    "loadedQuantity" INTEGER NOT NULL,
    "returnedQuantity" INTEGER NOT NULL DEFAULT 0,
    "unitPriceSnapshot" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "WineSessionItem_pkey" PRIMARY KEY ("id")
);


-- CreateTable: ProductPriceHistory

CREATE TABLE "ProductPriceHistory" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "oldPrice" DECIMAL(12,2),
    "newPrice" DECIMAL(12,2) NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changedById" TEXT NOT NULL,
    "note" TEXT,

    CONSTRAINT "ProductPriceHistory_pkey" PRIMARY KEY ("id")
);


-- CreateTable: ActivityLog

CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);


-- CreateIndex

CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

CREATE UNIQUE INDEX "Receiving_referenceNo_key" ON "Receiving"("referenceNo");

CREATE INDEX "ReceivingItem_productId_idx" ON "ReceivingItem"("productId");

CREATE UNIQUE INDEX "ReceivingItem_receivingId_productId_key"
ON "ReceivingItem"("receivingId", "productId");

CREATE UNIQUE INDEX "Dispatch_referenceNo_key" ON "Dispatch"("referenceNo");

CREATE INDEX "DispatchItem_productId_idx" ON "DispatchItem"("productId");

CREATE UNIQUE INDEX "DispatchItem_dispatchId_productId_key"
ON "DispatchItem"("dispatchId", "productId");

CREATE UNIQUE INDEX "Vehicle_name_key" ON "Vehicle"("name");

CREATE UNIQUE INDEX "Vehicle_plateNumber_key" ON "Vehicle"("plateNumber");

CREATE UNIQUE INDEX "Vehicle_locationId_key" ON "Vehicle"("locationId");

CREATE INDEX "VehicleLoadStandard_productId_idx"
ON "VehicleLoadStandard"("productId");

CREATE UNIQUE INDEX "VehicleLoadStandard_vehicleId_productId_key"
ON "VehicleLoadStandard"("vehicleId", "productId");

CREATE INDEX "WineSession_businessDate_idx" ON "WineSession"("businessDate");

CREATE INDEX "WineSession_status_idx" ON "WineSession"("status");

CREATE UNIQUE INDEX "WineSession_vehicleId_businessDate_key"
ON "WineSession"("vehicleId", "businessDate");

CREATE INDEX "WineSessionItem_productId_idx"
ON "WineSessionItem"("productId");

CREATE UNIQUE INDEX "WineSessionItem_wineSessionId_productId_key"
ON "WineSessionItem"("wineSessionId", "productId");

CREATE INDEX "ProductPriceHistory_productId_changedAt_idx"
ON "ProductPriceHistory"("productId", "changedAt");

CREATE INDEX "ActivityLog_userId_createdAt_idx"
ON "ActivityLog"("userId", "createdAt");

CREATE INDEX "ActivityLog_entityType_entityId_idx"
ON "ActivityLog"("entityType", "entityId");

CREATE INDEX "Product_categoryId_idx" ON "Product"("categoryId");

CREATE INDEX "Product_active_idx" ON "Product"("active");

CREATE INDEX "Product_isWine_idx" ON "Product"("isWine");

CREATE INDEX "StockLevel_locationId_idx" ON "StockLevel"("locationId");

CREATE INDEX "StockMovement_fromLocationId_idx"
ON "StockMovement"("fromLocationId");

CREATE INDEX "StockMovement_toLocationId_idx"
ON "StockMovement"("toLocationId");

CREATE INDEX "StockMovement_createdById_idx"
ON "StockMovement"("createdById");


-- AddForeignKey: StockMovement

ALTER TABLE "StockMovement"
ADD CONSTRAINT "StockMovement_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockMovement"
ADD CONSTRAINT "StockMovement_receivingId_fkey"
FOREIGN KEY ("receivingId") REFERENCES "Receiving"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "StockMovement"
ADD CONSTRAINT "StockMovement_dispatchId_fkey"
FOREIGN KEY ("dispatchId") REFERENCES "Dispatch"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "StockMovement"
ADD CONSTRAINT "StockMovement_wineSessionId_fkey"
FOREIGN KEY ("wineSessionId") REFERENCES "WineSession"("id")
ON DELETE SET NULL ON UPDATE CASCADE;


-- AddForeignKey: Receiving

ALTER TABLE "Receiving"
ADD CONSTRAINT "Receiving_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Receiving"
ADD CONSTRAINT "Receiving_confirmedById_fkey"
FOREIGN KEY ("confirmedById") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;


-- AddForeignKey: ReceivingItem

ALTER TABLE "ReceivingItem"
ADD CONSTRAINT "ReceivingItem_receivingId_fkey"
FOREIGN KEY ("receivingId") REFERENCES "Receiving"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReceivingItem"
ADD CONSTRAINT "ReceivingItem_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey: Dispatch

ALTER TABLE "Dispatch"
ADD CONSTRAINT "Dispatch_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Dispatch"
ADD CONSTRAINT "Dispatch_confirmedById_fkey"
FOREIGN KEY ("confirmedById") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;


-- AddForeignKey: DispatchItem

ALTER TABLE "DispatchItem"
ADD CONSTRAINT "DispatchItem_dispatchId_fkey"
FOREIGN KEY ("dispatchId") REFERENCES "Dispatch"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DispatchItem"
ADD CONSTRAINT "DispatchItem_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey: Vehicle

ALTER TABLE "Vehicle"
ADD CONSTRAINT "Vehicle_locationId_fkey"
FOREIGN KEY ("locationId") REFERENCES "Location"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey: VehicleLoadStandard

ALTER TABLE "VehicleLoadStandard"
ADD CONSTRAINT "VehicleLoadStandard_vehicleId_fkey"
FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "VehicleLoadStandard"
ADD CONSTRAINT "VehicleLoadStandard_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey: WineSession

ALTER TABLE "WineSession"
ADD CONSTRAINT "WineSession_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WineSession"
ADD CONSTRAINT "WineSession_closedById_fkey"
FOREIGN KEY ("closedById") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "WineSession"
ADD CONSTRAINT "WineSession_vehicleId_fkey"
FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey: WineSessionItem

ALTER TABLE "WineSessionItem"
ADD CONSTRAINT "WineSessionItem_wineSessionId_fkey"
FOREIGN KEY ("wineSessionId") REFERENCES "WineSession"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WineSessionItem"
ADD CONSTRAINT "WineSessionItem_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey: ProductPriceHistory

ALTER TABLE "ProductPriceHistory"
ADD CONSTRAINT "ProductPriceHistory_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ProductPriceHistory"
ADD CONSTRAINT "ProductPriceHistory_changedById_fkey"
FOREIGN KEY ("changedById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey: ActivityLog

ALTER TABLE "ActivityLog"
ADD CONSTRAINT "ActivityLog_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;



