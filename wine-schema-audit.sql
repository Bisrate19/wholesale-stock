-- CreateEnum
CREATE TYPE "WineTripStatus" AS ENUM ('LOADED', 'OUT', 'RETURNED_COUNTED', 'AWAITING_OWNER_REVIEW', 'REVIEWED');

-- CreateEnum
CREATE TYPE "WineConfirmationDecision" AS ENUM ('CONFIRMED', 'DISPUTED');

-- CreateEnum
CREATE TYPE "VehicleEmployeeRole" AS ENUM ('DRIVER', 'SALESPERSON');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PermissionCode" ADD VALUE 'WINE_PRICE_MANAGE';
ALTER TYPE "PermissionCode" ADD VALUE 'WINE_VEHICLES_MANAGE';
ALTER TYPE "PermissionCode" ADD VALUE 'WINE_ASSIGNMENTS_MANAGE';
ALTER TYPE "PermissionCode" ADD VALUE 'WINE_STANDARD_LOAD_MANAGE';
ALTER TYPE "PermissionCode" ADD VALUE 'WINE_TRANSFER';
ALTER TYPE "PermissionCode" ADD VALUE 'WINE_DAMAGE_REPORT';
ALTER TYPE "PermissionCode" ADD VALUE 'WINE_REPORTS_VIEW';

-- CreateTable
CREATE TABLE "VehicleEmployeeAssignment" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "driverUserId" TEXT NOT NULL,
    "salespersonUserId" TEXT NOT NULL,
    "assignedById" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "note" TEXT,

    CONSTRAINT "VehicleEmployeeAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleLoadStandardHistory" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "oldQuantity" INTEGER,
    "newQuantity" INTEGER NOT NULL,
    "changedById" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "VehicleLoadStandardHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineDailySession" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "businessDate" DATE NOT NULL,
    "driverNameSnapshot" TEXT,
    "salespersonNameSnapshot" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "WineDailySession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineTrip" (
    "id" TEXT NOT NULL,
    "dailySessionId" TEXT NOT NULL,
    "tripNumber" INTEGER NOT NULL,
    "status" "WineTripStatus" NOT NULL DEFAULT 'LOADED',
    "driverNameSnapshot" TEXT,
    "salespersonNameSnapshot" TEXT,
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
    "standardQuantitySnapshot" INTEGER NOT NULL,
    "openingQuantity" INTEGER NOT NULL DEFAULT 0,
    "loadedQuantity" INTEGER NOT NULL DEFAULT 0,
    "fullBottlesReturned" INTEGER NOT NULL DEFAULT 0,
    "emptyBottlesReturned" INTEGER NOT NULL DEFAULT 0,
    "totalCratesReturned" INTEGER NOT NULL DEFAULT 0,
    "emptyCratesReturned" INTEGER NOT NULL DEFAULT 0,
    "approvedDamagedQuantity" INTEGER NOT NULL DEFAULT 0,
    "unitPriceSnapshot" DECIMAL(12,2) NOT NULL,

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
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "WineTripLoadItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WineTripConfirmation" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "confirmerId" TEXT NOT NULL,
    "role" "VehicleEmployeeRole" NOT NULL,
    "decision" "WineConfirmationDecision" NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "WineTripConfirmation_pkey" PRIMARY KEY ("id")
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

-- CreateIndex
CREATE INDEX "VehicleEmployeeAssignment_vehicleId_endedAt_idx" ON "VehicleEmployeeAssignment"("vehicleId", "endedAt");

-- CreateIndex
CREATE INDEX "VehicleEmployeeAssignment_driverUserId_endedAt_idx" ON "VehicleEmployeeAssignment"("driverUserId", "endedAt");

-- CreateIndex
CREATE INDEX "VehicleEmployeeAssignment_salespersonUserId_endedAt_idx" ON "VehicleEmployeeAssignment"("salespersonUserId", "endedAt");

-- CreateIndex
CREATE INDEX "VehicleEmployeeAssignment_assignedById_idx" ON "VehicleEmployeeAssignment"("assignedById");

-- CreateIndex
CREATE INDEX "VehicleLoadStandardHistory_vehicleId_productId_changedAt_idx" ON "VehicleLoadStandardHistory"("vehicleId", "productId", "changedAt");

-- CreateIndex
CREATE INDEX "VehicleLoadStandardHistory_changedById_idx" ON "VehicleLoadStandardHistory"("changedById");

-- CreateIndex
CREATE INDEX "WineDailySession_businessDate_idx" ON "WineDailySession"("businessDate");

-- CreateIndex
CREATE INDEX "WineDailySession_createdById_idx" ON "WineDailySession"("createdById");

-- CreateIndex
CREATE UNIQUE INDEX "WineDailySession_vehicleId_businessDate_key" ON "WineDailySession"("vehicleId", "businessDate");

-- CreateIndex
CREATE INDEX "WineTrip_status_createdAt_idx" ON "WineTrip"("status", "createdAt");

-- CreateIndex
CREATE INDEX "WineTrip_countedById_idx" ON "WineTrip"("countedById");

-- CreateIndex
CREATE INDEX "WineTrip_reviewedById_idx" ON "WineTrip"("reviewedById");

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
CREATE INDEX "WineTripConfirmation_tripId_confirmedAt_idx" ON "WineTripConfirmation"("tripId", "confirmedAt");

-- CreateIndex
CREATE INDEX "WineTripConfirmation_confirmerId_confirmedAt_idx" ON "WineTripConfirmation"("confirmerId", "confirmedAt");

-- CreateIndex
CREATE INDEX "WineTripStatusHistory_tripId_changedAt_idx" ON "WineTripStatusHistory"("tripId", "changedAt");

-- CreateIndex
CREATE INDEX "WineTripStatusHistory_changedById_idx" ON "WineTripStatusHistory"("changedById");

-- CreateIndex
CREATE UNIQUE INDEX "WineDailyClosing_dailySessionId_key" ON "WineDailyClosing"("dailySessionId");

-- CreateIndex
CREATE INDEX "WineDailyClosing_closedById_closedAt_idx" ON "WineDailyClosing"("closedById", "closedAt");

-- AddForeignKey
ALTER TABLE "VehicleEmployeeAssignment" ADD CONSTRAINT "VehicleEmployeeAssignment_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleEmployeeAssignment" ADD CONSTRAINT "VehicleEmployeeAssignment_driverUserId_fkey" FOREIGN KEY ("driverUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleEmployeeAssignment" ADD CONSTRAINT "VehicleEmployeeAssignment_salespersonUserId_fkey" FOREIGN KEY ("salespersonUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleEmployeeAssignment" ADD CONSTRAINT "VehicleEmployeeAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleLoadStandardHistory" ADD CONSTRAINT "VehicleLoadStandardHistory_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleLoadStandardHistory" ADD CONSTRAINT "VehicleLoadStandardHistory_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleLoadStandardHistory" ADD CONSTRAINT "VehicleLoadStandardHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailySession" ADD CONSTRAINT "WineDailySession_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailySession" ADD CONSTRAINT "WineDailySession_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTrip" ADD CONSTRAINT "WineTrip_dailySessionId_fkey" FOREIGN KEY ("dailySessionId") REFERENCES "WineDailySession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTrip" ADD CONSTRAINT "WineTrip_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTrip" ADD CONSTRAINT "WineTrip_countedById_fkey" FOREIGN KEY ("countedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTrip" ADD CONSTRAINT "WineTrip_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripItem" ADD CONSTRAINT "WineTripItem_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "WineTrip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripItem" ADD CONSTRAINT "WineTripItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripLoad" ADD CONSTRAINT "WineTripLoad_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "WineTrip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripLoad" ADD CONSTRAINT "WineTripLoad_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripLoadItem" ADD CONSTRAINT "WineTripLoadItem_tripLoadId_fkey" FOREIGN KEY ("tripLoadId") REFERENCES "WineTripLoad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripLoadItem" ADD CONSTRAINT "WineTripLoadItem_wineTripItemId_fkey" FOREIGN KEY ("wineTripItemId") REFERENCES "WineTripItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripLoadItem" ADD CONSTRAINT "WineTripLoadItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripConfirmation" ADD CONSTRAINT "WineTripConfirmation_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "WineTrip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripConfirmation" ADD CONSTRAINT "WineTripConfirmation_confirmerId_fkey" FOREIGN KEY ("confirmerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripStatusHistory" ADD CONSTRAINT "WineTripStatusHistory_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "WineTrip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineTripStatusHistory" ADD CONSTRAINT "WineTripStatusHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailyClosing" ADD CONSTRAINT "WineDailyClosing_dailySessionId_fkey" FOREIGN KEY ("dailySessionId") REFERENCES "WineDailySession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WineDailyClosing" ADD CONSTRAINT "WineDailyClosing_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
