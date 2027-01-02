-- Add name snapshot columns as nullable first.
ALTER TABLE "VehicleEmployeeAssignment"
ADD COLUMN "driverName" TEXT,
ADD COLUMN "salespersonName" TEXT;

-- Preserve existing assignments by copying names from their linked users.
UPDATE "VehicleEmployeeAssignment" AS assignment
SET
    "driverName" = driver."name",
    "salespersonName" = salesperson."name"
FROM "User" AS driver,
     "User" AS salesperson
WHERE assignment."driverUserId" = driver."id"
  AND assignment."salespersonUserId" = salesperson."id";

-- Make the names required after historical rows have been populated.
ALTER TABLE "VehicleEmployeeAssignment"
ALTER COLUMN "driverName" SET NOT NULL,
ALTER COLUMN "salespersonName" SET NOT NULL;

-- Keep historical user references, but allow new assignments without user accounts.
ALTER TABLE "VehicleEmployeeAssignment"
ALTER COLUMN "driverUserId" DROP NOT NULL,
ALTER COLUMN "salespersonUserId" DROP NOT NULL;