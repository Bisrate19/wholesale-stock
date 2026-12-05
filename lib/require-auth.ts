
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

import {
  hasRolePermission,
  isProtectedPermission,
  permissionCodeMap,
  type Permission,
} from "@/lib/permissions";

export async function requireAuth() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}

export async function requirePermission(
  permission: Permission,
) {
  const user = await requireAuth();

  // OWNER has unrestricted access.
  if (user.role === "OWNER") {
    return user;
  }

  // These permissions are exclusively OWNER-controlled.
  if (isProtectedPermission(permission)) {
    redirect("/?error=forbidden");
  }

  // ADMIN and ENCODER use their predefined role permissions.
  if (user.role === "ADMIN" || user.role === "ENCODER") {
    if (!hasRolePermission(user.role, permission)) {
      redirect("/?error=forbidden");
    }

    return user;
  }

  // Seasonal workers require a validated individual worker identity.
  if (user.role === "SEASONAL_WORKER") {
    if (!user.seasonalWorkerId || !user.seasonalAssignmentId) {
      redirect("/?error=forbidden");
    }

    // getCurrentUser() has already verified that the assignment
    // and worker are active and belong to this shared account.
    const permissionGrant = await db.userPermission.findUnique({
      where: {
        userId_permission: {
          userId: user.id,
          permission: permissionCodeMap[permission],
        },
      },
      select: {
        userId: true,
      },
    });

    if (!permissionGrant) {
      redirect("/?error=forbidden");
    }

    return user;
  }

  redirect("/?error=forbidden");
}
