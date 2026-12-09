
"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { dispatchMultipleStock } from "@/lib/stock";
import { requirePermission } from "@/lib/require-auth";

export async function dispatchAction(formData: FormData) {
  const user = await requirePermission("stock:dispatch");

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
      throw new Error("Invalid dispatch product list.");
    }

    items = parsed.map((item: Record<string, unknown>) => ({
      productId: String(item.productId ?? ""),
      crates: Number(item.crates),
      bottles: Number(item.bottles),
    }));
  } catch {
    redirect("/dispatch?error=Invalid+dispatch+product+list.");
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
      `/dispatch?error=${encodeURIComponent(
        warehouses.length === 0
          ? "No active warehouse is configured."
          : "More than one active warehouse exists. Please contact the owner.",
      )}`,
    );
  }

  let result: Awaited<ReturnType<typeof dispatchMultipleStock>>;

  try {
    result = await dispatchMultipleStock({
      items,
      locationId: warehouses[0].id,
      customerName:
        String(formData.get("customerName") ?? "").trim() || undefined,
      driverName:
        String(formData.get("driverName") ?? "").trim() || undefined,
      note:
        String(formData.get("note") ?? "").trim() || undefined,
      createdById: user.id,
      seasonalWorkerId: user.seasonalWorkerId,
      seasonalAssignmentId: user.seasonalAssignmentId,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to dispatch stock.";

    redirect(`/dispatch?error=${encodeURIComponent(message)}`);
  }

  redirect(
    `/dispatch?success=1&reference=${encodeURIComponent(
      result.referenceNo,
    )}`,
  );
}
