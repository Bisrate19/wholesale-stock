
-- CreateEnum
CREATE TYPE "PermissionCode" AS ENUM ('DASHBOARD_VIEW', 'STOCK_VIEW', 'STOCK_RECEIVE', 'STOCK_DISPATCH', 'STOCK_ADJUSTMENT_REQUEST', 'STOCK_ADJUSTMENT_APPROVE', 'PRODUCTS_VIEW', 'PRODUCTS_MANAGE', 'CATEGORIES_MANAGE', 'WINE_PRICE', 'WINE_VIEW', 'WINE_LOAD', 'WINE_RETURN', 'WINE_CLOSE', 'ACTIVITIES_VIEW', 'USERS_MANAGE', 'SEASONAL_WORKERS_MANAGE', 'PERMISSIONS_MANAGE');


-- AlterTable
ALTER TABLE "ActivityLog" ADD COLUMN "seasonalAssignmentId" TEXT,
ADD COLUMN "seasonalWorkerId" TEXT;

-- AlterTable
ALTER TABLE "Session" ADD COLUMN "seasonalAssignmentId" TEXT,
ADD COLUMN "seasonalWorkerId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "isTemporary" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "UserPermission" (
    "userId" TEXT NOT NULL,
    "permission" "PermissionCode" NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "grantedById" TEXT,

    CONSTRAINT "UserPermission_pkey" PRIMARY KEY ("userId", "permission")
);

-- CreateTable
CREATE TABLE "SeasonalWorker" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "pinHash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeasonalWorker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeasonalWorkerAssignment" (
    "id" TEXT NOT NULL,
    "accountUserId" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "assignedById" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "SeasonalWorkerAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserPermission_grantedById_idx" ON "UserPermission"("grantedById");

-- CreateIndex
CREATE INDEX "SeasonalWorker_active_idx" ON "SeasonalWorker"("active");

-- CreateIndex
CREATE INDEX "SeasonalWorker_name_idx" ON "SeasonalWorker"("name");

-- CreateIndex
CREATE INDEX "SeasonalWorkerAssignment_accountUserId_endedAt_idx" ON "SeasonalWorkerAssignment"("accountUserId", "endedAt");

-- CreateIndex
CREATE INDEX "SeasonalWorkerAssignment_workerId_endedAt_idx" ON "SeasonalWorkerAssignment"("workerId", "endedAt");

-- CreateIndex
CREATE INDEX "SeasonalWorkerAssignment_assignedById_idx" ON "SeasonalWorkerAssignment"("assignedById");

-- CreateIndex
CREATE INDEX "ActivityLog_seasonalWorkerId_createdAt_idx" ON "ActivityLog"("seasonalWorkerId", "createdAt");

-- CreateIndex
CREATE INDEX "ActivityLog_seasonalAssignmentId_idx" ON "ActivityLog"("seasonalAssignmentId");

-- CreateIndex
CREATE INDEX "Session_seasonalWorkerId_idx" ON "Session"("seasonalWorkerId");

-- CreateIndex
CREATE INDEX "Session_seasonalAssignmentId_idx" ON "Session"("seasonalAssignmentId");

-- AddForeignKey
ALTER TABLE "UserPermission" ADD CONSTRAINT "UserPermission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserPermission" ADD CONSTRAINT "UserPermission_grantedById_fkey" FOREIGN KEY ("grantedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeasonalWorkerAssignment" ADD CONSTRAINT "SeasonalWorkerAssignment_accountUserId_fkey" FOREIGN KEY ("accountUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeasonalWorkerAssignment" ADD CONSTRAINT "SeasonalWorkerAssignment_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "SeasonalWorker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeasonalWorkerAssignment" ADD CONSTRAINT "SeasonalWorkerAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_seasonalWorkerId_fkey" FOREIGN KEY ("seasonalWorkerId") REFERENCES "SeasonalWorker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_seasonalAssignmentId_fkey" FOREIGN KEY ("seasonalAssignmentId") REFERENCES "SeasonalWorkerAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_seasonalWorkerId_fkey" FOREIGN KEY ("seasonalWorkerId") REFERENCES "SeasonalWorker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_seasonalAssignmentId_fkey" FOREIGN KEY ("seasonalAssignmentId") REFERENCES "SeasonalWorkerAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Ensure there is exactly one shared seasonal-worker account.
CREATE UNIQUE INDEX "User_one_seasonal_worker_account"
ON "User" ("role")
WHERE "role" = 'SEASONAL_WORKER';

-- Ensure the shared account has only one active worker assignment.
CREATE UNIQUE INDEX "SeasonalWorkerAssignment_one_active_account"
ON "SeasonalWorkerAssignment" ("accountUserId")
WHERE "endedAt" IS NULL;

-- Ensure a worker cannot have multiple active assignments.
CREATE UNIQUE INDEX "SeasonalWorkerAssignment_one_active_worker"
ON "SeasonalWorkerAssignment" ("workerId")
WHERE "endedAt" IS NULL;

CREATE TABLE "SeasonalWorkerLoginAttempt" (
    "id" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "attemptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeasonalWorkerLoginAttempt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SeasonalWorkerLoginAttempt_workerId_attemptedAt_idx"
ON "SeasonalWorkerLoginAttempt"("workerId", "attemptedAt");


-- Ensure login attempts belong to an existing seasonal worker.
ALTER TABLE "SeasonalWorkerLoginAttempt"
ADD CONSTRAINT "SeasonalWorkerLoginAttempt_workerId_fkey"
FOREIGN KEY ("workerId")
REFERENCES "SeasonalWorker"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;
