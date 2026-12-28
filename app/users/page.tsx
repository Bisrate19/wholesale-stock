
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";
import {
  getAssignablePermissions,
  permissionCodeMap,
  type Permission,
} from "@/lib/permissions";
import {
  createUserAction,
  changeUserRoleAction,
  toggleUserActiveAction,
  updateUserPermissionsAction,
} from "./actions";

export const dynamic = "force-dynamic";

const errorMessages: Record<string, string> = {
  missing: "Please complete all required fields.",
  username:
    "Username must be 3-30 characters using letters, numbers, dots, underscores or hyphens.",
  password: "Password must contain at least 12 characters.",
  role: "Please select a valid role.",
  duplicate: "That username is already in use.",
  notfound: "The selected user could not be found.",
  protected: "This account cannot be changed here.",
  self: "You cannot deactivate your own account.",
  permission: "Invalid permission selection.",
};

const successMessages: Record<string, string> = {
  created: "User account created successfully.",
  role: "User role updated successfully.",
  activated: "User account activated successfully.",
  deactivated: "User account deactivated successfully.",
  permissions: "User permissions updated successfully.",
};

const permissionLabels: Record<Permission, string> = {
  "dashboard:view": "View dashboard",

  "stock:view": "View stock",
  "stock:receive": "Receive stock",
  "stock:dispatch": "Dispatch stock",
  "stock:adjustment:request": "Request stock adjustments",
  "stock:adjustment:approve": "Approve or reject stock adjustments",

  "products:view": "View products",
  "products:manage": "Manage products",
  "categories:manage": "Manage categories",

  "wine:manage": "Manage wine operations",
  "wine:price": "Manage wine prices",

  "activities:view": "View activity logs",
  "reports:view": "View reports",

  "users:manage": "Manage user accounts",
  "seasonal-workers:manage": "Manage seasonal workers",
  "permissions:manage": "Manage permissions",
};

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  const actor = await requirePermission("users:manage");
  const isOwner = actor.role === "OWNER";

  const { error, success } = await searchParams;

  const users = await db.user.findMany({
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      active: true,
      isTemporary: true,
      createdAt: true,
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  const assignablePermissions = getAssignablePermissions();

  const grants = isOwner
    ? await db.userPermission.findMany({
        where: {
          userId: {
            in: users
              .filter((user) => user.role !== "OWNER")
              .map((user) => user.id),
          },
        },
        select: {
          userId: true,
          permission: true,
        },
      })
    : [];

  // Map only permissions currently managed by the permission form.
  // Unmapped database grants are preserved and displayed separately.
  const permissionByCode = new Map(
    Object.entries(permissionCodeMap).map(
      ([permission, code]) => [
        code,
        permission as Permission,
      ],
    ),
  );

  const permissionsByUser = new Map<string, Set<Permission>>();
  const unmanagedPermissionsByUser = new Map<string, string[]>();

  for (const grant of grants) {
    const permission = permissionByCode.get(grant.permission);

    if (!permission) {
      const unmanaged =
        unmanagedPermissionsByUser.get(grant.userId) ?? [];

      unmanaged.push(String(grant.permission));
      unmanagedPermissionsByUser.set(grant.userId, unmanaged);
      continue;
    }

    const current =
      permissionsByUser.get(grant.userId) ??
      new Set<Permission>();

    current.add(permission);
    permissionsByUser.set(grant.userId, current);
  }

  return (
    <main className="mx-auto max-w-6xl space-y-8 p-6">
      <header className="flex items-center justify-between border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold">User Management</h1>
          <p className="text-sm text-gray-500">
            Create and manage system user accounts
          </p>
        </div>

        <Link
          href="/"
          className="rounded border px-4 py-2 hover:bg-gray-50"
        >
          Dashboard
        </Link>
      </header>

      {error && (
        <p className="rounded bg-red-50 p-3 text-red-700">
          {errorMessages[error] ?? "Something went wrong."}
        </p>
      )}

      {success && (
        <p className="rounded bg-green-50 p-3 text-green-700">
          {successMessages[success] ?? "Operation completed."}
        </p>
      )}

      <section className="rounded-lg border p-5">
        <h2 className="mb-4 text-lg font-semibold">
          Create a user
        </h2>

        <form
          action={createUserAction}
          className="grid gap-4 sm:grid-cols-2"
        >
          <label className="grid gap-1 text-sm">
            Full name
            <input
              name="name"
              required
              maxLength={100}
              className="rounded border px-3 py-2"
              placeholder="Full name"
            />
          </label>

          <label className="grid gap-1 text-sm">
            Username
            <input
              name="username"
              required
              minLength={3}
              maxLength={30}
              pattern="[a-zA-Z0-9._-]+"
              className="rounded border px-3 py-2"
              placeholder="Username"
            />
          </label>

          <label className="grid gap-1 text-sm">
            Temporary password
            <input
              name="password"
              type="password"
              required
              minLength={12}
              autoComplete="new-password"
              className="rounded border px-3 py-2"
              placeholder="At least 12 characters"
            />
          </label>

          <label className="grid gap-1 text-sm">
            Role
            <select
              name="role"
              required
              defaultValue="ENCODER"
              className="rounded border px-3 py-2"
            >
              <option value="ENCODER">ENCODER</option>
              <option value="ADMIN">ADMIN</option>
            </select>
          </label>

          <div className="sm:col-span-2">
            <button
              type="submit"
              className="rounded bg-gray-900 px-5 py-2 text-white hover:bg-gray-700"
            >
              Create user
            </button>
          </div>
        </form>
      </section>

      <section>
        <h2 className="mb-4 text-lg font-semibold">
          System users ({users.length})
        </h2>

        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="p-3">Name</th>
                <th className="p-3">Username</th>
                <th className="p-3">Role</th>
                <th className="p-3">Status</th>
                <th className="p-3">Created</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>

            <tbody>
              {users.map((user) => {
                const isProtected =
                  user.role === "OWNER" ||
                  user.role === "SEASONAL_WORKER" ||
                  user.isTemporary;

                const isSelf = user.id === actor.id;

                return (
                  <tr key={user.id} className="border-t">
                    <td className="p-3 font-medium">
                      {user.name}
                      {user.isTemporary && (
                        <span className="ml-2 text-xs text-gray-500">
                          Shared account
                        </span>
                      )}
                    </td>

                    <td className="p-3">{user.username}</td>

                    <td className="p-3">
                      {user.role === "OWNER" ? (
                        <span className="font-semibold">
                          OWNER
                        </span>
                      ) : isProtected ? (
                        <span>{user.role}</span>
                      ) : (
                        <form
                          action={changeUserRoleAction}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="hidden"
                            name="userId"
                            value={user.id}
                          />

                          <select
                            name="role"
                            defaultValue={user.role}
                            disabled={isSelf}
                            className="rounded border px-2 py-1"
                          >
                            <option value="ADMIN">ADMIN</option>
                            <option value="ENCODER">ENCODER</option>
                          </select>

                          <button
                            type="submit"
                            disabled={isSelf}
                            className="rounded border px-2 py-1 hover:bg-gray-50 disabled:opacity-40"
                          >
                            Save
                          </button>
                        </form>
                      )}
                    </td>

                    <td className="p-3">
                      {user.active ? (
                        <span className="text-green-700">
                          Active
                        </span>
                      ) : (
                        <span className="text-red-700">
                          Inactive
                        </span>
                      )}
                    </td>

                    <td className="p-3">
                      {user.createdAt.toLocaleDateString()}
                    </td>

                    <td className="p-3">
                      {isProtected || isSelf ? (
                        <span className="text-gray-500">
                          Protected
                        </span>
                      ) : (
                        <form action={toggleUserActiveAction}>
                          <input
                            type="hidden"
                            name="userId"
                            value={user.id}
                          />

                          <button
                            type="submit"
                            className={`rounded px-3 py-1 text-white ${
                              user.active
                                ? "bg-red-700 hover:bg-red-600"
                                : "bg-green-700 hover:bg-green-600"
                            }`}
                          >
                            {user.active
                              ? "Deactivate"
                              : "Activate"}
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}

              {users.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="p-6 text-center text-gray-500"
                  >
                    No users found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {isOwner && (
        <section className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold">
              Individual User Permissions
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              Select the permissions each account should have.
              Changes take effect on the account&apos;s next request.
              Permission management itself is reserved for OWNER.
            </p>
          </div>

          {users
            .filter((user) => user.role !== "OWNER")
            .map((user) => {
              const granted =
                permissionsByUser.get(user.id) ??
                new Set<Permission>();

              const unmanaged =
                unmanagedPermissionsByUser.get(user.id) ?? [];

              return (
                <div
                  key={user.id}
                  className="rounded-lg border p-5"
                >
                  <div className="mb-4 border-b pb-3">
                    <h3 className="font-semibold">
                      {user.name}
                    </h3>
                    <p className="text-sm text-gray-600">
                      {user.username} · {user.role}
                      {user.isTemporary
                        ? " · Shared seasonal account"
                        : ""}
                    </p>
                  </div>

                  {unmanaged.length > 0 && (
                    <div className="mb-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                      <p className="font-medium">
                        Additional permissions not managed by this form
                      </p>
                      <p className="mt-1">
                        These existing permissions are preserved when you
                        save this form:
                      </p>
                      <ul className="mt-2 list-inside list-disc">
                        {unmanaged.map((permission) => (
                          <li key={permission}>{permission}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <form
                    action={updateUserPermissionsAction}
                    className="space-y-4"
                  >
                    <input
                      type="hidden"
                      name="userId"
                      value={user.id}
                    />

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {assignablePermissions.map(
                        (permission) => (
                          <label
                            key={permission}
                            className="flex items-start gap-2 text-sm"
                          >
                            <input
                              type="checkbox"
                              name="permissions"
                              value={permission}
                              defaultChecked={granted.has(
                                permission,
                              )}
                              className="mt-1"
                            />
                            <span>
                              {permissionLabels[permission]}
                            </span>
                          </label>
                        ),
                      )}
                    </div>

                    <button
                      type="submit"
                      className="rounded bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                    >
                      Save permissions
                    </button>
                  </form>
                </div>
              );
            })}

          {users.every((user) => user.role === "OWNER") && (
            <p className="rounded border p-4 text-sm text-gray-600">
              No non-OWNER accounts are available for permission
              assignment.
            </p>
          )}
        </section>
      )}
    </main>
  );
}
