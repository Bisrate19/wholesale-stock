
"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "../../../generated/prisma/client";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/require-auth";

const page = "/wine/standards";

function getText(formData: FormData, field: string): string {
  return String(formData.get(field) ?? "").trim();
}

function parseNonNegativeInteger(value: string): number | null {
  if (!/^\d{1,10}$/.test(value)) return null;

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < 0 ||
    parsed > 2_147_483_647
  ) {
    return null;
  }

  return parsed;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export async function saveVehicleLoadStandard(formData: FormData) {
  const user = await requireAuth();

  // Standards are permanently OWNER-only.
  if (user.role !== "OWNER") {
    redirect("/?error=forbidden");
  }

  const vehicleId = getText(formData, "vehicleId");
  const productId = getText(formData, "productId");
  const cratesInput = getText(formData, "crates");
  const looseBottlesInput = getText(formData, "looseBottles");
  const note = getText(formData, "note");

  const crates = parseNonNegativeInteger(cratesInput);
  const looseBottles = parseNonNegativeInteger(looseBottlesInput);

  if (
    !vehicleId ||
    !productId ||
    crates === null ||
    looseBottles === null ||
    note.length > 500
  ) {
    redirect(`${page}?error=invalid`);
  }

  let result:
    | "UPDATED"
    | "UNCHANGED"
    | "NOT_FOUND"
    | "INVALID_QUANTITY";

  try {
    result = await db.$transaction(async (tx) => {
      // Lock the vehicle and product rows to serialize changes to this pair.
      const lockedVehicles = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "Vehicle"
        WHERE "id" = ${vehicleId}
        FOR UPDATE
      `;

      if (lockedVehicles.length === 0) {
        return "NOT_FOUND";
      }

      const lockedProducts = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "Product"
        WHERE "id" = ${productId}
        FOR UPDATE
      `;

      if (lockedProducts.length === 0) {
        return "NOT_FOUND";
      }

      const vehicle = await tx.vehicle.findFirst({
        where: {
          id: vehicleId,
          status: "ACTIVE",
          location: {
            active: true,
            type: "VEHICLE",
          },
        },
        select: {
          id: true,
          name: true,
        },
      });

      const product = await tx.product.findFirst({
        where: {
          id: productId,
          active: true,
          category: {
            name: "Wine",
            active: true,
          },
        },
        select: {
          id: true,
          name: true,
          bottlesPerCrate: true,
        },
      });

      if (!vehicle || !product) {
        return "NOT_FOUND";
      }

      const bottlesPerCrate = product.bottlesPerCrate;

      if (
        !Number.isSafeInteger(bottlesPerCrate) ||
        bottlesPerCrate <= 0 ||
        looseBottles >= bottlesPerCrate
      ) {
        return "INVALID_QUANTITY";
      }

      const existing = await tx.vehicleLoadStandard.findUnique({
        where: {
          vehicleId_productId: {
            vehicleId,
            productId,
          },
        },
      });

      if (
        existing &&
        existing.crates === crates &&
        existing.looseBottles === looseBottles &&
        existing.bottlesPerCrate === bottlesPerCrate
      ) {
        return "UNCHANGED";
      }

      const standard = await tx.vehicleLoadStandard.upsert({
        where: {
          vehicleId_productId: {
            vehicleId,
            productId,
          },
        },
        create: {
          vehicleId,
          productId,
          crates,
          looseBottles,
          bottlesPerCrate,
        },
        update: {
          crates,
          looseBottles,
          bottlesPerCrate,
        },
      });

      await tx.vehicleLoadStandardHistory.create({
        data: {
          vehicleId,
          productId,
          oldCrates: existing?.crates ?? null,
          oldLooseBottles: existing?.looseBottles ?? null,
          oldBottlesPerCrate: existing?.bottlesPerCrate ?? null,
          newCrates: standard.crates,
          newLooseBottles: standard.looseBottles,
          newBottlesPerCrate: standard.bottlesPerCrate,
          changedById: user.id,
          note: note || null,
        },
      });

      await tx.activityLog.create({
        data: {
          userId: user.id,
          seasonalWorkerId: user.seasonalWorkerId ?? null,
          seasonalAssignmentId: user.seasonalAssignmentId ?? null,
          action: "WINE_VEHICLE_LOAD_STANDARD_UPDATED",
          entityType: "VEHICLE_LOAD_STANDARD",
          entityId: standard.id,
          details: {
            vehicleId,
            vehicleName: vehicle.name,
            productId,
            productName: product.name,
            oldCrates: existing?.crates ?? null,
            oldLooseBottles: existing?.looseBottles ?? null,
            oldBottlesPerCrate: existing?.bottlesPerCrate ?? null,
            newCrates: standard.crates,
            newLooseBottles: standard.looseBottles,
            newBottlesPerCrate: standard.bottlesPerCrate,
            note: note || null,
          },
        },
      });

      return "UPDATED";
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      redirect(`${page}?error=conflict`);
    }

    throw error;
  }

  if (result === "NOT_FOUND") {
    redirect(`${page}?error=not-found`);
  }

  if (result === "INVALID_QUANTITY") {
    redirect(`${page}?error=invalid-quantity`);
  }

  revalidatePath(page);
  revalidatePath("/wine");
  revalidatePath("/wine/vehicles");

  redirect(
    result === "UNCHANGED"
      ? `${page}?success=unchanged`
      : `${page}?success=updated`,
  );
}
