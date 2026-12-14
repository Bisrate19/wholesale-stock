"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { receiveMultipleStock } from "@/lib/stock";
import { requirePermission } from "@/lib/require-auth";

export async function receiveAction(formData: FormData) {
  const user = await requirePermission("stock:receive");

  let items: {
    productId: string;
    crates: number;
    bottles: number;
  }[];

  try {
    const parsed = JSON.parse(
      String(formData.get("itemsJson") ?? "[]"),
    );

    if (!Array.isArray(parsed)) {
      throw new Error("Invalid receiving product list.");
    }

    items = parsed.map((item: Record<string, unknown>) => ({
      productId: String(item.productId ?? ""),
      crates: Number(item.crates),
      bottles: Number(item.bottles),
    }));
  } catch {
    redirect("/receive?error=Invalid+receiving+product+list.");
  }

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
console.log("RECEIVING FORM DATA:", {
  supplierName: formData.get("supplierName"),
  driverName: formData.get("driverName"),
  note: formData.get("note"),
});
  let result: Awaited<
    ReturnType<typeof receiveMultipleStock>
  >;

  try {
    result = await receiveMultipleStock({
      items,
      locationId: warehouses[0].id,
      supplierName:
        String(formData.get("supplierName") ?? "").trim() ||
        undefined,
      driverName:
        String(formData.get("driverName") ?? "").trim() ||
        undefined,
      note:
        String(formData.get("note") ?? "").trim() ||
        undefined,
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
console.log("RECEIVING SAVED:", result);
  redirect(
    `/stock?received=1&reference=${encodeURIComponent(
      result.referenceNo,
    )}`,
  );
}