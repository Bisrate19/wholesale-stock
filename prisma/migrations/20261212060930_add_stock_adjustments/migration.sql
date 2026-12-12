-- CreateEnum
CREATE TYPE "StockAdjustmentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "StockAdjustment" (
    "id" TEXT NOT NULL,
    "referenceNo" TEXT NOT NULL,
    "quantityChange" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "StockAdjustmentStatus" NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "productId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "reviewerId" TEXT,
    "seasonalWorkerId" TEXT,
    "seasonalAssignmentId" TEXT,
    "movementId" TEXT,

    CONSTRAINT "StockAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StockAdjustment_referenceNo_key" ON "StockAdjustment"("referenceNo");

-- CreateIndex
CREATE UNIQUE INDEX "StockAdjustment_movementId_key" ON "StockAdjustment"("movementId");

-- CreateIndex
CREATE INDEX "StockAdjustment_status_requestedAt_idx" ON "StockAdjustment"("status", "requestedAt");

-- CreateIndex
CREATE INDEX "StockAdjustment_productId_locationId_idx" ON "StockAdjustment"("productId", "locationId");

-- CreateIndex
CREATE INDEX "StockAdjustment_requesterId_requestedAt_idx" ON "StockAdjustment"("requesterId", "requestedAt");

-- CreateIndex
CREATE INDEX "StockAdjustment_reviewerId_idx" ON "StockAdjustment"("reviewerId");

-- CreateIndex
CREATE INDEX "StockAdjustment_seasonalWorkerId_idx" ON "StockAdjustment"("seasonalWorkerId");

-- CreateIndex
CREATE INDEX "StockAdjustment_seasonalAssignmentId_idx" ON "StockAdjustment"("seasonalAssignmentId");

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_seasonalWorkerId_fkey" FOREIGN KEY ("seasonalWorkerId") REFERENCES "SeasonalWorker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_seasonalAssignmentId_fkey" FOREIGN KEY ("seasonalAssignmentId") REFERENCES "SeasonalWorkerAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "StockMovement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
