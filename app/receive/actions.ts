
"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { receiveStock } from "@/lib/stock";
import { requirePermission } from "@/lib/require-auth";

export async function receiveAction(formData: FormData) {
  const user = await requirePermission("stock:receive");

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
    redirect(
      `/receive?error=${encodeURIComponent(
        warehouses.length === 0
          ? "No active warehouse is configured."
          : "More than one active warehouse exists. Please contact the owner.",
      )}`,
    );
  }

  let result: Awaited<ReturnType<typeof receiveStock>>;

  try {
    result = await receiveStock({
      productId: String(formData.get("productId") ?? ""),
      locationId: warehouses[0].id,
      crates: Number(formData.get("crates") || 0),
      bottles: Number(formData.get("bottles") || 0),
      supplierName:
        String(formData.get("supplierName") ?? "").trim() || undefined,
      driverName:
        String(formData.get("driverName") ?? "").trim() || undefined,
      note: String(formData.get("note") ?? "").trim() || undefined,
      createdById: user.id,
      seasonalWorkerId: user.seasonalWorkerId,
      seasonalAssignmentId: user.seasonalAssignmentId,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to receive stock.";

    redirect(`/receive?error=${encodeURIComponent(message)}`);
  }

  redirect(
    `/stock?received=1&reference=${encodeURIComponent(
      result.referenceNo,
    )}`,
  );
}
