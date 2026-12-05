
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

  if (
    !Number.isInteger(crates) ||
    !Number.isInteger(bottles) ||
    crates < 0 ||
    bottles < 0
  ) {
    throw new Error("Crates and bottles must be whole numbers, 0 or more.");
  }

  if (!createdById) {
    throw new Error("An authenticated user is required.");
  }

  if (Boolean(seasonalWorkerId) !== Boolean(seasonalAssignmentId)) {
    throw new Error("Incomplete seasonal worker identity.");
  }

  return db.$transaction(async (tx) => {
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
        throw new Error("The seasonal worker assignment is no longer active.");
      }
    }

    const product = await tx.product.findUniqueOrThrow({
      where: { id: productId },
    });

    const location = await tx.location.findFirst({
      where: {
        id: locationId,
        type: "WAREHOUSE",
      },
      select: {
        id: true,
        name: true,
      },
    });

    if (!location) {
      throw new Error("Invalid warehouse location.");
    }

    const total = crates * product.bottlesPerCrate + bottles;

    if (total <= 0) {
      throw new Error("Enter a quantity greater than zero.");
    }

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

    await tx.stockLevel.upsert({
      where: {
        productId_locationId: {
          productId,
          locationId,
        },
      },
      update: {
        quantity: { increment: total },
      },
      create: {
        productId,
        locationId,
        quantity: total,
      },
    });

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
