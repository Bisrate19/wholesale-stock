
"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "../../../generated/prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";

const priceFields = [
  {
    field: "wineSellingPrice",
    priceType: "WINE",
  },
  {
    field: "bottlePrice",
    priceType: "BOTTLE",
  },
  {
    field: "cratePrice",
    priceType: "CRATE",
  },
] as const;

function parsePrice(
  value: FormDataEntryValue | null,
): Prisma.Decimal | null {
  const input = String(value ?? "").trim();

  // DECIMAL(12,2): maximum 10 integer digits and 2 decimals.
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(input)) {
    return null;
  }

  const price = new Prisma.Decimal(input);

  if (
    !price.isFinite() ||
    price.lessThanOrEqualTo(0) ||
    price.greaterThan("9999999999.99")
  ) {
    return null;
  }

  return price;
}

export async function updateWinePrices(formData: FormData) {
  const user = await requirePermission("wine:price");

  // Defense in depth: wine prices are OWNER-only.
  if (user.role !== "OWNER") {
    redirect("/?error=forbidden");
  }

  const productId = String(formData.get("productId") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!productId || note.length > 500) {
    redirect("/wine/prices?error=invalid");
  }

  const wineSellingPrice = parsePrice(
    formData.get("wineSellingPrice"),
  );
  const bottlePrice = parsePrice(formData.get("bottlePrice"));
  const cratePrice = parsePrice(formData.get("cratePrice"));

  if (!wineSellingPrice || !bottlePrice || !cratePrice) {
    redirect("/wine/prices?error=invalid-price");
  }

  const prices = {
    wineSellingPrice,
    bottlePrice,
    cratePrice,
  };

  const result = await db.$transaction(async (tx) => {
    // Lock this product row so simultaneous price updates are serialized.
    const lockedProducts = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "Product"
      WHERE "id" = ${productId}
      FOR UPDATE
    `;

    if (lockedProducts.length === 0) {
      return "NOT_FOUND" as const;
    }

    // Read prices only after acquiring the row lock.
    const product = await tx.product.findFirst({
      where: {
        id: productId,
        active: true,
        category: {
          name: "Wine",
          active: true,
        },
      },
    });

    if (!product) {
      return "NOT_FOUND" as const;
    }

    const updates: {
      wineSellingPrice?: Prisma.Decimal;
      bottlePrice?: Prisma.Decimal;
      cratePrice?: Prisma.Decimal;
    } = {};

    const changes: {
      priceType: (typeof priceFields)[number]["priceType"];
      oldPrice: string | null;
      newPrice: string;
    }[] = [];

    for (const item of priceFields) {
      const oldPrice = product[item.field];
      const newPrice = prices[item.field];

      if (oldPrice?.toFixed(2) === newPrice.toFixed(2)) {
        continue;
      }

      updates[item.field] = newPrice;

      changes.push({
        priceType: item.priceType,
        oldPrice: oldPrice?.toFixed(2) ?? null,
        newPrice: newPrice.toFixed(2),
      });

      await tx.winePriceHistory.create({
        data: {
          productId: product.id,
          priceType: item.priceType,
          oldPrice,
          newPrice,
          changedById: user.id,
          note: note || null,
        },
      });
    }

    if (changes.length === 0) {
      return "UNCHANGED" as const;
    }

    await tx.product.update({
      where: { id: product.id },
      data: updates,
    });

    await tx.activityLog.create({
      data: {
        userId: user.id,
        seasonalWorkerId: user.seasonalWorkerId ?? null,
        seasonalAssignmentId: user.seasonalAssignmentId ?? null,
        action: "WINE_PRICES_UPDATED",
        entityType: "PRODUCT",
        entityId: product.id,
        details: {
          productName: product.name,
          changes,
          note: note || null,
        },
      },
    });

    return "UPDATED" as const;
  });

  if (result === "NOT_FOUND") {
    redirect("/wine/prices?error=not-found");
  }

  revalidatePath("/wine/prices");
  revalidatePath("/wine/assignments");

  if (result === "UNCHANGED") {
    redirect("/wine/prices?success=unchanged");
  }

  redirect("/wine/prices?success=updated");
}
