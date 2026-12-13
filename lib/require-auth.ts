
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

import {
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
  // OWNER always has every permission.
  if (user.role === "OWNER") {
    return new Set(Object.keys(permissionCodeMap) as Permission[]);
  }

  // A seasonal worker must have a valid active assignment.
  if (
    user.role === "SEASONAL_WORKER" &&
    (!user.seasonalWorkerId || !user.seasonalAssignmentId)
  ) {
    return new Set();
  }

  // All non-OWNER accounts use their individual database grants.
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

  // OWNER bypasses individual permission checks.
  if (user.role === "OWNER") {
    return user;
  }

  // Non-OWNER accounts can never manage permissions.
  if (isProtectedPermission(permission)) {
    redirect("/?error=forbidden");
  }

  const permissions = await getUserPermissions(user);

  if (!permissions.has(permission)) {
    redirect("/?error=forbidden");
  }

  return user;
}
