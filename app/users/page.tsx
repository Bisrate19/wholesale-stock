
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";
import {
  createUserAction,
  changeUserRoleAction,
  toggleUserActiveAction,
} from "./actions";

export const dynamic = "force-dynamic";

const errorMessages: Record<string, string> = {
  missing: "Please complete all required fields.",
  username:
    "Username must be 3–30 characters using letters, numbers, dots, underscores or hyphens.",
  password: "Password must contain at least 12 characters.",
  role: "Please select a valid role.",
  duplicate: "That username is already in use.",
  notfound: "The selected user could not be found.",
  protected: "OWNER accounts cannot be changed here.",
  self: "You cannot deactivate your own account.",
};

const successMessages: Record<string, string> = {
  created: "User account created successfully.",
  role: "User role updated successfully.",
  activated: "User account activated successfully.",
  deactivated: "User account deactivated successfully.",
};

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  await requirePermission("users:manage");

  const { error, success } = await searchParams;

  const users = await db.user.findMany({
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      active: true,
      createdAt: true,
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  return (
    <main className="mx-auto max-w-5xl space-y-8 p-6">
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
        <h2 className="mb-4 text-lg font-semibold">Create a user</h2>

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
              {users.map((user) => (
                <tr key={user.id} className="border-t">
                  <td className="p-3 font-medium">{user.name}</td>
                  <td className="p-3">{user.username}</td>

                  <td className="p-3">
                    {user.role === "OWNER" ? (
                      <span className="font-semibold">OWNER</span>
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
                          className="rounded border px-2 py-1"
                        >
                          <option value="ADMIN">ADMIN</option>
                          <option value="ENCODER">ENCODER</option>
                        </select>

                        <button
                          type="submit"
                          className="rounded border px-2 py-1 hover:bg-gray-50"
                        >
                          Save
                        </button>
                      </form>
                    )}
                  </td>

                  <td className="p-3">
                    {user.active ? (
                      <span className="text-green-700">Active</span>
                    ) : (
                      <span className="text-red-700">Inactive</span>
                    )}
                  </td>

                  <td className="p-3">
                    {user.createdAt.toLocaleDateString()}
                  </td>

                  <td className="p-3">
                    {user.role === "OWNER" ? (
                      <span className="text-gray-500">Protected</span>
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
                          {user.active ? "Deactivate" : "Activate"}
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}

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
    </main>
  );
}
