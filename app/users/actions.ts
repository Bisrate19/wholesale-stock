
"use server";

import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";
import {
  getAssignablePermissions,
  permissionCodeMap,
  type Permission,
} from "@/lib/permissions";
import type {
  PermissionCode,
  UserRole,
} from "@/generated/prisma/client";

async function requireUserManager() {
  return requirePermission("users:manage");
}

async function requirePermissionManager() {
  const user = await requirePermission("permissions:manage");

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
  const actor = await requireUserManager();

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
  const actor = await requireUserManager();

  const userId = String(formData.get("userId") ?? "");
  const roleValue = String(formData.get("role") ?? "");

  if (
    !userId ||
    (roleValue !== "ADMIN" && roleValue !== "ENCODER")
  ) {
    redirect("/users?error=role");
  }

  const target = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      role: true,
      isTemporary: true,
    },
  });

  if (!target) {
    redirect("/users?error=notfound");
  }

  if (
    target.id === actor.id ||
    target.role === "OWNER" ||
    target.role === "SEASONAL_WORKER" ||
    target.isTemporary
  ) {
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
  const actor = await requireUserManager();

  const userId = String(formData.get("userId") ?? "");

  if (!userId) {
    redirect("/users?error=notfound");
  }

  const target = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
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
    target.id === actor.id ||
    target.role === "OWNER" ||
    target.role === "SEASONAL_WORKER" ||
    target.isTemporary
  ) {
    redirect("/users?error=protected");
  }

  const newActiveStatus = !target.active;

  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: { active: newActiveStatus },
    });

    await tx.session.deleteMany({
      where: { userId: target.id },
    });

    await tx.activityLog.create({
      data: {
        userId: actor.id,
        action: newActiveStatus
          ? "USER_ACTIVATED"
          : "USER_DEACTIVATED",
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

export async function updateUserPermissionsAction(
  formData: FormData,
) {
  const actor = await requirePermissionManager();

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
    },
  });

  if (!target) {
    redirect("/users?error=notfound");
  }

  if (target.role === "OWNER") {
    redirect("/users?error=protected");
  }

  const assignablePermissions = getAssignablePermissions();

  const allowedPermissions = new Set<Permission>(
    assignablePermissions,
  );

  const submittedPermissions = new Set(
    formData
      .getAll("permissions")
      .map((value) => String(value)),
  );

  const selectedPermissions: Permission[] = [];

  for (const value of submittedPermissions) {
    if (!allowedPermissions.has(value as Permission)) {
      redirect("/users?error=permission");
    }

    selectedPermissions.push(value as Permission);
  }

  const selectedCodes = new Set<PermissionCode>(
    selectedPermissions.map(
      (permission) => permissionCodeMap[permission],
    ),
  );

  // Only permission codes represented by the current form are managed.
  // Unmapped, legacy, and future permissions must not be revoked.
  const managedCodes = new Set<PermissionCode>(
    Object.values(permissionCodeMap),
  );

  const existingGrants = await db.userPermission.findMany({
    where: { userId: target.id },
    select: { permission: true },
  });

  const existingCodes = new Set(
    existingGrants.map((grant) => grant.permission),
  );

  const permissionsToGrant = selectedPermissions.filter(
    (permission) =>
      !existingCodes.has(permissionCodeMap[permission]),
  );

  const permissionsToRevoke = existingGrants
    .filter(
      (grant) =>
        managedCodes.has(grant.permission) &&
        !selectedCodes.has(grant.permission),
    )
    .map((grant) => grant.permission);

  if (
    permissionsToGrant.length === 0 &&
    permissionsToRevoke.length === 0
  ) {
    redirect("/users?success=permissions");
  }

  await db.$transaction(async (tx) => {
    if (permissionsToRevoke.length > 0) {
      await tx.userPermission.deleteMany({
        where: {
          userId: target.id,
          permission: {
            in: permissionsToRevoke,
          },
        },
      });
    }

    if (permissionsToGrant.length > 0) {
      await tx.userPermission.createMany({
        data: permissionsToGrant.map((permission) => ({
          userId: target.id,
          permission: permissionCodeMap[permission],
          grantedById: actor.id,
        })),
      });
    }

    await tx.activityLog.create({
      data: {
        userId: actor.id,
        action: "USER_PERMISSIONS_UPDATED",
        entityType: "USER",
        entityId: target.id,
        details: {
          targetName: target.name,
          targetUsername: target.username,
          granted: permissionsToGrant.map(
            (permission) => permissionCodeMap[permission],
          ),
          revoked: permissionsToRevoke,
        },
      },
    });
  });

  revalidatePath("/users");
  revalidatePath("/");
  revalidatePath("/stock");
  revalidatePath("/products");
  revalidatePath("/reports");
  revalidatePath("/stock-adjustments");
  revalidatePath("/seasonal-workers");

  redirect("/users?success=permissions");
}
