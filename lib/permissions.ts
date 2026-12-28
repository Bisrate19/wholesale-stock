
import type { PermissionCode } from "../generated/prisma/client";

export type Permission =
  | "dashboard:view"
  | "stock:view"
  | "stock:receive"
  | "stock:dispatch"
  | "stock:adjustment:request"
  | "stock:adjustment:approve"
  | "products:view"
  | "products:manage"
  | "categories:manage"
  | "wine:manage"
  | "wine:price"
  | "activities:view"
  | "reports:view"
  | "users:manage"
  | "seasonal-workers:manage"
  | "permissions:manage";

export const permissionCodeMap: Record<Permission, PermissionCode> = {
  "dashboard:view": "DASHBOARD_VIEW",

  "stock:view": "STOCK_VIEW",
  "stock:receive": "STOCK_RECEIVE",
  "stock:dispatch": "STOCK_DISPATCH",
  "stock:adjustment:request": "STOCK_ADJUSTMENT_REQUEST",
  "stock:adjustment:approve": "STOCK_ADJUSTMENT_APPROVE",

  "products:view": "PRODUCTS_VIEW",
  "products:manage": "PRODUCTS_MANAGE",
  "categories:manage": "CATEGORIES_MANAGE",

  "wine:manage": "WINE_MANAGE",
  "wine:price": "WINE_PRICE",

  "activities:view": "ACTIVITIES_VIEW",
  "reports:view": "REPORTS_VIEW",

  "users:manage": "USERS_MANAGE",
  "seasonal-workers:manage": "SEASONAL_WORKERS_MANAGE",
  "permissions:manage": "PERMISSIONS_MANAGE",
};

// Permission management itself is permanently OWNER-only.
const protectedPermissions: Permission[] = [
  "permissions:manage",
  "wine:price",
];

export function isProtectedPermission(
  permission: Permission,
): boolean {
  return protectedPermissions.includes(permission);
}

// OWNER can assign every permission except permissions:manage.
export function getAssignablePermissions(): Permission[] {
  return (Object.keys(permissionCodeMap) as Permission[]).filter(
    (permission) => !isProtectedPermission(permission),
  );
}
