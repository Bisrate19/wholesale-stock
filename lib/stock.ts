
import { db } from "./db";

type ReceiveInput = {
  productId: string;
  locationId: string;
  crates: number;
  bottles: number;
  createdById: string;
  seasonalWorkerId?: string | null;
  seasonalAssignmentId?: string | null;
  note?: string;
};

const MAX_DB_INT = 2_147_483_647;

export async function receiveStock(input: ReceiveInput) {
  const {
    productId,
    locationId,
    crates,
    bottles,
    createdById,
    seasonalWorkerId,
    seasonalAssignmentId,
    note,
  } = input;

  // Validate quantity inputs.
  if (
    !Number.isSafeInteger(crates) ||
    !Number.isSafeInteger(bottles) ||
    crates < 0 ||
    bottles < 0
  ) {
    throw new Error("Crates and bottles must be whole numbers, 0 or more.");
  }

  if (!productId || !locationId) {
    throw new Error("Please select a product and warehouse.");
  }

  if (!createdById) {
    throw new Error("An authenticated user is required.");
  }

  // Seasonal worker identity must be complete.
  if (Boolean(seasonalWorkerId) !== Boolean(seasonalAssignmentId)) {
    throw new Error("Incomplete seasonal worker identity.");
  }

  return db.$transaction(async (tx) => {
    // Verify that the seasonal worker is still assigned to the shared account.
    if (seasonalWorkerId && seasonalAssignmentId) {
      const assignment = await tx.seasonalWorkerAssignment.findFirst({
        where: {
          id: seasonalAssignmentId,
          workerId: seasonalWorkerId,
          accountUserId: createdById,
          endedAt: null,
          worker: {
            active: true,
          },
          accountUser: {
            active: true,
            role: "SEASONAL_WORKER",
          },
        },
        select: {
          id: true,
        },
      });

      if (!assignment) {
        throw new Error(
          "The seasonal worker assignment is no longer active."
        );
      }
    }

    // Only active products can receive stock.
    const product = await tx.product.findFirst({
      where: {
        id: productId,
        active: true,
      },
    });

    if (!product) {
      throw new Error("Product not found or inactive.");
    }

    // Validate product crate configuration.
    if (
      !Number.isSafeInteger(product.bottlesPerCrate) ||
      product.bottlesPerCrate <= 0
    ) {
      throw new Error("Invalid bottles-per-crate configuration.");
    }

    // Only active warehouse locations can receive stock.
    const location = await tx.location.findFirst({
      where: {
        id: locationId,
        type: "WAREHOUSE",
        active: true,
      },
      select: {
        id: true,
        name: true,
      },
    });

    if (!location) {
      throw new Error("Invalid or inactive warehouse location.");
    }

    // Convert crates and extra bottles into total bottles.
    const total = crates * product.bottlesPerCrate + bottles;

    if (
      !Number.isSafeInteger(total) ||
      total <= 0 ||
      total > MAX_DB_INT
    ) {
      throw new Error("Invalid or excessive stock quantity.");
    }

    // Check whether the existing balance can safely be increased.
    const existingLevel = await tx.stockLevel.findUnique({
      where: {
        productId_locationId: {
          productId,
          locationId,
        },
      },
    });

    if (
      existingLevel &&
      existingLevel.quantity > MAX_DB_INT - total
    ) {
      throw new Error(
        "Stock balance would exceed the maximum allowed quantity."
      );
    }

    // Record the stock movement.
    const movement = await tx.stockMovement.create({
      data: {
        type: "RECEIVE",
        quantity: total,
        note,
        productId,
        toLocationId: locationId,
        createdById,
      },
    });

    // Update the warehouse stock balance.
    await tx.stockLevel.upsert({
      where: {
        productId_locationId: {
          productId,
          locationId,
        },
      },
      update: {
        quantity: {
          increment: total,
        },
      },
      create: {
        productId,
        locationId,
        quantity: total,
      },
    });

    // Record who performed the receiving and, when applicable,
    // which seasonal worker was using the shared account.
    await tx.activityLog.create({
      data: {
        userId: createdById,
        seasonalWorkerId: seasonalWorkerId ?? null,
        seasonalAssignmentId: seasonalAssignmentId ?? null,
        action: "STOCK_RECEIVED",
        entityType: "STOCK_MOVEMENT",
        entityId: movement.id,
        details: {
          productId,
          productName: product.name,
          locationId,
          locationName: location.name,
          crates,
          bottles,
          totalBottles: total,
          bottlesPerCrate: product.bottlesPerCrate,
          note: note ?? null,
        },
      },
    });

    return total;
  });
}
