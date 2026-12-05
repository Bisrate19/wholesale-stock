
"use server";

import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";
import type { UserRole } from "@/generated/prisma/client";

async function requireOwner() {
  const user = await requirePermission("users:manage");

  if (user.role !== "OWNER") {
    redirect("/");
  }

  return user;
}

function isValidUsername(username: string) {
  return /^[a-zA-Z0-9._-]{3,30}$/.test(username);
}

function isUniqueConstraintError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export async function createUserAction(formData: FormData) {
  const actor = await requireOwner();

  const name = String(formData.get("name") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const roleValue = String(formData.get("role") ?? "");

  if (!name || !username || !password) {
    redirect("/users?error=missing");
  }

  if (!isValidUsername(username)) {
    redirect("/users?error=username");
  }

  if (password.length < 12) {
    redirect("/users?error=password");
  }

  if (roleValue !== "ADMIN" && roleValue !== "ENCODER") {
    redirect("/users?error=role");
  }

  const passwordHash = await hash(password, 12);

  try {
    await db.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          name,
          username,
          passwordHash,
          role: roleValue as UserRole,
          active: true,
        },
      });

      await tx.activityLog.create({
        data: {
          userId: actor.id,
          action: "USER_CREATED",
          entityType: "USER",
          entityId: newUser.id,
          details: {
            name,
            username,
            role: roleValue,
          },
        },
      });
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      redirect("/users?error=duplicate");
    }

    throw error;
  }

  revalidatePath("/users");
  redirect("/users?success=created");
}

export async function changeUserRoleAction(formData: FormData) {
  const actor = await requireOwner();

  const userId = String(formData.get("userId") ?? "");
  const roleValue = String(formData.get("role") ?? "");

  if (!userId || (roleValue !== "ADMIN" && roleValue !== "ENCODER")) {
    redirect("/users?error=role");
  }

  const target = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      isTemporary: true,
    },
  });

  if (!target) {
    redirect("/users?error=notfound");
  }

  if (target.role === "OWNER" || target.isTemporary) {
    redirect("/users?error=protected");
  }

  if (target.role === "SEASONAL_WORKER") {
    redirect("/users?error=protected");
  }

  if (target.role === roleValue) {
    redirect("/users");
  }

  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: { role: roleValue as UserRole },
    });

    // Force a fresh login with the new role.
    await tx.session.deleteMany({
      where: { userId: target.id },
    });

    await tx.activityLog.create({
      data: {
        userId: actor.id,
        action: "USER_ROLE_CHANGED",
        entityType: "USER",
        entityId: target.id,
        details: {
          username: target.username,
          oldRole: target.role,
          newRole: roleValue,
        },
      },
    });
  });

  revalidatePath("/users");
  redirect("/users?success=role");
}

export async function toggleUserActiveAction(formData: FormData) {
  const actor = await requireOwner();

  const userId = String(formData.get("userId") ?? "");

  if (!userId) {
    redirect("/users?error=notfound");
  }

  const target = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      active: true,
      isTemporary: true,
    },
  });

  if (!target) {
    redirect("/users?error=notfound");
  }

  if (
    target.role === "OWNER" ||
    target.role === "SEASONAL_WORKER" ||
    target.isTemporary
  ) {
    redirect("/users?error=protected");
  }

  if (target.id === actor.id) {
    redirect("/users?error=self");
  }

  const newActiveStatus = !target.active;

  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: { active: newActiveStatus },
    });

    // Invalidate all sessions when account status changes.
    await tx.session.deleteMany({
      where: { userId: target.id },
    });

    await tx.activityLog.create({
      data: {
        userId: actor.id,
        action: newActiveStatus ? "USER_ACTIVATED" : "USER_DEACTIVATED",
        entityType: "USER",
        entityId: target.id,
        details: {
          username: target.username,
          active: newActiveStatus,
        },
      },
    });
  });

  revalidatePath("/users");
  redirect(
    `/users?success=${newActiveStatus ? "activated" : "deactivated"}`,
  );
}
