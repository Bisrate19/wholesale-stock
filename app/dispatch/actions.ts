
"use server";

import { redirect } from "next/navigation";
import { dispatchStock } from "@/lib/stock";
import { requirePermission } from "@/lib/require-auth";

export async function dispatchAction(formData: FormData) {
  const user = await requirePermission("stock:dispatch");

  let result: Awaited<ReturnType<typeof dispatchStock>>;

  try {
    result = await dispatchStock({
      productId: String(formData.get("productId") ?? ""),
      locationId: String(formData.get("locationId") ?? ""),
      crates: Number(formData.get("crates") || 0),
      bottles: Number(formData.get("bottles") || 0),
      customerName:
        String(formData.get("customerName") ?? "").trim() ||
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
        : "Unable to dispatch stock.";

    redirect(`/dispatch?error=${encodeURIComponent(message)}`);
  }

  redirect(
    `/dispatch?success=1&reference=${encodeURIComponent(
      result.referenceNo
    )}`
  );
}
