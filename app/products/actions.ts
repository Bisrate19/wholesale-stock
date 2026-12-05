
"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";

export async function addCategory(formData: FormData) {
  const user = await requirePermission("categories:manage");

  const name = String(formData.get("name") ?? "").trim();

  if (!name) {
    redirect("/products?error=invalid-category");
  }

  const exists = await db.category.findUnique({
    where: { name },
  });

  if (exists) {
    redirect("/products?error=category-exists");
  }

  await db.$transaction(async (tx) => {
    const category = await tx.category.create({
      data: { name },
    });

    await tx.activityLog.create({
      data: {
        userId: user.id,
        seasonalWorkerId: user.seasonalWorkerId ?? null,
        seasonalAssignmentId: user.seasonalAssignmentId ?? null,
        action: "CATEGORY_CREATED",
        entityType: "CATEGORY",
        entityId: category.id,
        details: {
          name: category.name,
        },
      },
    });
  });

  revalidatePath("/products");
  redirect("/products");
}

export async function addProduct(formData: FormData) {
  const user = await requirePermission("products:manage");

  const name = String(formData.get("name") ?? "").trim();
  const categoryId = String(formData.get("categoryId") ?? "");
  const bottlesPerCrate = Number(formData.get("bottlesPerCrate"));

  if (
    !name ||
    !categoryId ||
    !Number.isInteger(bottlesPerCrate) ||
    bottlesPerCrate < 1
  ) {
    redirect("/products?error=invalid");
  }

  const [exists, category] = await Promise.all([
    db.product.findUnique({
      where: { name },
    }),
    db.category.findUnique({
      where: { id: categoryId },
    }),
  ]);

  if (exists) {
    redirect("/products?error=exists");
  }

  if (!category || !category.active) {
    redirect("/products?error=invalid");
  }

  await db.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        name,
        categoryId,
        bottlesPerCrate,
      },
    });

    await tx.activityLog.create({
      data: {
        userId: user.id,
        seasonalWorkerId: user.seasonalWorkerId ?? null,
        seasonalAssignmentId: user.seasonalAssignmentId ?? null,
        action: "PRODUCT_CREATED",
        entityType: "PRODUCT",
        entityId: product.id,
        details: {
          name: product.name,
          categoryId: category.id,
          categoryName: category.name,
          bottlesPerCrate: product.bottlesPerCrate,
        },
      },
    });
  });

  revalidatePath("/products");
  redirect("/products");
}
