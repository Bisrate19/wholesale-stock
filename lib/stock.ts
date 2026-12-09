
import { randomUUID } from "node:crypto";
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

type DispatchInput = {
  productId: string;
  locationId: string;
  crates: number;
  bottles: number;
  createdById: string;
  customerName?: string;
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

// ==========================================
// STOCK DISPATCH
// ==========================================

export async function dispatchStock(input: DispatchInput) {
  const {
    productId,
    locationId,
    crates,
    bottles,
    createdById,
    customerName,
    seasonalWorkerId,
    seasonalAssignmentId,
    note,
  } = input;

  // Validate quantities.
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

  if (Boolean(seasonalWorkerId) !== Boolean(seasonalAssignmentId)) {
    throw new Error("Incomplete seasonal worker identity.");
  }

  return db.$transaction(async (tx) => {
    // Verify the seasonal worker's active assignment.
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

    // Find an active product.
    const product = await tx.product.findFirst({
      where: {
        id: productId,
        active: true,
      },
    });

    if (!product) {
      throw new Error("Product not found or inactive.");
    }

    // Validate crate configuration.
    if (
      !Number.isSafeInteger(product.bottlesPerCrate) ||
      product.bottlesPerCrate <= 0
    ) {
      throw new Error("Invalid bottles-per-crate configuration.");
    }

    // Only active warehouse locations can dispatch stock.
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

    // Convert crates and bottles into total bottles.
    const total = crates * product.bottlesPerCrate + bottles;

    if (
      !Number.isSafeInteger(total) ||
      total <= 0 ||
      total > MAX_DB_INT
    ) {
      throw new Error("Invalid or excessive dispatch quantity.");
    }

    // Atomically deduct stock only when sufficient stock exists.
    const deduction = await tx.stockLevel.updateMany({
      where: {
        productId,
        locationId,
        quantity: {
          gte: total,
        },
      },
      data: {
        quantity: {
          decrement: total,
        },
      },
    });

    if (deduction.count !== 1) {
      const currentLevel = await tx.stockLevel.findUnique({
        where: {
          productId_locationId: {
            productId,
            locationId,
          },
        },
        select: {
          quantity: true,
        },
      });

      const available = currentLevel?.quantity ?? 0;

      if (available === 0) {
        throw new Error(
          "There is no stock available for this product in the selected warehouse."
        );
      }

      throw new Error(
        `Insufficient stock. Available: ${available} bottles. Requested: ${total} bottles.`
      );
    }

    // Generate a unique dispatch reference.
    const referenceNo =
      `DSP-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;

    const confirmedAt = new Date();

    // Create the confirmed dispatch.
    const dispatch = await tx.dispatch.create({
      data: {
        referenceNo,
        customerName: customerName?.trim() || null,
        note: note?.trim() || null,
        status: "CONFIRMED",
        createdById,
        confirmedById: createdById,
        confirmedAt,
      },
    });

    // Create the dispatch item.
    await tx.dispatchItem.create({
      data: {
        dispatchId: dispatch.id,
        productId,
        quantity: total,
      },
    });

    // Record the stock movement.
    const movement = await tx.stockMovement.create({
      data: {
        type: "DISPATCH",
        quantity: total,
        note: note?.trim() || null,
        productId,
        fromLocationId: locationId,
        createdById,
        dispatchId: dispatch.id,
      },
    });

    // Record audit information, including the actual seasonal worker.
    await tx.activityLog.create({
      data: {
        userId: createdById,
        seasonalWorkerId: seasonalWorkerId ?? null,
        seasonalAssignmentId: seasonalAssignmentId ?? null,
        action: "STOCK_DISPATCHED",
        entityType: "DISPATCH",
        entityId: dispatch.id,
        details: {
          referenceNo,
          productId,
          productName: product.name,
          locationId,
          locationName: location.name,
          customerName: customerName?.trim() || null,
          crates,
          bottles,
          totalBottles: total,
          bottlesPerCrate: product.bottlesPerCrate,
          movementId: movement.id,
          note: note?.trim() || null,
        },
      },
    });

    return {
      dispatchId: dispatch.id,
      referenceNo,
      totalBottles: total,
    };
  });
}

type MultiDispatchItemInput = {
  productId: string;
  crates: number;
  bottles: number;
};

type MultiDispatchInput = {
  items: MultiDispatchItemInput[];
  locationId: string;
  createdById: string;
  customerName?: string;
  seasonalWorkerId?: string | null;
  seasonalAssignmentId?: string | null;
  note?: string;
};

export async function dispatchMultipleStock(input: MultiDispatchInput) {
  const {
    items,
    locationId,
    createdById,
    customerName,
    seasonalWorkerId,
    seasonalAssignmentId,
    note,
  } = input;

  if (!createdById || !locationId) {
    throw new Error("Please select a warehouse and authenticate the user.");
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Add at least one product to the dispatch.");
  }

  if (Boolean(seasonalWorkerId) !== Boolean(seasonalAssignmentId)) {
    throw new Error("Incomplete seasonal worker identity.");
  }

  // Validate every submitted row before starting the transaction.
  const productIds = new Set<string>();

  for (const item of items) {
    if (!item.productId) {
      throw new Error("Select a product for every dispatch row.");
    }

    if (productIds.has(item.productId)) {
      throw new Error("A product can only appear once in one dispatch.");
    }

    productIds.add(item.productId);

    if (
      !Number.isSafeInteger(item.crates) ||
      !Number.isSafeInteger(item.bottles) ||
      item.crates < 0 ||
      item.bottles < 0
    ) {
      throw new Error("Crates and bottles must be whole numbers, 0 or more.");
    }

    if (item.crates === 0 && item.bottles === 0) {
      throw new Error("Every selected product must have a quantity.");
    }
  }

  return db.$transaction(async (tx) => {
    // Recheck seasonal assignment inside the transaction.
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
        select: { id: true },
      });

      if (!assignment) {
        throw new Error(
          "The seasonal worker assignment is no longer active.",
        );
      }
    }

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
      throw new Error("Invalid or inactive warehouse.");
    }

    // Ordinary dispatch must not include wine products.
    const products = await tx.product.findMany({
      where: {
        id: { in: [...productIds] },
        active: true,
        isWine: false,
      },
      select: {
        id: true,
        name: true,
        bottlesPerCrate: true,
      },
    });

    if (products.length !== productIds.size) {
      throw new Error(
        "One or more products are unavailable or belong to the wine workflow.",
      );
    }

    const productMap = new Map(
      products.map((product) => [product.id, product]),
    );

    const preparedItems = items.map((item) => {
      const product = productMap.get(item.productId);

      if (!product) {
        throw new Error("A selected product could not be found.");
      }

      if (
        !Number.isSafeInteger(product.bottlesPerCrate) ||
        product.bottlesPerCrate <= 0
      ) {
        throw new Error(
          `Invalid bottles-per-crate configuration for ${product.name}.`,
        );
      }

      const total =
        item.crates * product.bottlesPerCrate + item.bottles;

      if (
        !Number.isSafeInteger(total) ||
        total <= 0 ||
        total > MAX_DB_INT
      ) {
        throw new Error(`Invalid quantity for ${product.name}.`);
      }

      return {
        product,
        crates: item.crates,
        bottles: item.bottles,
        total,
      };
    });

    // Create one dispatch record for the complete customer order.
    const referenceNo =
      `DSP-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;

    const confirmedAt = new Date();

    const dispatch = await tx.dispatch.create({
      data: {
        referenceNo,
        customerName: customerName?.trim() || null,
        note: note?.trim() || null,
        status: "CONFIRMED",
        createdById,
        confirmedById: createdById,
        confirmedAt,
      },
    });

    const movementDetails = [];

    // Every deduction is part of this same database transaction.
    for (const item of preparedItems) {
      const deduction = await tx.stockLevel.updateMany({
        where: {
          productId: item.product.id,
          locationId,
          quantity: {
            gte: item.total,
          },
        },
        data: {
          quantity: {
            decrement: item.total,
          },
        },
      });

      if (deduction.count !== 1) {
        const currentLevel = await tx.stockLevel.findUnique({
          where: {
            productId_locationId: {
              productId: item.product.id,
              locationId,
            },
          },
          select: { quantity: true },
        });

        const available = currentLevel?.quantity ?? 0;

        if (available === 0) {
          throw new Error(
            `No stock is available for ${item.product.name} in this warehouse.`,
          );
        }

       const crateSize = item.product.bottlesPerCrate;

const availableCrates = Math.floor(available / crateSize);
const availableBottles = available % crateSize;

const requestedCrates = Math.floor(item.total / crateSize);
const requestedBottles = item.total % crateSize;

throw new Error(
  `Insufficient stock for ${item.product.name}. Available: ${availableCrates} crates and ${availableBottles} bottles; requested: ${requestedCrates} crates and ${requestedBottles} bottles.`,
);
      }

      await tx.dispatchItem.create({
        data: {
          dispatchId: dispatch.id,
          productId: item.product.id,
          quantity: item.total,
        },
      });

      const movement = await tx.stockMovement.create({
        data: {
          type: "DISPATCH",
          quantity: item.total,
          note: note?.trim() || null,
          productId: item.product.id,
          fromLocationId: locationId,
          createdById,
          dispatchId: dispatch.id,
        },
      });

      movementDetails.push({
        productId: item.product.id,
        productName: item.product.name,
        crates: item.crates,
        bottles: item.bottles,
        bottlesPerCrate: item.product.bottlesPerCrate,
        totalBottles: item.total,
        movementId: movement.id,
      });
    }

    // One audit record identifies the complete order and its performer.
    await tx.activityLog.create({
      data: {
        userId: createdById,
        seasonalWorkerId: seasonalWorkerId ?? null,
        seasonalAssignmentId: seasonalAssignmentId ?? null,
        action: "STOCK_DISPATCHED",
        entityType: "DISPATCH",
        entityId: dispatch.id,
        details: {
          referenceNo,
          locationId,
          locationName: location.name,
          customerName: customerName?.trim() || null,
          items: movementDetails,
          totalProducts: movementDetails.length,
          totalBottles: movementDetails.reduce(
            (sum, item) => sum + item.totalBottles,
            0,
          ),
          note: note?.trim() || null,
        },
      },
    });

    return {
      dispatchId: dispatch.id,
      referenceNo,
      totalProducts: movementDetails.length,
      totalBottles: movementDetails.reduce(
        (sum, item) => sum + item.totalBottles,
        0,
      ),
    };
  });
}
