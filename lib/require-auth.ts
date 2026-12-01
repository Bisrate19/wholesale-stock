
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import {
  hasPermission,
  type Permission,
} from "@/lib/permissions";

export async function requireAuth() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}

export async function requirePermission(permission: Permission) {
  const user = await requireAuth();

  if (!hasPermission(user.role, permission)) {
    redirect("/?error=forbidden");
  }

  return user;
}


