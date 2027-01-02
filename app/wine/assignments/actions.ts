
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

function assignmentUrl(
  date: string,
  key: "success" | "error",
  value: string,
): string {
  const params = new URLSearchParams();

  if (isValidDate(date)) {
    params.set("date", date);
  }

  params.set(key, value);

  return `/wine/assignments?${params.toString()}`;
}

export async function assignVehicleEmployees(formData: FormData) {
  const user = await requirePermission("wine:manage");

  const vehicleId = String(formData.get("vehicleId") ?? "").trim();
  const businessDateInput = String(
    formData.get("businessDate") ?? "",
  );
  const driverName = String(formData.get("driverName") ?? "").trim();
  const salespersonName = String(
    formData.get("salespersonName") ?? "",
  ).trim();
  const note = String(formData.get("note") ?? "").trim();

  if (
    !vehicleId ||
    !isValidDate(businessDateInput) ||
    !driverName ||
    !salespersonName ||
    driverName.length > 120 ||
    salespersonName.length > 120 ||
    note.length > 500
  ) {
    redirect(assignmentUrl(businessDateInput, "error", "invalid"));
  }

  const businessDate = new Date(
    `${businessDateInput}T00:00:00.000Z`,
  );

  const vehicle = await db.vehicle.findUnique({
    where: { id: vehicleId },
    select: {
      id: true,
      name: true,
      status: true,
    },
  });

  if (!vehicle || vehicle.status !== "ACTIVE") {
    redirect(
      assignmentUrl(businessDateInput, "error", "invalid-vehicle"),
    );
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
        currentAssignment.driverName === driverName &&
        currentAssignment.salespersonName === salespersonName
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
            driverName,
            salespersonName,
            assignedById: user.id,
            note: note || null,
          },
        });

      if (dailySession) {
        await tx.wineDailySession.update({
          where: { id: dailySession.id },
          data: {
            assignmentId: assignment.id,
            driverUserId: null,
            salespersonUserId: null,
            driverNameSnapshot: driverName,
            salespersonNameSnapshot: salespersonName,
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
            driverName,
            salespersonName,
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
      redirect(
        assignmentUrl(businessDateInput, "error", "closed"),
      );
    }

    throw error;
  }

  revalidatePath("/wine/assignments");
  revalidatePath("/wine");
  revalidatePath("/");

  redirect(
    assignmentUrl(
      businessDateInput,
      "success",
      unchanged ? "unchanged" : "assigned",
    ),
  );
}
