
"use server";

import { redirect } from "next/navigation";
import { receiveStock } from "@/lib/stock";
import { requirePermission } from "@/lib/require-auth";

export async function receiveAction(formData: FormData) {
  const user = await requirePermission("stock:receive");

  await receiveStock({
    productId: String(formData.get("productId") ?? ""),
    locationId: String(formData.get("locationId") ?? ""),
    crates: Number(formData.get("crates") || 0),
    bottles: Number(formData.get("bottles") || 0),
    note: String(formData.get("note") ?? "").trim() || undefined,
    createdById: user.id,
    seasonalWorkerId: user.seasonalWorkerId,
    seasonalAssignmentId: user.seasonalAssignmentId,
  });

  redirect("/stock");
}
