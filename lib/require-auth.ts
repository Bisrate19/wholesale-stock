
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

export async function getUserPermissions(
  user: Awaited<ReturnType<typeof requireAuth>>,
): Promise<Set<Permission>> {
  // OWNER has every permission.
  if (user.role === "OWNER") {
    return new Set(Object.keys(permissionCodeMap) as Permission[]);
  }

  // ADMIN and ENCODER use their existing default role permissions.
  if (user.role === "ADMIN" || user.role === "ENCODER") {
    return new Set(
      (Object.keys(permissionCodeMap) as Permission[]).filter(
        (permission) => hasRolePermission(user.role, permission),
      ),
    );
  }

  // Seasonal workers must have a valid active assignment.
  if (
    user.role !== "SEASONAL_WORKER" ||
    !user.seasonalWorkerId ||
    !user.seasonalAssignmentId
  ) {
    return new Set();
  }

  // Read seasonal-worker permissions directly from the database.
  // This makes grants and revocations effective on the next request.
  const grants = await db.userPermission.findMany({
    where: {
      userId: user.id,
    },
    select: {
      permission: true,
    },
  });

  const grantedCodes = new Set(
    grants.map((grant) => grant.permission),
  );

  return new Set(
    (Object.keys(permissionCodeMap) as Permission[]).filter(
      (permission) =>
        !isProtectedPermission(permission) &&
        grantedCodes.has(permissionCodeMap[permission]),
    ),
  );
}

export async function requirePermission(permission: Permission) {
  const user = await requireAuth();

  if (user.role === "OWNER") {
    return user;
  }

  if (isProtectedPermission(permission)) {
    redirect("/?error=forbidden");
  }

  const permissions = await getUserPermissions(user);

  if (!permissions.has(permission)) {
    redirect("/?error=forbidden");
  }

  return user;
}
