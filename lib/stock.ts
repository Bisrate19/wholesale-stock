
import { randomUUID } from "node:crypto";
import { db } from "./db";

type ReceiveInput = {
  productId: string;
  locationId: string;
  crates: number;
  bottles: number;
  createdById: string;
  supplierName?: string;
  driverName?: string;
  seasonalWorkerId?: string | null;
  seasonalAssignmentId?: string | null;
  note?: string;
};

type MultiReceiveItemInput = {
  productId: string;
  crates: number;
  bottles: number;
};

type MultiReceiveInput = {
  items: MultiReceiveItemInput[];
  locationId: string;
  createdById: string;
  supplierName?: string;
  driverName?: string;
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
  driverName?: string;
  seasonalWorkerId?: string | null;
  seasonalAssignmentId?: string | null;
  note?: string;
};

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
  driverName?: string;
  seasonalWorkerId?: string | null;
  seasonalAssignmentId?: string | null;
  note?: string;
};

type StockAdjustmentRequestInput = {
  productId: string;
  locationId: string;
  quantityChange: number;
  reason: string;
  requestedById: string;
  seasonalWorkerId?: string | null;
  seasonalAssignmentId?: string | null;
};

type StockAdjustmentReviewInput = {
  adjustmentId: string;
  reviewerId: string;
  decision: "APPROVED" | "REJECTED";
  reviewNote?: string;
};

const MAX_DB_INT = 2_147_483_647;

function createReference(prefix: "RCV" | "DSP" | "ADJ") {
  return `${prefix}-${Date.now()}-${randomUUID()
    .slice(0, 8)
    .toUpperCase()}`;
}

async function verifySeasonalAssignment(
  tx: Parameters<Parameters<typeof db.$transaction>[0]>[0],
  input: {
    createdById: string;
    seasonalWorkerId?: string | null;
    seasonalAssignmentId?: string | null;
  },
) {
  const {
    createdById,
    seasonalWorkerId,
    seasonalAssignmentId,
  } = input;

  if (Boolean(seasonalWorkerId) !== Boolean(seasonalAssignmentId)) {
    throw new Error("Incomplete seasonal worker identity.");
  }

  if (!seasonalWorkerId || !seasonalAssignmentId) {
    return;
  }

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
      "The seasonal worker assignment is no longer active.",
    );
  }
}

// ==========================================
// SINGLE-PRODUCT STOCK RECEIVING
// ==========================================

export async function receiveStock(input: ReceiveInput) {
  const {
    productId,
    locationId,
    crates,
    bottles,
    createdById,
    supplierName,
    driverName,
    seasonalWorkerId,
    seasonalAssignmentId,
    note,
  } = input;

  if (
    !Number.isSafeInteger(crates) ||
    !Number.isSafeInteger(bottles) ||
    crates < 0 ||
    bottles < 0
  ) {
    throw new Error(
      "Crates and bottles must be whole numbers, 0 or more.",
    );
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
    await verifySeasonalAssignment(tx, input);

    const product = await tx.product.findFirst({
      where: {
        id: productId,
        active: true,
      },
    });

    if (!product) {
      throw new Error("Product not found or inactive.");
    }

    if (
      !Number.isSafeInteger(product.bottlesPerCrate) ||
      product.bottlesPerCrate <= 0
    ) {
      throw new Error("Invalid bottles-per-crate configuration.");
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
      throw new Error("Invalid or inactive warehouse location.");
    }

    if (bottles >= product.bottlesPerCrate) {
      throw new Error(
        `Extra bottles must be fewer than ${product.bottlesPerCrate}.`,
      );
    }

    const total = crates * product.bottlesPerCrate + bottles;

    if (
      !Number.isSafeInteger(total) ||
      total <= 0 ||
      total > MAX_DB_INT
    ) {
      throw new Error("Invalid or excessive stock quantity.");
    }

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
        "Stock balance would exceed the maximum allowed quantity.",
      );
    }

    const referenceNo = createReference("RCV");
    const confirmedAt = new Date();

    const receiving = await tx.receiving.create({
      data: {
        referenceNo,
        supplierName: supplierName?.trim() || null,
        driverName: driverName?.trim() || null,
        note: note?.trim() || null,
        status: "CONFIRMED",
        createdById,
        confirmedById: createdById,
        confirmedAt,
      },
    });

    await tx.receivingItem.create({
      data: {
        receivingId: receiving.id,
        productId,
        quantity: total,
      },
    });

    const movement = await tx.stockMovement.create({
      data: {
        type: "RECEIVE",
        quantity: total,
        note: note?.trim() || null,
        productId,
        toLocationId: locationId,
        createdById,
        receivingId: receiving.id,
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

    await tx.activityLog.create({
      data: {
        userId: createdById,
        seasonalWorkerId: seasonalWorkerId ?? null,
        seasonalAssignmentId: seasonalAssignmentId ?? null,
        action: "STOCK_RECEIVED",
        entityType: "STOCK_MOVEMENT",
        entityId: movement.id,
        details: {
          referenceNo,
          receivingId: receiving.id,
          productId,
          productName: product.name,
          locationId,
          locationName: location.name,
          supplierName: supplierName?.trim() || null,
          driverName: driverName?.trim() || null,
          crates,
          bottles,
          totalBottles: total,
          bottlesPerCrate: product.bottlesPerCrate,
          note: note?.trim() || null,
        },
      },
    });

    return {
      receivingId: receiving.id,
      referenceNo,
      totalBottles: total,
    };
  });
}

// ==========================================
// MULTI-PRODUCT STOCK RECEIVING
// ==========================================

export async function receiveMultipleStock(
  input: MultiReceiveInput,
) {
  const {
    items,
    locationId,
    createdById,
    supplierName,
    driverName,
    seasonalWorkerId,
    seasonalAssignmentId,
    note,
  } = input;

  if (!createdById || !locationId) {
    throw new Error(
      "Please select a warehouse and authenticate the user.",
    );
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Add at least one product to the receiving.");
  }

  if (Boolean(seasonalWorkerId) !== Boolean(seasonalAssignmentId)) {
    throw new Error("Incomplete seasonal worker identity.");
  }

  const cleanSupplierName = supplierName?.trim() || null;
  const cleanDriverName = driverName?.trim() || null;
  const cleanNote = note?.trim() || null;

  if (cleanSupplierName && cleanSupplierName.length > 200) {
    throw new Error("Supplier name cannot exceed 200 characters.");
  }

  if (cleanDriverName && cleanDriverName.length > 200) {
    throw new Error("Driver name cannot exceed 200 characters.");
  }

  if (cleanNote && cleanNote.length > 1000) {
    throw new Error("Receiving note cannot exceed 1000 characters.");
  }

  const productIds = new Set<string>();

  for (const item of items) {
    if (!item.productId) {
      throw new Error("Select a product for every receiving row.");
    }

    if (productIds.has(item.productId)) {
      throw new Error(
        "A product can only appear once in one receiving.",
      );
    }

    productIds.add(item.productId);

    if (
      !Number.isSafeInteger(item.crates) ||
      !Number.isSafeInteger(item.bottles) ||
      item.crates < 0 ||
      item.bottles < 0
    ) {
      throw new Error(
        "Crates and bottles must be whole numbers, 0 or more.",
      );
    }

    if (item.crates === 0 && item.bottles === 0) {
      throw new Error(
        "Every selected product must have a quantity.",
      );
    }
  }

  return db.$transaction(async (tx) => {
    await verifySeasonalAssignment(tx, input);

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

    const products = await tx.product.findMany({
      where: {
        id: {
          in: [...productIds],
        },
        active: true,
      },
      select: {
        id: true,
        name: true,
        bottlesPerCrate: true,
      },
    });

    if (products.length !== productIds.size) {
      throw new Error(
        "One or more selected products are unavailable.",
      );
    }

    const productMap = new Map(
      products.map((product) => [product.id, product]),
    );

    const preparedItems = items.map((item) => {
      const product = productMap.get(item.productId);

      if (!product) {
        throw new Error(
          "A selected product could not be found.",
        );
      }

      if (
        !Number.isSafeInteger(product.bottlesPerCrate) ||
        product.bottlesPerCrate <= 0
      ) {
        throw new Error(
          `Invalid bottles-per-crate configuration for ${product.name}.`,
        );
      }

      if (item.bottles >= product.bottlesPerCrate) {
        throw new Error(
          `Extra bottles for ${product.name} must be fewer than ${product.bottlesPerCrate}.`,
        );
      }

      const total =
        item.crates * product.bottlesPerCrate + item.bottles;

      if (
        !Number.isSafeInteger(total) ||
        total <= 0 ||
        total > MAX_DB_INT
      ) {
        throw new Error(
          `Invalid quantity for ${product.name}.`,
        );
      }

      return {
        product,
        crates: item.crates,
        bottles: item.bottles,
        total,
      };
    });

    // Check every stock balance before creating the receiving.
    for (const item of preparedItems) {
      const existingLevel = await tx.stockLevel.findUnique({
        where: {
          productId_locationId: {
            productId: item.product.id,
            locationId,
          },
        },
        select: {
          quantity: true,
        },
      });

      if (
        existingLevel &&
        existingLevel.quantity > MAX_DB_INT - item.total
      ) {
        throw new Error(
          `Stock balance for ${item.product.name} would exceed the maximum allowed quantity.`,
        );
      }
    }

    // One reference and one parent record for the entire delivery.
    const referenceNo = createReference("RCV");
    const confirmedAt = new Date();

    const receiving = await tx.receiving.create({
      data: {
        referenceNo,
        supplierName: cleanSupplierName,
        driverName: cleanDriverName,
        note: cleanNote,
        status: "CONFIRMED",
        createdById,
        confirmedById: createdById,
        confirmedAt,
      },
    });

    const movementDetails: {
      productId: string;
      productName: string;
      crates: number;
      bottles: number;
      bottlesPerCrate: number;
      totalBottles: number;
      movementId: string;
    }[] = [];

    // Every item is saved inside the same database transaction.
    for (const item of preparedItems) {
      await tx.receivingItem.create({
        data: {
          receivingId: receiving.id,
          productId: item.product.id,
          quantity: item.total,
        },
      });

      const movement = await tx.stockMovement.create({
        data: {
          type: "RECEIVE",
          quantity: item.total,
          note: cleanNote,
          productId: item.product.id,
          toLocationId: locationId,
          createdById,
          receivingId: receiving.id,
        },
      });

      await tx.stockLevel.upsert({
        where: {
          productId_locationId: {
            productId: item.product.id,
            locationId,
          },
        },
        update: {
          quantity: {
            increment: item.total,
          },
        },
        create: {
          productId: item.product.id,
          locationId,
          quantity: item.total,
        },
      });

      // Keep one activity log per movement so receiving history
      // can continue identifying the actual receiving employee.
      await tx.activityLog.create({
        data: {
          userId: createdById,
          seasonalWorkerId: seasonalWorkerId ?? null,
          seasonalAssignmentId: seasonalAssignmentId ?? null,
          action: "STOCK_RECEIVED",
          entityType: "STOCK_MOVEMENT",
          entityId: movement.id,
          details: {
            referenceNo,
            receivingId: receiving.id,
            productId: item.product.id,
            productName: item.product.name,
            locationId,
            locationName: location.name,
            supplierName: cleanSupplierName,
            driverName: cleanDriverName,
            crates: item.crates,
            bottles: item.bottles,
            totalBottles: item.total,
            bottlesPerCrate: item.product.bottlesPerCrate,
            note: cleanNote,
          },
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

    return {
      receivingId: receiving.id,
      referenceNo,
      totalProducts: movementDetails.length,
      totalBottles: movementDetails.reduce(
        (sum, item) => sum + item.totalBottles,
        0,
      ),
    };
  });
}

// ==========================================
// SINGLE-PRODUCT STOCK DISPATCH
// ==========================================

export async function dispatchStock(input: DispatchInput) {
  const {
    productId,
    locationId,
    crates,
    bottles,
    createdById,
    customerName,
    driverName,
    seasonalWorkerId,
    seasonalAssignmentId,
    note,
  } = input;

  if (
    !Number.isSafeInteger(crates) ||
    !Number.isSafeInteger(bottles) ||
    crates < 0 ||
    bottles < 0
  ) {
    throw new Error(
      "Crates and bottles must be whole numbers, 0 or more.",
    );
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
    await verifySeasonalAssignment(tx, input);

    const product = await tx.product.findFirst({
      where: {
        id: productId,
        active: true,
      },
    });

    if (!product) {
      throw new Error("Product not found or inactive.");
    }

    if (
      !Number.isSafeInteger(product.bottlesPerCrate) ||
      product.bottlesPerCrate <= 0
    ) {
      throw new Error("Invalid bottles-per-crate configuration.");
    }

    if (bottles >= product.bottlesPerCrate) {
      throw new Error(
        `Extra bottles must be fewer than ${product.bottlesPerCrate}.`,
      );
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
      throw new Error("Invalid or inactive warehouse location.");
    }

    const total = crates * product.bottlesPerCrate + bottles;

    if (
      !Number.isSafeInteger(total) ||
      total <= 0 ||
      total > MAX_DB_INT
    ) {
      throw new Error("Invalid or excessive dispatch quantity.");
    }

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
          "There is no stock available for this product in the selected warehouse.",
        );
      }

      const availableCrates = Math.floor(
        available / product.bottlesPerCrate,
      );
      const availableBottles =
        available % product.bottlesPerCrate;

      const requestedCrates = Math.floor(
        total / product.bottlesPerCrate,
      );
      const requestedBottles =
        total % product.bottlesPerCrate;

      throw new Error(
        `Insufficient stock. Available: ${
          availableCrates > 0 ? `${availableCrates} crates` : ""
        }${
          availableCrates > 0 && availableBottles > 0
            ? " and "
            : ""
        }${
          availableBottles > 0
            ? `${availableBottles} extra bottles`
            : ""
        }; requested: ${
          requestedCrates > 0 ? `${requestedCrates} crates` : ""
        }${
          requestedCrates > 0 && requestedBottles > 0
            ? " and "
            : ""
        }${
          requestedBottles > 0
            ? `${requestedBottles} extra bottles`
            : ""
        }.`,
      );
    }

    const referenceNo = createReference("DSP");
    const confirmedAt = new Date();

    const dispatch = await tx.dispatch.create({
      data: {
        referenceNo,
        customerName: customerName?.trim() || null,
        driverName: driverName?.trim() || null,
        note: note?.trim() || null,
        status: "CONFIRMED",
        createdById,
        confirmedById: createdById,
        confirmedAt,
      },
    });

    await tx.dispatchItem.create({
      data: {
        dispatchId: dispatch.id,
        productId,
        quantity: total,
      },
    });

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
          driverName: driverName?.trim() || null,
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

// ==========================================
// MULTI-PRODUCT STOCK DISPATCH
// ==========================================

export async function dispatchMultipleStock(
  input: MultiDispatchInput,
) {
  const {
    items,
    locationId,
    createdById,
    customerName,
    driverName,
    seasonalWorkerId,
    seasonalAssignmentId,
    note,
  } = input;

  if (!createdById || !locationId) {
    throw new Error(
      "Please select a warehouse and authenticate the user.",
    );
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Add at least one product to the dispatch.");
  }

  if (Boolean(seasonalWorkerId) !== Boolean(seasonalAssignmentId)) {
    throw new Error("Incomplete seasonal worker identity.");
  }

  const productIds = new Set<string>();

  for (const item of items) {
    if (!item.productId) {
      throw new Error("Select a product for every dispatch row.");
    }

    if (productIds.has(item.productId)) {
      throw new Error(
        "A product can only appear once in one dispatch.",
      );
    }

    productIds.add(item.productId);

    if (
      !Number.isSafeInteger(item.crates) ||
      !Number.isSafeInteger(item.bottles) ||
      item.crates < 0 ||
      item.bottles < 0
    ) {
      throw new Error(
        "Crates and bottles must be whole numbers, 0 or more.",
      );
    }

    if (item.crates === 0 && item.bottles === 0) {
      throw new Error(
        "Every selected product must have a quantity.",
      );
    }
  }

  return db.$transaction(async (tx) => {
    await verifySeasonalAssignment(tx, input);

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

    const products = await tx.product.findMany({
      where: {
        id: {
          in: [...productIds],
        },
        active: true,
      },
      select: {
        id: true,
        name: true,
        bottlesPerCrate: true,
      },
    });

    if (products.length !== productIds.size) {
      throw new Error(
        "One or more selected products are unavailable.",
      );
    }

    const productMap = new Map(
      products.map((product) => [product.id, product]),
    );

    const preparedItems = items.map((item) => {
      const product = productMap.get(item.productId);

      if (!product) {
        throw new Error(
          "A selected product could not be found.",
        );
      }

      if (
        !Number.isSafeInteger(product.bottlesPerCrate) ||
        product.bottlesPerCrate <= 0
      ) {
        throw new Error(
          `Invalid bottles-per-crate configuration for ${product.name}.`,
        );
      }

      if (item.bottles >= product.bottlesPerCrate) {
        throw new Error(
          `Extra bottles for ${product.name} must be fewer than ${product.bottlesPerCrate}.`,
        );
      }

      const total =
        item.crates * product.bottlesPerCrate + item.bottles;

      if (
        !Number.isSafeInteger(total) ||
        total <= 0 ||
        total > MAX_DB_INT
      ) {
        throw new Error(
          `Invalid quantity for ${product.name}.`,
        );
      }

      return {
        product,
        crates: item.crates,
        bottles: item.bottles,
        total,
      };
    });

    const referenceNo = createReference("DSP");
    const confirmedAt = new Date();

    const dispatch = await tx.dispatch.create({
      data: {
        referenceNo,
        customerName: customerName?.trim() || null,
        driverName: driverName?.trim() || null,
        note: note?.trim() || null,
        status: "CONFIRMED",
        createdById,
        confirmedById: createdById,
        confirmedAt,
      },
    });

    const movementDetails: {
      productId: string;
      productName: string;
      crates: number;
      bottles: number;
      bottlesPerCrate: number;
      totalBottles: number;
      movementId: string;
    }[] = [];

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
          select: {
            quantity: true,
          },
        });

        const available = currentLevel?.quantity ?? 0;

        if (available === 0) {
          throw new Error(
            `No stock is available for ${item.product.name} in this warehouse.`,
          );
        }

        const crateSize = item.product.bottlesPerCrate;

        const availableCrates = Math.floor(
          available / crateSize,
        );
        const availableBottles = available % crateSize;

        const requestedCrates = Math.floor(
          item.total / crateSize,
        );
        const requestedBottles = item.total % crateSize;

        throw new Error(
          `Insufficient stock for ${item.product.name}. Available: ${
            availableCrates > 0
              ? `${availableCrates} crates`
              : ""
          }${
            availableCrates > 0 && availableBottles > 0
              ? " and "
              : ""
          }${
            availableBottles > 0
              ? `${availableBottles} extra bottles`
              : ""
          }; requested: ${
            requestedCrates > 0
              ? `${requestedCrates} crates`
              : ""
          }${
            requestedCrates > 0 && requestedBottles > 0
              ? " and "
              : ""
          }${
            requestedBottles > 0
              ? `${requestedBottles} extra bottles`
              : ""
          }.`,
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
          driverName: driverName?.trim() || null,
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

// ==========================================
// STOCK ADJUSTMENT REQUEST
// ==========================================

export async function requestStockAdjustment(
  input: StockAdjustmentRequestInput,
) {
  const {
    productId,
    locationId,
    quantityChange,
    reason,
    requestedById,
    seasonalWorkerId,
    seasonalAssignmentId,
  } = input;

  if (!productId || !locationId || !requestedById) {
    throw new Error(
      "Product, warehouse and requester are required.",
    );
  }

  if (
    !Number.isSafeInteger(quantityChange) ||
    quantityChange === 0 ||
    Math.abs(quantityChange) > MAX_DB_INT
  ) {
    throw new Error(
      "Adjustment quantity must be a non-zero whole number.",
    );
  }

  const cleanReason = reason.trim();

  if (!cleanReason) {
    throw new Error(
      "Please provide a reason for this adjustment.",
    );
  }

  if (cleanReason.length > 1000) {
    throw new Error(
      "Adjustment reason cannot exceed 1000 characters.",
    );
  }

  return db.$transaction(async (tx) => {
    await verifySeasonalAssignment(tx, {
      createdById: requestedById,
      seasonalWorkerId,
      seasonalAssignmentId,
    });

    const requester = await tx.user.findFirst({
      where: {
        id: requestedById,
        active: true,
      },
      select: {
        id: true,
      },
    });

    if (!requester) {
      throw new Error(
        "The requesting user is not active or does not exist.",
      );
    }

    const product = await tx.product.findFirst({
      where: {
        id: productId,
        active: true,
      },
      select: {
        id: true,
        name: true,
      },
    });

    if (!product) {
      throw new Error("Product not found or inactive.");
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
      throw new Error(
        "Invalid or inactive warehouse location.",
      );
    }

    const referenceNo = createReference("ADJ");

    const adjustment = await tx.stockAdjustment.create({
      data: {
        referenceNo,
        productId,
        locationId,
        quantityChange,
        reason: cleanReason,
        requesterId: requestedById,
        seasonalWorkerId: seasonalWorkerId ?? null,
        seasonalAssignmentId: seasonalAssignmentId ?? null,
      },
    });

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

    await tx.activityLog.create({
      data: {
        userId: requestedById,
        seasonalWorkerId: seasonalWorkerId ?? null,
        seasonalAssignmentId: seasonalAssignmentId ?? null,
        action: "STOCK_ADJUSTMENT_REQUESTED",
        entityType: "STOCK_ADJUSTMENT",
        entityId: adjustment.id,
        details: {
          referenceNo,
          productId,
          productName: product.name,
          locationId,
          locationName: location.name,
          currentQuantity: currentLevel?.quantity ?? 0,
          quantityChange,
          reason: cleanReason,
          status: "PENDING",
        },
      },
    });

    return {
      adjustmentId: adjustment.id,
      referenceNo,
      status: adjustment.status,
    };
  });
}

// ==========================================
// OWNER APPROVAL / REJECTION
// ==========================================

export async function reviewStockAdjustment(
  input: StockAdjustmentReviewInput,
) {
  const {
    adjustmentId,
    reviewerId,
    decision,
    reviewNote,
  } = input;

  if (!adjustmentId || !reviewerId) {
    throw new Error(
      "Adjustment and reviewer are required.",
    );
  }

  if (
    decision !== "APPROVED" &&
    decision !== "REJECTED"
  ) {
    throw new Error("Invalid adjustment decision.");
  }

  const cleanReviewNote = reviewNote?.trim() || null;

  if (
    cleanReviewNote &&
    cleanReviewNote.length > 1000
  ) {
    throw new Error(
      "Review note cannot exceed 1000 characters.",
    );
  }

  return db.$transaction(async (tx) => {
    // Verify that the reviewer is an active account.
    const reviewer = await tx.user.findFirst({
      where: {
        id: reviewerId,
        active: true,
      },
      select: {
        id: true,
        name: true,
        role: true,
      },
    });

    if (!reviewer) {
      throw new Error(
        "Reviewer account is not active or does not exist.",
      );
    }

    // OWNER can always review. Other accounts need an explicit grant.
    if (reviewer.role !== "OWNER") {
      const permissionGrant = await tx.userPermission.findUnique({
        where: {
          userId_permission: {
            userId: reviewerId,
            permission: "STOCK_ADJUSTMENT_APPROVE",
          },
        },
        select: {
          userId: true,
        },
      });

      if (!permissionGrant) {
        throw new Error(
          "You do not have permission to review stock adjustments.",
        );
      }
    }

    const adjustment = await tx.stockAdjustment.findUnique({
      where: {
        id: adjustmentId,
      },
      include: {
        product: {
          select: {
            id: true,
            name: true,
          },
        },
        location: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!adjustment) {
      throw new Error(
        "Stock adjustment request not found.",
      );
    }

    if (adjustment.status !== "PENDING") {
      throw new Error(
        "This adjustment has already been reviewed.",
      );
    }

    // Claim the pending request.
    // If any later operation fails, the transaction rolls back.
    const claimed = await tx.stockAdjustment.updateMany({
      where: {
        id: adjustmentId,
        status: "PENDING",
      },
      data: {
        status: decision,
        reviewerId,
        reviewedAt: new Date(),
        reviewNote: cleanReviewNote,
      },
    });

    if (claimed.count !== 1) {
      throw new Error(
        "This adjustment has already been reviewed. Refresh and try again.",
      );
    }

    let movementId: string | null = null;

    if (decision === "APPROVED") {
      const change = adjustment.quantityChange;
      const absoluteChange = Math.abs(change);

      if (
        !Number.isSafeInteger(absoluteChange) ||
        absoluteChange <= 0 ||
        absoluteChange > MAX_DB_INT
      ) {
        throw new Error(
          "Invalid adjustment quantity.",
        );
      }

      if (change > 0) {
        // Increase stock without exceeding the database integer limit.
        const updated = await tx.stockLevel.updateMany({
          where: {
            productId: adjustment.productId,
            locationId: adjustment.locationId,
            quantity: {
              lte: MAX_DB_INT - absoluteChange,
            },
          },
          data: {
            quantity: {
              increment: absoluteChange,
            },
          },
        });

        if (updated.count === 0) {
          const existingLevel = await tx.stockLevel.findUnique({
            where: {
              productId_locationId: {
                productId: adjustment.productId,
                locationId: adjustment.locationId,
              },
            },
            select: {
              quantity: true,
            },
          });

          if (existingLevel) {
            throw new Error(
              "Adjusted stock would exceed the maximum allowed quantity.",
            );
          }

          await tx.stockLevel.create({
            data: {
              productId: adjustment.productId,
              locationId: adjustment.locationId,
              quantity: absoluteChange,
            },
          });
        }
      } else {
        // Decrease stock only when sufficient quantity exists.
        const deduction = await tx.stockLevel.updateMany({
          where: {
            productId: adjustment.productId,
            locationId: adjustment.locationId,
            quantity: {
              gte: absoluteChange,
            },
          },
          data: {
            quantity: {
              decrement: absoluteChange,
            },
          },
        });

        if (deduction.count !== 1) {
          throw new Error(
            `Insufficient stock to approve this adjustment. At least ${absoluteChange} bottles must be available.`,
          );
        }
      }

      // Record the adjustment movement.
      // Movement quantity remains positive; direction is represented
      // by fromLocationId or toLocationId.
      const movement = await tx.stockMovement.create({
        data: {
          type: "ADJUSTMENT",
          quantity: absoluteChange,
          note: `Adjustment ${adjustment.referenceNo}: ${adjustment.reason}`,
          productId: adjustment.productId,
          ...(change > 0
            ? {
                toLocationId: adjustment.locationId,
              }
            : {
                fromLocationId: adjustment.locationId,
              }),
          createdById: reviewerId,
        },
      });

      movementId = movement.id;

      await tx.stockAdjustment.update({
        where: {
          id: adjustment.id,
        },
        data: {
          movementId: movement.id,
        },
      });
    }

    await tx.activityLog.create({
      data: {
        userId: reviewerId,
        action:
          decision === "APPROVED"
            ? "STOCK_ADJUSTMENT_APPROVED"
            : "STOCK_ADJUSTMENT_REJECTED",
        entityType: "STOCK_ADJUSTMENT",
        entityId: adjustment.id,
        details: {
          referenceNo: adjustment.referenceNo,
          productId: adjustment.productId,
          productName: adjustment.product.name,
          locationId: adjustment.locationId,
          locationName: adjustment.location.name,
          quantityChange: adjustment.quantityChange,
          reason: adjustment.reason,
          decision,
          reviewNote: cleanReviewNote,
          movementId,
          requestedById: adjustment.requesterId,
          seasonalWorkerId: adjustment.seasonalWorkerId,
          seasonalAssignmentId:
            adjustment.seasonalAssignmentId,
        },
      },
    });

    return {
      adjustmentId: adjustment.id,
      referenceNo: adjustment.referenceNo,
      status: decision,
      movementId,
    };
  });
}
