
"use server";

import { redirect } from "next/navigation";
import { receiveStock } from "@/lib/stock";
import { getCurrentUser } from "@/lib/session";

export async function receiveAction(formData: FormData) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  await receiveStock({
    productId: String(formData.get("productId") ?? ""),
    locationId: String(formData.get("locationId") ?? ""),
    crates: Number(formData.get("crates") || 0),
    bottles: Number(formData.get("bottles") || 0),
    note: String(formData.get("note") ?? "").trim() || undefined,
    createdById: user.id,
  });

  redirect("/stock");
}
