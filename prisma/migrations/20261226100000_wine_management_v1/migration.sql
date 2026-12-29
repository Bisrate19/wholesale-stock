
BEGIN;

-- CreateEnum
CREATE TYPE "WineTripStatus" AS ENUM ('LOADED', 'OUT', 'RETURNED_COUNTED', 'AWAITING_OWNER_REVIEW', 'REVIEWED');

-- CreateEnum
CREATE TYPE "VehicleEmployeeRole" AS ENUM ('DRIVER', 'SALESPERSON');

-- CreateEnum
CREATE TYPE "WinePriceType" AS ENUM ('WINE', 'BOTTLE', 'CRATE');

-- CreateEnum
CREATE TYPE "WineDiscrepancyType" AS ENUM ('DAMAGED_BOTTLES', 'MISSING_BOTTLES', 'MISSING_CRATES', 'COUNTING_ERROR', 'OTHER');

-- CreateEnum
CREATE TYPE "WineDriverChargeType" AS ENUM ('CASH_SHORTAGE', 'DAMAGED_BOTTLES', 'MISSING_BOTTLES', 'MISSING_CRATES');

-- CreateEnum
CREATE TYPE "WineDriverAdjustmentType" AS ENUM ('DEDUCTION', 'SALARY_ADDITION');

-- CreateEnum
CREATE TYPE "WineReopenStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "bottlePrice" DECIMAL(12,2),
ADD COLUMN "cratePrice" DECIMAL(12,2),
ADD COLUMN "wineSellingPrice" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "StockMovement" ADD COLUMN "wineTripId" TEXT,
ADD COLUMN "wineTripLoadId" TEXT;

-- AlterTable
-- Defensive guard: do not discard existing vehicle load standards.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "VehicleLoadStandard") THEN
    RAISE EXCEPTION
      'Migration stopped: VehicleLoadStandard contains rows. Convert them before dropping quantity.';
  END IF;
END $$;

ALTER TABLE "VehicleLoadStandard" DROP COLUMN "quantity",
ADD COLUMN "bottlesPerCrate" INTEGER NOT NULL,
ADD COLUMN "crates" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "looseBottles" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "VehicleEmployeeAssignment" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "businessDate" DATE NOT NULL,
    "driverUserId" TEXT NOT NULL,
    "salespersonUserId" TEXT NOT NULL,
    "assignedById" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "note" TEXT,
    "changedById" TEXT,

    CONSTRAINT "VehicleEmployeeAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleLoadStandardHistory" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "oldCrates" INTEGER,
    "oldLooseBottles" INTEGER,
    "oldBottlesPerCrate" INTEGER,
    "newCrates" INTEGER NOT NULL,
    "newLooseBottles" INTEGER NOT NULL,
    "newBottlesPerCrate" INTEGER NOT NULL,
    "changedById" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "VehicleLoadStandardHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WinePriceHistory" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "priceType" "WinePriceType" NOT NULL,
    "oldPrice" DECIMAL(12,2),
    "newPrice" DECIMAL(12,2) NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changedById" TEXT NOT NULL,
    "note" TEXT,

    CONSTRAINT "WinePriceHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineDailySession" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "businessDate" DATE NOT NULL,
    "assignmentId" TEXT,
    "driverUserId" TEXT,
    "salespersonUserId" TEXT,
    "driverNameSnapshot" TEXT,
    "salespersonNameSnapshot" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "reopenedAt" TIMESTAMP(3),

    CONSTRAINT "WineDailySession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineDailyOpeningItem" (
    "id" TEXT NOT NULL,
    "dailySessionId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "openingQuantity" INTEGER NOT NULL,
    "bottlesPerCrate" INTEGER NOT NULL,
    "winePriceSnapshot" DECIMAL(12,2) NOT NULL,
    "bottlePriceSnapshot" DECIMAL(12,2) NOT NULL,
    "cratePriceSnapshot" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "WineDailyOpeningItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineTrip" (
    "id" TEXT NOT NULL,
    "dailySessionId" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "tripNumber" INTEGER NOT NULL,
    "status" "WineTripStatus" NOT NULL DEFAULT 'LOADED',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "departedAt" TIMESTAMP(3),
    "returnedAt" TIMESTAMP(3),
    "countRecordedAt" TIMESTAMP(3),
    "countedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewNote" TEXT,
    "note" TEXT,

    CONSTRAINT "WineTrip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineTripItem" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "bottlesPerCrate" INTEGER NOT NULL,
    "standardCratesSnapshot" INTEGER NOT NULL DEFAULT 0,
    "standardLooseSnapshot" INTEGER NOT NULL DEFAULT 0,
    "openingQuantity" INTEGER NOT NULL DEFAULT 0,
    "loadedQuantity" INTEGER NOT NULL DEFAULT 0,
    "fullBottlesReturned" INTEGER NOT NULL DEFAULT 0,
    "emptyBottlesReturned" INTEGER NOT NULL DEFAULT 0,
    "damagedBottles" INTEGER NOT NULL DEFAULT 0,
    "missingBottles" INTEGER NOT NULL DEFAULT 0,
    "cratesLoaded" INTEGER NOT NULL DEFAULT 0,
    "cratesWithFullBottles" INTEGER NOT NULL DEFAULT 0,
    "cratesWithEmptyBottles" INTEGER NOT NULL DEFAULT 0,
    "emptyCratesReturned" INTEGER NOT NULL DEFAULT 0,
    "missingCrates" INTEGER NOT NULL DEFAULT 0,
    "winePriceSnapshot" DECIMAL(12,2) NOT NULL,
    "bottlePriceSnapshot" DECIMAL(12,2) NOT NULL,
    "cratePriceSnapshot" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "WineTripItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineTripLoad" (
    "id" TEXT NOT NULL,
    "referenceNo" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "loadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "WineTripLoad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineTripLoadItem" (
    "id" TEXT NOT NULL,
    "tripLoadId" TEXT NOT NULL,
    "wineTripItemId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "crates" INTEGER NOT NULL DEFAULT 0,
    "looseBottles" INTEGER NOT NULL DEFAULT 0,
    "quantity" INTEGER NOT NULL,
    "bottlesPerCrate" INTEGER NOT NULL,

    CONSTRAINT "WineTripLoadItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineTripStatusHistory" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "fromStatus" "WineTripStatus",
    "toStatus" "WineTripStatus" NOT NULL,
    "changedById" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "WineTripStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineDailyClosing" (
    "id" TEXT NOT NULL,
    "dailySessionId" TEXT NOT NULL,
    "closedById" TEXT NOT NULL,
    "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "WineDailyClosing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineDailyClosingItem" (
    "id" TEXT NOT NULL,
    "closingId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "bookQuantity" INTEGER NOT NULL,
    "physicalClosingQuantity" INTEGER NOT NULL,
    "bottlesPerCrate" INTEGER NOT NULL,

    CONSTRAINT "WineDailyClosingItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineCashEntry" (
    "id" TEXT NOT NULL,
    "dailySessionId" TEXT NOT NULL,
    "actualCashReceived" DECIMAL(12,2) NOT NULL,
    "enteredById" TEXT NOT NULL,
    "enteredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "WineCashEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineDiscrepancy" (
    "id" TEXT NOT NULL,
    "dailySessionId" TEXT NOT NULL,
    "tripId" TEXT,
    "productId" TEXT NOT NULL,
    "type" "WineDiscrepancyType" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "StockAdjustmentStatus" NOT NULL DEFAULT 'PENDING',
    "createdById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "stockAdjustmentId" TEXT,

    CONSTRAINT "WineDiscrepancy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineDriverCharge" (
    "id" TEXT NOT NULL,
    "driverUserId" TEXT NOT NULL,
    "productId" TEXT,
    "dailySessionId" TEXT NOT NULL,
    "type" "WineDriverChargeType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "quantity" INTEGER,
    "reason" TEXT NOT NULL,
    "cashEntryId" TEXT,
    "discrepancyId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WineDriverCharge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineDriverAdjustment" (
    "id" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "type" "WineDriverAdjustmentType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cashEntryId" TEXT,

    CONSTRAINT "WineDriverAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineDriverAdjustmentAllocation" (
    "id" TEXT NOT NULL,
    "adjustmentId" TEXT NOT NULL,
    "chargeId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WineDriverAdjustmentAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineDailyReopenRequest" (
    "id" TEXT NOT NULL,
    "dailySessionId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "status" "WineReopenStatus" NOT NULL DEFAULT 'REQUESTED',
    "reason" TEXT NOT NULL,
    "reviewNote" TEXT,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "WineDailyReopenRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VehicleEmployeeAssignment_vehicleId_businessDate_endedAt_idx" ON "VehicleEmployeeAssignment"("vehicleId", "businessDate", "endedAt");

-- CreateIndex
CREATE INDEX "VehicleEmployeeAssignment_driverUserId_businessDate_idx" ON "VehicleEmployeeAssignment"("driverUserId", "businessDate");

-- CreateIndex
CREATE INDEX "VehicleEmployeeAssignment_salespersonUserId_businessDate_idx" ON "VehicleEmployeeAssignment"("salespersonUserId", "businessDate");

-- CreateIndex
CREATE INDEX "VehicleEmployeeAssignment_assignedById_idx" ON "VehicleEmployeeAssignment"("assignedById");

-- CreateIndex
CREATE INDEX "VehicleLoadStandardHistory_vehicleId_productId_changedAt_idx" ON "VehicleLoadStandardHistory"("vehicleId", "productId", "changedAt");

-- CreateIndex
CREATE INDEX "VehicleLoadStandardHistory_changedById_idx" ON "VehicleLoadStandardHistory"("changedById");

-- CreateIndex
CREATE INDEX "WinePriceHistory_productId_priceType_changedAt_idx" ON "WinePriceHistory"("productId", "priceType", "changedAt");

-- CreateIndex
CREATE INDEX "WinePriceHistory_changedById_idx" ON "WinePriceHistory"("changedById");

-- CreateIndex
CREATE INDEX "WineDailySession_businessDate_idx" ON "WineDailySession"("businessDate");

-- CreateIndex
CREATE INDEX "WineDailySession_createdById_idx" ON "WineDailySession"("createdById");

-- CreateIndex
CREATE INDEX "WineDailySession_driverUserId_idx" ON "WineDailySession"("driverUserId");

-- CreateIndex
CREATE UNIQUE INDEX "WineDailySession_vehicleId_businessDate_key" ON "WineDailySession"("vehicleId", "businessDate");

-- CreateIndex
CREATE INDEX "WineDailyOpeningItem_productId_idx" ON "WineDailyOpeningItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "WineDailyOpeningItem_dailySessionId_productId_key" ON "WineDailyOpeningItem"("dailySessionId", "productId");

-- CreateIndex
CREATE INDEX "WineTrip_status_createdAt_idx" ON "WineTrip"("status", "createdAt");

-- CreateIndex
CREATE INDEX "WineTrip_countedById_idx" ON "WineTrip"("countedById");

-- CreateIndex
CREATE INDEX "WineTrip_reviewedById_idx" ON "WineTrip"("reviewedById");

-- CreateIndex
CREATE INDEX "WineTrip_assignmentId_idx" ON "WineTrip"("assignmentId");

-- CreateIndex
CREATE UNIQUE INDEX "WineTrip_dailySessionId_tripNumber_key" ON "WineTrip"("dailySessionId", "tripNumber");

-- CreateIndex
CREATE INDEX "WineTripItem_productId_idx" ON "WineTripItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "WineTripItem_tripId_productId_key" ON "WineTripItem"("tripId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "WineTripLoad_referenceNo_key" ON "WineTripLoad"("referenceNo");

-- CreateIndex
CREATE INDEX "WineTripLoad_tripId_loadedAt_idx" ON "WineTripLoad"("tripId", "loadedAt");

-- CreateIndex
CREATE INDEX "WineTripLoad_createdById_idx" ON "WineTripLoad"("createdById");

-- CreateIndex
CREATE INDEX "WineTripLoadItem_wineTripItemId_idx" ON "WineTripLoadItem"("wineTripItemId");

-- CreateIndex
CREATE INDEX "WineTripLoadItem_productId_idx" ON "WineTripLoadItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "WineTripLoadItem_tripLoadId_productId_key" ON "WineTripLoadItem"("tripLoadId", "productId");

-- CreateIndex
CREATE INDEX "WineTripStatusHistory_tripId_changedAt_idx" ON "WineTripStatusHistory"("tripId", "changedAt");

-- CreateIndex
CREATE INDEX "WineTripStatusHistory_changedById_idx" ON "WineTripStatusHistory"("changedById");

-- CreateIndex
CREATE INDEX "WineDailyClosing_dailySessionId_closedAt_idx" ON "WineDailyClosing"("dailySessionId", "closedAt");

-- CreateIndex
CREATE INDEX "WineDailyClosing_closedById_closedAt_idx" ON "WineDailyClosing"("closedById", "closedAt");

-- CreateIndex
CREATE INDEX "WineDailyClosingItem_productId_idx" ON "WineDailyClosingItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "WineDailyClosingItem_closingId_productId_key" ON "WineDailyClosingItem"("closingId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "WineCashEntry_dailySessionId_key" ON "WineCashEntry"("dailySessionId");

-- CreateIndex
CREATE INDEX "WineCashEntry_enteredById_enteredAt_idx" ON "WineCashEntry"("enteredById", "enteredAt");

-- CreateIndex
CREATE UNIQUE INDEX "WineDiscrepancy_stockAdjustmentId_key" ON "WineDiscrepancy"("stockAdjustmentId");

-- CreateIndex
CREATE INDEX "WineDiscrepancy_dailySessionId_status_idx" ON "WineDiscrepancy"("dailySessionId", "status");

-- CreateIndex
CREATE INDEX "WineDiscrepancy_productId_idx" ON "WineDiscrepancy"("productId");

-- CreateIndex
CREATE INDEX "WineDiscrepancy_createdById_idx" ON "WineDiscrepancy"("createdById");

-- CreateIndex
CREATE INDEX "WineDiscrepancy_tripId_idx" ON "WineDiscrepancy"("tripId");

-- CreateIndex
CREATE UNIQUE INDEX "WineDriverCharge_cashEntryId_key" ON "WineDriverCharge"("cashEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "WineDriverCharge_discrepancyId_key" ON "WineDriverCharge"("discrepancyId");

-- CreateIndex
CREATE INDEX "WineDriverCharge_driverUserId_createdAt_idx" ON "WineDriverCharge"("driverUserId", "createdAt");

-- CreateIndex
CREATE INDEX "WineDriverCharge_dailySessionId_idx" ON "WineDriverCharge"("dailySessionId");

-- CreateIndex
CREATE INDEX "WineDriverCharge_type_idx" ON "WineDriverCharge"("type");

-- CreateIndex
CREATE UNIQUE INDEX "WineDriverAdjustment_cashEntryId_key" ON "WineDriverAdjustment"("cashEntryId");

-- CreateIndex
CREATE INDEX "WineDriverAdjustment_driverId_createdAt_idx" ON "WineDriverAdjustment"("driverId", "createdAt");

-- CreateIndex
CREATE INDEX "WineDriverAdjustmentAllocation_chargeId_idx" ON "WineDriverAdjustmentAllocation"("chargeId");

-- CreateIndex
CREATE UNIQUE INDEX "WineDriverAdjustmentAllocation_adjustmentId_chargeId_key" ON "WineDriverAdjustmentAllocation"("adjustmentId", "chargeId");

-- CreateIndex
CREATE INDEX "WineDailyReopenRequest_dailySessionId_status_idx" ON "WineDailyReopenRequest"("dailySessionId", "status");

-- CreateIndex
CREATE INDEX "WineDailyReopenRequest_requestedById_requestedAt_idx" ON "WineDailyReopenRequest"("requestedById", "requestedAt");

-- CreateIndex
CREATE INDEX "StockMovement_wineTripId_idx" ON "StockMovement"("wineTripId");

-- CreateIndex
CREATE INDEX "StockMovement_wineTripLoadId_idx" ON "StockMovement"("wineTripLoadId");

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_wineTripId_fkey"
FOREIGN KEY ("wineTripId") REFERENCES "WineTrip"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_wineTripLoadId_fkey"
FOREIGN KEY ("wineTripLoadId") REFERENCES "WineTripLoad"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleEmployeeAssignment" ADD CONSTRAINT "VehicleEmployeeAssignment_vehicleId_fkey"
FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleEmployeeAssignment" ADD CONSTRAINT "VehicleEmployeeAssignment_driverUserId_fkey"
FOREIGN KEY ("driverUserId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleEmployeeAssignment" ADD CONSTRAINT "VehicleEmployeeAssignment_salespersonUserId_fkey"
FOREIGN KEY ("salespersonUserId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleEmployeeAssignment" ADD CONSTRAINT "VehicleEmployeeAssignment_assignedById_fkey"
FOREIGN KEY ("assignedById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleEmployeeAssignment" ADD CONSTRAINT "VehicleEmployeeAssignment_changedById_fkey"
FOREIGN KEY ("changedById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleLoadStandardHistory" ADD CONSTRAINT "VehicleLoadStandardHistory_vehicleId_fkey"
FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleLoadStandardHistory" ADD CONSTRAINT "VehicleLoadStandardHistory_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleLoadStandardHistory" ADD CONSTRAINT "VehicleLoadStandardHistory_changedById_fkey"
FOREIGN KEY ("changedById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WinePriceHistory" ADD CONSTRAINT "WinePriceHistory_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WinePriceHistory" ADD CONSTRAINT "WinePriceHistory_changedById_fkey"
FOREIGN KEY ("changedById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailySession" ADD CONSTRAINT "WineDailySession_vehicleId_fkey"
FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailySession" ADD CONSTRAINT "WineDailySession_assignmentId_fkey"
FOREIGN KEY ("assignmentId") REFERENCES "VehicleEmployeeAssignment"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailySession" ADD CONSTRAINT "WineDailySession_driverUserId_fkey"
FOREIGN KEY ("driverUserId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailySession" ADD CONSTRAINT "WineDailySession_salespersonUserId_fkey"
FOREIGN KEY ("salespersonUserId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailySession" ADD CONSTRAINT "WineDailySession_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailyOpeningItem" ADD CONSTRAINT "WineDailyOpeningItem_dailySessionId_fkey"
FOREIGN KEY ("dailySessionId") REFERENCES "WineDailySession"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailyOpeningItem" ADD CONSTRAINT "WineDailyOpeningItem_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTrip" ADD CONSTRAINT "WineTrip_dailySessionId_fkey"
FOREIGN KEY ("dailySessionId") REFERENCES "WineDailySession"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTrip" ADD CONSTRAINT "WineTrip_assignmentId_fkey"
FOREIGN KEY ("assignmentId") REFERENCES "VehicleEmployeeAssignment"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTrip" ADD CONSTRAINT "WineTrip_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTrip" ADD CONSTRAINT "WineTrip_countedById_fkey"
FOREIGN KEY ("countedById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTrip" ADD CONSTRAINT "WineTrip_reviewedById_fkey"
FOREIGN KEY ("reviewedById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripItem" ADD CONSTRAINT "WineTripItem_tripId_fkey"
FOREIGN KEY ("tripId") REFERENCES "WineTrip"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripItem" ADD CONSTRAINT "WineTripItem_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripLoad" ADD CONSTRAINT "WineTripLoad_tripId_fkey"
FOREIGN KEY ("tripId") REFERENCES "WineTrip"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripLoad" ADD CONSTRAINT "WineTripLoad_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripLoadItem" ADD CONSTRAINT "WineTripLoadItem_tripLoadId_fkey"
FOREIGN KEY ("tripLoadId") REFERENCES "WineTripLoad"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripLoadItem" ADD CONSTRAINT "WineTripLoadItem_wineTripItemId_fkey"
FOREIGN KEY ("wineTripItemId") REFERENCES "WineTripItem"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripLoadItem" ADD CONSTRAINT "WineTripLoadItem_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripStatusHistory" ADD CONSTRAINT "WineTripStatusHistory_tripId_fkey"
FOREIGN KEY ("tripId") REFERENCES "WineTrip"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripStatusHistory" ADD CONSTRAINT "WineTripStatusHistory_changedById_fkey"
FOREIGN KEY ("changedById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailyClosing" ADD CONSTRAINT "WineDailyClosing_dailySessionId_fkey"
FOREIGN KEY ("dailySessionId") REFERENCES "WineDailySession"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailyClosing" ADD CONSTRAINT "WineDailyClosing_closedById_fkey"
FOREIGN KEY ("closedById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailyClosingItem" ADD CONSTRAINT "WineDailyClosingItem_closingId_fkey"
FOREIGN KEY ("closingId") REFERENCES "WineDailyClosing"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailyClosingItem" ADD CONSTRAINT "WineDailyClosingItem_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineCashEntry" ADD CONSTRAINT "WineCashEntry_dailySessionId_fkey"
FOREIGN KEY ("dailySessionId") REFERENCES "WineDailySession"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineCashEntry" ADD CONSTRAINT "WineCashEntry_enteredById_fkey"
FOREIGN KEY ("enteredById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDiscrepancy" ADD CONSTRAINT "WineDiscrepancy_dailySessionId_fkey"
FOREIGN KEY ("dailySessionId") REFERENCES "WineDailySession"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDiscrepancy" ADD CONSTRAINT "WineDiscrepancy_tripId_fkey"
FOREIGN KEY ("tripId") REFERENCES "WineTrip"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDiscrepancy" ADD CONSTRAINT "WineDiscrepancy_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDiscrepancy" ADD CONSTRAINT "WineDiscrepancy_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDiscrepancy" ADD CONSTRAINT "WineDiscrepancy_reviewedById_fkey"
FOREIGN KEY ("reviewedById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDiscrepancy" ADD CONSTRAINT "WineDiscrepancy_stockAdjustmentId_fkey"
FOREIGN KEY ("stockAdjustmentId") REFERENCES "StockAdjustment"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDriverCharge" ADD CONSTRAINT "WineDriverCharge_driverUserId_fkey"
FOREIGN KEY ("driverUserId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDriverCharge" ADD CONSTRAINT "WineDriverCharge_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDriverCharge" ADD CONSTRAINT "WineDriverCharge_dailySessionId_fkey"
FOREIGN KEY ("dailySessionId") REFERENCES "WineDailySession"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDriverCharge" ADD CONSTRAINT "WineDriverCharge_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDriverCharge" ADD CONSTRAINT "WineDriverCharge_cashEntryId_fkey"
FOREIGN KEY ("cashEntryId") REFERENCES "WineCashEntry"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDriverCharge" ADD CONSTRAINT "WineDriverCharge_discrepancyId_fkey"
FOREIGN KEY ("discrepancyId") REFERENCES "WineDiscrepancy"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDriverAdjustment" ADD CONSTRAINT "WineDriverAdjustment_driverId_fkey"
FOREIGN KEY ("driverId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDriverAdjustment" ADD CONSTRAINT "WineDriverAdjustment_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDriverAdjustment" ADD CONSTRAINT "WineDriverAdjustment_cashEntryId_fkey"
FOREIGN KEY ("cashEntryId") REFERENCES "WineCashEntry"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDriverAdjustmentAllocation" ADD CONSTRAINT "WineDriverAdjustmentAllocation_adjustmentId_fkey"
FOREIGN KEY ("adjustmentId") REFERENCES "WineDriverAdjustment"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDriverAdjustmentAllocation" ADD CONSTRAINT "WineDriverAdjustmentAllocation_chargeId_fkey"
FOREIGN KEY ("chargeId") REFERENCES "WineDriverCharge"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailyReopenRequest" ADD CONSTRAINT "WineDailyReopenRequest_dailySessionId_fkey"
FOREIGN KEY ("dailySessionId") REFERENCES "WineDailySession"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailyReopenRequest" ADD CONSTRAINT "WineDailyReopenRequest_requestedById_fkey"
FOREIGN KEY ("requestedById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailyReopenRequest" ADD CONSTRAINT "WineDailyReopenRequest_reviewedById_fkey"
FOREIGN KEY ("reviewedById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;


-- ============================================================
-- CUSTOM INTEGRITY PROTECTIONS
-- ============================================================

-- Only one active employee assignment per vehicle per day.
-- This partial unique index is also represented in schema.prisma using
-- Prisma's partialIndexes preview feature.
CREATE UNIQUE INDEX "VehicleEmployeeAssignment_one_active_per_vehicle_day"
ON "VehicleEmployeeAssignment" ("vehicleId", "businessDate")
WHERE "endedAt" IS NULL;

-- Assignment end time cannot precede its start time.
ALTER TABLE "VehicleEmployeeAssignment"
ADD CONSTRAINT "VehicleEmployeeAssignment_valid_period_check"
CHECK ("endedAt" IS NULL OR "endedAt" >= "assignedAt");

-- Actual cash received cannot be negative.
ALTER TABLE "WineCashEntry"
ADD CONSTRAINT "WineCashEntry_actualCashReceived_nonnegative_check"
CHECK ("actualCashReceived" >= 0);

-- Wine product prices must be positive when set.
ALTER TABLE "Product"
ADD CONSTRAINT "Product_wine_prices_positive_check"
CHECK (
  ("wineSellingPrice" IS NULL OR "wineSellingPrice" > 0)
  AND ("bottlePrice" IS NULL OR "bottlePrice" > 0)
  AND ("cratePrice" IS NULL OR "cratePrice" > 0)
);

-- Vehicle standard quantities and product conversion.
ALTER TABLE "VehicleLoadStandard"
ADD CONSTRAINT "VehicleLoadStandard_quantities_valid_check"
CHECK (
  "crates" >= 0
  AND "looseBottles" >= 0
  AND "bottlesPerCrate" > 0
);

-- Vehicle load standard history.
ALTER TABLE "VehicleLoadStandardHistory"
ADD CONSTRAINT "VehicleLoadStandardHistory_quantities_valid_check"
CHECK (
  "newCrates" >= 0
  AND "newLooseBottles" >= 0
  AND "newBottlesPerCrate" > 0
  AND ("oldCrates" IS NULL OR "oldCrates" >= 0)
  AND ("oldLooseBottles" IS NULL OR "oldLooseBottles" >= 0)
  AND ("oldBottlesPerCrate" IS NULL OR "oldBottlesPerCrate" > 0)
);

-- Price history.
ALTER TABLE "WinePriceHistory"
ADD CONSTRAINT "WinePriceHistory_prices_valid_check"
CHECK (
  "newPrice" > 0
  AND ("oldPrice" IS NULL OR "oldPrice" > 0)
);

-- Daily opening snapshots.
ALTER TABLE "WineDailyOpeningItem"
ADD CONSTRAINT "WineDailyOpeningItem_values_valid_check"
CHECK (
  "openingQuantity" >= 0
  AND "bottlesPerCrate" > 0
  AND "winePriceSnapshot" > 0
  AND "bottlePriceSnapshot" > 0
  AND "cratePriceSnapshot" > 0
);

-- Trip quantities and historical prices.
ALTER TABLE "WineTripItem"
ADD CONSTRAINT "WineTripItem_values_valid_check"
CHECK (
  "bottlesPerCrate" > 0
  AND "standardCratesSnapshot" >= 0
  AND "standardLooseSnapshot" >= 0
  AND "openingQuantity" >= 0
  AND "loadedQuantity" >= 0
  AND "fullBottlesReturned" >= 0
  AND "emptyBottlesReturned" >= 0
  AND "damagedBottles" >= 0
  AND "missingBottles" >= 0
  AND "cratesLoaded" >= 0
  AND "cratesWithFullBottles" >= 0
  AND "cratesWithEmptyBottles" >= 0
  AND "emptyCratesReturned" >= 0
  AND "missingCrates" >= 0
  AND "winePriceSnapshot" > 0
  AND "bottlePriceSnapshot" > 0
  AND "cratePriceSnapshot" > 0
);

-- Each load quantity must match its crate and loose-bottle values.
ALTER TABLE "WineTripLoadItem"
ADD CONSTRAINT "WineTripLoadItem_values_valid_check"
CHECK (
  "crates" >= 0
  AND "looseBottles" >= 0
  AND "quantity" >= 0
  AND "bottlesPerCrate" > 0
  AND "quantity"::BIGINT =
      ("crates"::BIGINT * "bottlesPerCrate"::BIGINT + "looseBottles"::BIGINT)
);

-- Daily closing quantities.
ALTER TABLE "WineDailyClosingItem"
ADD CONSTRAINT "WineDailyClosingItem_values_valid_check"
CHECK (
  "bookQuantity" >= 0
  AND "physicalClosingQuantity" >= 0
  AND "bottlesPerCrate" > 0
);

-- Discrepancy quantity must be positive.
ALTER TABLE "WineDiscrepancy"
ADD CONSTRAINT "WineDiscrepancy_quantity_positive_check"
CHECK ("quantity" > 0);

-- Driver charge amounts and optional quantities.
ALTER TABLE "WineDriverCharge"
ADD CONSTRAINT "WineDriverCharge_amount_quantity_valid_check"
CHECK (
  "amount" > 0
  AND ("quantity" IS NULL OR "quantity" > 0)
);

-- Exactly one charge source, consistent with charge type.
ALTER TABLE "WineDriverCharge"
ADD CONSTRAINT "WineDriverCharge_source_type_check"
CHECK (
  (
    "type" = 'CASH_SHORTAGE'
    AND "cashEntryId" IS NOT NULL
    AND "discrepancyId" IS NULL
  )
  OR
  (
    "type" IN ('DAMAGED_BOTTLES', 'MISSING_BOTTLES', 'MISSING_CRATES')
    AND "cashEntryId" IS NULL
    AND "discrepancyId" IS NOT NULL
  )
);

-- Driver adjustments.
ALTER TABLE "WineDriverAdjustment"
ADD CONSTRAINT "WineDriverAdjustment_amount_positive_check"
CHECK ("amount" > 0);

-- Salary additions must link to excess cash.
-- Deductions must not link to cash entries.
ALTER TABLE "WineDriverAdjustment"
ADD CONSTRAINT "WineDriverAdjustment_type_source_check"
CHECK (
  (
    "type" = 'SALARY_ADDITION'
    AND "cashEntryId" IS NOT NULL
  )
  OR
  (
    "type" = 'DEDUCTION'
    AND "cashEntryId" IS NULL
  )
);

-- Adjustment allocations must be positive.
ALTER TABLE "WineDriverAdjustmentAllocation"
ADD CONSTRAINT "WineDriverAdjustmentAllocation_amount_positive_check"
CHECK ("amount" > 0);

-- ============================================================
-- TRIP / LOAD RELATIONSHIP INTEGRITY
-- ============================================================

-- A load item must reference a trip load and a trip item belonging
-- to the same trip. Its product must match the trip item's product.
--
-- FOR SHARE locks prevent concurrent changes to the parent rows
-- while this relationship is being validated.
CREATE FUNCTION "validate_wine_trip_load_item_relationship"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  parent_trip_id TEXT;
  item_trip_id TEXT;
  item_product_id TEXT;
BEGIN
  SELECT "tripId"
  INTO parent_trip_id
  FROM "WineTripLoad"
  WHERE "id" = NEW."tripLoadId"
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Referenced wine trip load does not exist.';
  END IF;

  SELECT "tripId", "productId"
  INTO item_trip_id, item_product_id
  FROM "WineTripItem"
  WHERE "id" = NEW."wineTripItemId"
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Referenced wine trip item does not exist.';
  END IF;

  IF parent_trip_id IS DISTINCT FROM item_trip_id THEN
    RAISE EXCEPTION
      'Wine trip load item and referenced trip item must belong to the same trip.';
  END IF;

  IF item_product_id IS DISTINCT FROM NEW."productId" THEN
    RAISE EXCEPTION
      'Wine trip load item product must match its referenced trip item product.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "WineTripLoadItem_validate_relationship_trigger"
BEFORE INSERT OR UPDATE OF "tripLoadId", "wineTripItemId", "productId"
ON "WineTripLoadItem"
FOR EACH ROW
EXECUTE FUNCTION "validate_wine_trip_load_item_relationship"();

-- A trip load cannot be moved to another trip after it has
-- acquired load items or stock movements.
CREATE FUNCTION "prevent_wine_trip_load_reassignment"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."tripId" IS DISTINCT FROM OLD."tripId"
     AND (
       EXISTS (
         SELECT 1
         FROM "WineTripLoadItem"
         WHERE "tripLoadId" = OLD."id"
       )
       OR EXISTS (
         SELECT 1
         FROM "StockMovement"
         WHERE "wineTripLoadId" = OLD."id"
       )
     )
  THEN
    RAISE EXCEPTION
      'A wine trip load cannot be reassigned after load items or stock movements exist.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "WineTripLoad_prevent_reassignment_trigger"
BEFORE UPDATE OF "tripId"
ON "WineTripLoad"
FOR EACH ROW
EXECUTE FUNCTION "prevent_wine_trip_load_reassignment"();

-- A trip item cannot be moved to another trip or product after
-- load items have been linked to it.
CREATE FUNCTION "prevent_wine_trip_item_reassignment"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF (
       NEW."tripId" IS DISTINCT FROM OLD."tripId"
       OR NEW."productId" IS DISTINCT FROM OLD."productId"
     )
     AND EXISTS (
       SELECT 1
       FROM "WineTripLoadItem"
       WHERE "wineTripItemId" = OLD."id"
     )
  THEN
    RAISE EXCEPTION
      'A wine trip item cannot change its trip or product after load items reference it.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "WineTripItem_prevent_reassignment_trigger"
BEFORE UPDATE OF "tripId", "productId"
ON "WineTripItem"
FOR EACH ROW
EXECUTE FUNCTION "prevent_wine_trip_item_reassignment"();

-- A stock movement referencing a trip load must reference the
-- same trip that owns that load.
CREATE FUNCTION "validate_wine_stock_movement_relationship"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  load_trip_id TEXT;
BEGIN
  IF NEW."wineTripLoadId" IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW."wineTripId" IS NULL THEN
    RAISE EXCEPTION
      'A stock movement referencing a wine trip load must also reference its trip.';
  END IF;

  SELECT "tripId"
  INTO load_trip_id
  FROM "WineTripLoad"
  WHERE "id" = NEW."wineTripLoadId"
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Referenced wine trip load does not exist.';
  END IF;

  IF load_trip_id IS DISTINCT FROM NEW."wineTripId" THEN
    RAISE EXCEPTION
      'Stock movement trip must match the trip that owns its load.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "StockMovement_validate_wine_trip_relationship_trigger"
BEFORE INSERT OR UPDATE OF "wineTripId", "wineTripLoadId"
ON "StockMovement"
FOR EACH ROW
EXECUTE FUNCTION "validate_wine_stock_movement_relationship"();

-- ============================================================
-- CASH ADJUSTMENT INTEGRITY
-- ============================================================

-- Cash entry cannot generate both a shortage charge and a salary addition.
--
-- Locking the cash entry serializes competing inserts/updates
-- against the same cash entry.
CREATE FUNCTION "prevent_conflicting_wine_cash_adjustments"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."cashEntryId" IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM 1
  FROM "WineCashEntry"
  WHERE "id" = NEW."cashEntryId"
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Referenced wine cash entry does not exist.';
  END IF;

  IF TG_TABLE_NAME = 'WineDriverCharge' THEN
    IF EXISTS (
      SELECT 1
      FROM "WineDriverAdjustment"
      WHERE "cashEntryId" = NEW."cashEntryId"
    ) THEN
      RAISE EXCEPTION
        'Cash entry cannot have both a shortage charge and a salary addition.';
    END IF;
  ELSE
    IF EXISTS (
      SELECT 1
      FROM "WineDriverCharge"
      WHERE "cashEntryId" = NEW."cashEntryId"
    ) THEN
      RAISE EXCEPTION
        'Cash entry cannot have both a shortage charge and a salary addition.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "WineDriverCharge_prevent_conflicting_cash_trigger"
BEFORE INSERT OR UPDATE OF "cashEntryId"
ON "WineDriverCharge"
FOR EACH ROW
EXECUTE FUNCTION "prevent_conflicting_wine_cash_adjustments"();

CREATE TRIGGER "WineDriverAdjustment_prevent_conflicting_cash_trigger"
BEFORE INSERT OR UPDATE OF "cashEntryId"
ON "WineDriverAdjustment"
FOR EACH ROW
EXECUTE FUNCTION "prevent_conflicting_wine_cash_adjustments"();

-- ============================================================
-- END CUSTOM INTEGRITY PROTECTIONS
-- ============================================================

COMMIT;
