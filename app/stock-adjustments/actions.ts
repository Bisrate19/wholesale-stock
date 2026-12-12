
"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import {
  requestStockAdjustment,
  reviewStockAdjustment,
} from "@/lib/stock";
import { requirePermission } from "@/lib/require-auth";

async function getActiveWarehouseId() {
  const warehouses = await db.location.findMany({
    where: {
      type: "WAREHOUSE",
      active: true,
    },
    select: {
      id: true,
    },
  });

  if (warehouses.length !== 1) {
    throw new Error(
      warehouses.length === 0
        ? "No active warehouse is configured."
        : "More than one active warehouse exists. Please contact the owner.",
    );
  }

  return warehouses[0].id;
}

// ==========================================
// REQUEST STOCK ADJUSTMENT
// ==========================================

export async function requestAdjustmentAction(
  formData: FormData,
) {
  const user = await requirePermission(
    "stock:adjustment:request",
  );

  const productId = String(
    formData.get("productId") ?? "",
  ).trim();

  const quantityChange = Number(
    formData.get("quantityChange"),
  );

  const reason = String(
    formData.get("reason") ?? "",
  ).trim();

  if (!productId) {
    redirect(
      "/stock-adjustments?error=Please+select+a+product.",
    );
  }

  if (
    !Number.isSafeInteger(quantityChange) ||
    quantityChange === 0
  ) {
    redirect(
      "/stock-adjustments?error=Enter+a+valid+non-zero+whole-number+adjustment.",
    );
  }

  if (!reason) {
    redirect(
      "/stock-adjustments?error=Please+provide+a+reason.",
    );
  }

  let locationId: string;

  try {
    locationId = await getActiveWarehouseId();
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to find the active warehouse.";

    redirect(
      `/stock-adjustments?error=${encodeURIComponent(message)}`,
    );
  }

  let result: Awaited<
    ReturnType<typeof requestStockAdjustment>
  >;

  try {
    result = await requestStockAdjustment({
      productId,
      locationId,
      quantityChange,
      reason,
      requestedById: user.id,
      seasonalWorkerId: user.seasonalWorkerId,
      seasonalAssignmentId: user.seasonalAssignmentId,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to submit the adjustment request.";

    redirect(
      `/stock-adjustments?error=${encodeURIComponent(message)}`,
    );
  }

  redirect(
    `/stock-adjustments?success=requested&reference=${encodeURIComponent(
      result.referenceNo,
    )}`,
  );
}

// ==========================================
// OWNER APPROVAL / REJECTION
// ==========================================

export async function reviewAdjustmentAction(
  formData: FormData,
) {
  const user = await requirePermission(
    "stock:adjustment:approve",
  );

  const adjustmentId = String(
    formData.get("adjustmentId") ?? "",
  ).trim();

  const decision = String(
    formData.get("decision") ?? "",
  ).trim();

  const reviewNote =
    String(formData.get("reviewNote") ?? "").trim() ||
    undefined;

  if (!adjustmentId) {
    redirect(
      "/stock-adjustments?error=Invalid+adjustment+request.",
    );
  }

  if (
    decision !== "APPROVED" &&
    decision !== "REJECTED"
  ) {
    redirect(
      "/stock-adjustments?error=Invalid+review+decision.",
    );
  }

  let result: Awaited<
    ReturnType<typeof reviewStockAdjustment>
  >;

  try {
    result = await reviewStockAdjustment({
      adjustmentId,
      reviewerId: user.id,
      decision,
      reviewNote,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to review the adjustment.";

    redirect(
      `/stock-adjustments?error=${encodeURIComponent(message)}`,
    );
  }

  redirect(
    `/stock-adjustments?success=${result.status.toLowerCase()}&reference=${encodeURIComponent(
      result.referenceNo,
    )}`,
  );
}
