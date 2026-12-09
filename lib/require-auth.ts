
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

import {
  hasRolePermission,
  isProtectedPermission,
  permissionCodeMap,
  getRolePermissions,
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
  if (user.role === "OWNER") {
    return new Set(Object.keys(permissionCodeMap) as Permission[]);
  }

  const rolePermissions = getRolePermissions(user.role);

  const grants = await db.userPermission.findMany({
    where: { userId: user.id },
    select: { permission: true },
  });

  const grantedCodes = new Set(
    grants.map((grant) => grant.permission),
  );

  const grantedPermissions = (
    Object.keys(permissionCodeMap) as Permission[]
  ).filter(
    (permission) =>
      !isProtectedPermission(permission) &&
      grantedCodes.has(permissionCodeMap[permission]),
  );

  return new Set([
    ...rolePermissions,
    ...grantedPermissions,
  ]);
}

export async function requirePermission(
  permission: Permission,
) {
  const user = await requireAuth();

  // OWNER has unrestricted access.
  if (user.role === "OWNER") {
    return user;
  }

  // Protected permissions are exclusively OWNER-controlled.
  if (isProtectedPermission(permission)) {
    redirect("/?error=forbidden");
  }

  // Seasonal workers must have a valid active assignment.
  if (user.role === "SEASONAL_WORKER") {
    if (!user.seasonalWorkerId || !user.seasonalAssignmentId) {
      redirect("/?error=forbidden");
    }
  }

  // Default role permissions and OWNER grants are both accepted.
  const permissions = await getUserPermissions(user);

  if (!permissions.has(permission)) {
    redirect("/?error=forbidden");
  }

  return user;
}
