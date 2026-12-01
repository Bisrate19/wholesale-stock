
import type { UserRole } from "../generated/prisma/client";

export type Permission =
  | "dashboard:view"
  | "stock:view"
  | "stock:receive"
  | "products:view"
  | "products:manage"
  | "categories:manage"
  | "wine:price"
  | "wine:view"
  | "wine:close"
  | "activities:view"
  | "users:manage";

const rolePermissions: Record<UserRole, Permission[]> = {
  OWNER: [
    "dashboard:view",
    "stock:view",
    "stock:receive",
    "products:view",
    "products:manage",
    "categories:manage",
    "wine:price",
    "wine:view",
    "wine:close",
    "activities:view",
    "users:manage",
  ],

  ADMIN: [
    "dashboard:view",
    "stock:view",
    "stock:receive",
    "products:view",
    "products:manage",
    "categories:manage",
    "wine:price",
    "wine:view",
    "wine:close",
  ],

  ENCODER: [
    "dashboard:view",
    "stock:view",
    "stock:receive",
    "products:view",
    "wine:view",
    "wine:close",
  ],
};

export function hasPermission(
  role: UserRole,
  permission: Permission,
): boolean {
  return rolePermissions[role].includes(permission);
}
