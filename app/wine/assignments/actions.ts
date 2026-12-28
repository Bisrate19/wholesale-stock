"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

export async function assignVehicleEmployees(formData: FormData) {
  const user = await requirePermission("wine:manage");

  const vehicleId = String(formData.get("vehicleId") ?? "");
  const businessDateInput = String(
    formData.get("businessDate") ?? "",
  );
  const driverUserId = String(formData.get("driverUserId") ?? "");
  const salespersonUserId = String(
    formData.get("salespersonUserId") ?? "",
  );
  const note = String(formData.get("note") ?? "").trim();

  if (
    !vehicleId ||
    !isValidDate(businessDateInput) ||
    !driverUserId ||
    !salespersonUserId
  ) {
    redirect("/wine/assignments?error=invalid");
  }

  const businessDate = new Date(
    `${businessDateInput}T00:00:00.000Z`,
  );

  const [vehicle, driver, salesperson] = await Promise.all([
    db.vehicle.findUnique({
      where: { id: vehicleId },
    }),
    db.user.findUnique({
      where: { id: driverUserId },
    }),
    db.user.findUnique({
      where: { id: salespersonUserId },
    }),
  ]);

  if (!vehicle || vehicle.status !== "ACTIVE") {
    redirect("/wine/assignments?error=invalid-vehicle");
  }

  const validEmployee = (employee: typeof driver) =>
    employee !== null &&
    employee.active &&
    !employee.isTemporary &&
    employee.role !== "SEASONAL_WORKER";

    if (
    !driver ||
    !salesperson ||
    !validEmployee(driver) ||
    !validEmployee(salesperson)
  ) {
    redirect("/wine/assignments?error=invalid-employee");
  }

  let unchanged = false;

  try {
    await db.$transaction(async (tx) => {
      const dailySession = await tx.wineDailySession.findUnique({
        where: {
          vehicleId_businessDate: {
            vehicleId,
            businessDate,
          },
        },
      });

      if (dailySession?.closedAt) {
        throw new Error("WINE_DAY_CLOSED");
      }

      const currentAssignment =
        await tx.vehicleEmployeeAssignment.findFirst({
          where: {
            vehicleId,
            businessDate,
            endedAt: null,
          },
          orderBy: {
            assignedAt: "desc",
          },
        });

      if (
        currentAssignment &&
        currentAssignment.driverUserId === driverUserId &&
        currentAssignment.salespersonUserId === salespersonUserId
      ) {
        unchanged = true;
        return;
      }

      if (currentAssignment) {
        await tx.vehicleEmployeeAssignment.update({
          where: { id: currentAssignment.id },
          data: {
            endedAt: new Date(),
            changedById: user.id,
          },
        });
      }

      const assignment =
        await tx.vehicleEmployeeAssignment.create({
          data: {
            vehicleId,
            businessDate,
            driverUserId,
            salespersonUserId,
            assignedById: user.id,
            note: note || null,
          },
        });

      // Keep the daily session's employee snapshot synchronized
      // with the latest assignment for cash attribution.
      if (dailySession) {
        await tx.wineDailySession.update({
          where: { id: dailySession.id },
          data: {
            assignmentId: assignment.id,
            driverUserId,
            salespersonUserId,
            driverNameSnapshot: driver.name,
            salespersonNameSnapshot: salesperson.name,
          },
        });
      }

      await tx.activityLog.create({
        data: {
          userId: user.id,
          seasonalWorkerId: user.seasonalWorkerId ?? null,
          seasonalAssignmentId:
            user.seasonalAssignmentId ?? null,
          action: "WINE_VEHICLE_ASSIGNED",
          entityType: "VEHICLE_EMPLOYEE_ASSIGNMENT",
          entityId: assignment.id,
          details: {
            vehicleId,
            vehicleName: vehicle.name,
            businessDate: businessDateInput,
            driverUserId,
            driverName: driver.name,
            salespersonUserId,
            salespersonName: salesperson.name,
            previousAssignmentId:
              currentAssignment?.id ?? null,
          },
        },
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "WINE_DAY_CLOSED"
    ) {
      redirect("/wine/assignments?error=closed");
    }

    throw error;
  }

  revalidatePath("/wine/assignments");
  revalidatePath("/");

  if (unchanged) {
    redirect("/wine/assignments?success=unchanged");
  }

  redirect("/wine/assignments?success=assigned");
}