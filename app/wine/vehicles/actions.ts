"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "../../../generated/prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";

const page = "/wine/vehicles";

function getText(formData: FormData, field: string): string {
  return String(formData.get(field) ?? "").trim();
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function refreshVehiclePages() {
  revalidatePath("/wine/vehicles");
  revalidatePath("/wine");
  revalidatePath("/wine/assignments");
  revalidatePath("/");
}

export async function saveVehicle(formData: FormData) {
  const user = await requirePermission("wine:manage");

  const vehicleId = getText(formData, "vehicleId");
  const name = getText(formData, "name");
  const plateNumber =
    getText(formData, "plateNumber").toUpperCase() || null;

  if (
    name.length < 2 ||
    name.length > 100 ||
    (plateNumber !== null && plateNumber.length > 30)
  ) {
    redirect(`${page}?error=invalid`);
  }

  let result:
    | "CREATED"
    | "UPDATED"
    | "DUPLICATE_NAME"
    | "DUPLICATE_PLATE"
    | "LOCATION_NAME_TAKEN"
    | "NOT_FOUND";

  try {
    result = await db.$transaction(async (tx) => {
      const existingName = await tx.vehicle.findFirst({
        where: {
          name,
          ...(vehicleId ? { NOT: { id: vehicleId } } : {}),
        },
        select: { id: true },
      });

      if (existingName) {
        return "DUPLICATE_NAME";
      }

      if (plateNumber) {
        const existingPlate = await tx.vehicle.findFirst({
          where: {
            plateNumber,
            ...(vehicleId ? { NOT: { id: vehicleId } } : {}),
          },
          select: { id: true },
        });

        if (existingPlate) {
          return "DUPLICATE_PLATE";
        }
      }

      // Update an existing vehicle.
      if (vehicleId) {
        const vehicle = await tx.vehicle.findUnique({
          where: { id: vehicleId },
        });

        if (!vehicle) {
          return "NOT_FOUND";
        }

        const updated = await tx.vehicle.update({
          where: { id: vehicleId },
          data: {
            name,
            plateNumber,
          },
        });

        await tx.activityLog.create({
          data: {
            userId: user.id,
            seasonalWorkerId: user.seasonalWorkerId ?? null,
            seasonalAssignmentId: user.seasonalAssignmentId ?? null,
            action: "WINE_VEHICLE_UPDATED",
            entityType: "VEHICLE",
            entityId: updated.id,
            details: {
              vehicleName: updated.name,
              previousName: vehicle.name,
              plateNumber: updated.plateNumber,
              previousPlateNumber: vehicle.plateNumber,
            },
          },
        });

        return "UPDATED";
      }

      // Create a permanent stock location for the new vehicle.
      const locationName = `${name} - Vehicle`;

      const existingLocation = await tx.location.findUnique({
        where: { name: locationName },
        select: { id: true },
      });

      if (existingLocation) {
        return "LOCATION_NAME_TAKEN";
      }

      const location = await tx.location.create({
        data: {
          name: locationName,
          type: "VEHICLE",
          active: true,
        },
      });

      const vehicle = await tx.vehicle.create({
        data: {
          name,
          plateNumber,
          locationId: location.id,
          status: "ACTIVE",
        },
      });

      await tx.activityLog.create({
        data: {
          userId: user.id,
          seasonalWorkerId: user.seasonalWorkerId ?? null,
          seasonalAssignmentId: user.seasonalAssignmentId ?? null,
          action: "WINE_VEHICLE_CREATED",
          entityType: "VEHICLE",
          entityId: vehicle.id,
          details: {
            vehicleName: vehicle.name,
            plateNumber: vehicle.plateNumber,
            locationId: location.id,
            locationName: location.name,
          },
        },
      });

      return "CREATED";
    });
  } catch (error) {
    // Database unique constraints also protect against simultaneous requests.
    if (isUniqueConstraintError(error)) {
      redirect(`${page}?error=duplicate`);
    }

    throw error;
  }

  if (result === "DUPLICATE_NAME") {
    redirect(`${page}?error=duplicate-name`);
  }

  if (result === "DUPLICATE_PLATE") {
    redirect(`${page}?error=duplicate-plate`);
  }

  if (result === "LOCATION_NAME_TAKEN") {
    redirect(`${page}?error=location-name-taken`);
  }

  if (result === "NOT_FOUND") {
    redirect(`${page}?error=not-found`);
  }

  refreshVehiclePages();

  redirect(
    result === "CREATED"
      ? `${page}?success=created`
      : `${page}?success=updated`,
  );
}

export async function changeVehicleStatus(formData: FormData) {
  const user = await requirePermission("wine:manage");

  const vehicleId = getText(formData, "vehicleId");
  const requestedStatus = getText(formData, "status");

  if (
    !vehicleId ||
    (requestedStatus !== "ACTIVE" && requestedStatus !== "INACTIVE")
  ) {
    redirect(`${page}?error=invalid`);
  }

  const status = requestedStatus;

  const result = await db.$transaction(async (tx) => {
    const vehicle = await tx.vehicle.findUnique({
      where: { id: vehicleId },
    });

    if (!vehicle) {
      return "NOT_FOUND" as const;
    }

    if (vehicle.status === status) {
      return "UNCHANGED" as const;
    }

    const updated = await tx.vehicle.update({
      where: { id: vehicleId },
      data: { status },
    });

    await tx.activityLog.create({
      data: {
        userId: user.id,
        seasonalWorkerId: user.seasonalWorkerId ?? null,
        seasonalAssignmentId: user.seasonalAssignmentId ?? null,
        action:
          status === "ACTIVE"
            ? "WINE_VEHICLE_ACTIVATED"
            : "WINE_VEHICLE_DEACTIVATED",
        entityType: "VEHICLE",
        entityId: updated.id,
        details: {
          vehicleName: updated.name,
          previousStatus: vehicle.status,
          newStatus: status,
        },
      },
    });

    return "UPDATED" as const;
  });

  if (result === "NOT_FOUND") {
    redirect(`${page}?error=not-found`);
  }

  refreshVehiclePages();

  redirect(
    result === "UNCHANGED"
      ? `${page}?success=unchanged`
      : `${page}?success=status-updated`,
  );
}