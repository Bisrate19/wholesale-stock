
"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";

export async function addCategory(formData: FormData) {
  await requirePermission("categories:manage");

  const name = String(formData.get("name") ?? "").trim();

  if (!name) redirect("/products?error=invalid-category");

  const exists = await db.category.findUnique({
    where: { name },
  });

  if (exists) redirect("/products?error=category-exists");

  await db.category.create({
    data: { name },
  });

  revalidatePath("/products");
  redirect("/products");
}

export async function addProduct(formData: FormData) {
  await requirePermission("products:manage");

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
    db.product.findUnique({ where: { name } }),
    db.category.findUnique({
      where: { id: categoryId },
    }),
  ]);

  if (exists) redirect("/products?error=exists");
  if (!category || !category.active) {
    redirect("/products?error=invalid");
  }

  await db.product.create({
    data: {
      name,
      categoryId,
      bottlesPerCrate,
    },
  });

  revalidatePath("/products");
  redirect("/products");
}
