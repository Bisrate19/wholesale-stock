
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";
import {
  getAssignablePermissions,
  permissionCodeMap,
  type Permission,
} from "@/lib/permissions";

import {
  createSeasonalWorkerAccountAction,
  registerSeasonalWorkerAction,
  assignSeasonalWorkerAction,
  endSeasonalWorkerAssignmentAction,
  toggleSeasonalWorkerActiveAction,
  resetSeasonalWorkerPinAction,
  saveSeasonalWorkerPermissionsAction,
} from "./actions";

type PageProps = {
  searchParams: Promise<{
    error?: string;
    success?: string;
  }>;
};

const errorMessages: Record<string, string> = {
  name: "Enter a worker name (maximum 100 characters).",
  pin: "PIN must contain exactly six digits.",
  notfound: "The selected worker could not be found.",
  account_exists: "The shared seasonal account already exists.",
  no_account: "Create the shared seasonal account first.",
  account_inactive: "The shared seasonal account is inactive.",
  worker_inactive: "The selected worker is inactive or does not exist.",
  assignment_conflict:
    "The shared account or selected worker already has an active assignment. End the current assignment first.",
  assignment_notfound:
    "The assignment could not be found or has already ended.",
  invalid_permissions:
    "Invalid permissions were submitted. Protected permissions cannot be granted.",
};

const successMessages: Record<string, string> = {
  registered: "Seasonal worker registered successfully.",
  activated:
    "Seasonal worker activated. They still need an account assignment.",
  deactivated:
    "Worker deactivated. Their assignment was ended and sessions invalidated.",
  pinreset:
    "Worker PIN reset successfully. Existing sessions were invalidated.",
  account_created:
    "The shared seasonal account was created successfully.",
  assigned:
    "The shared account was successfully assigned to the worker.",
  assignment_ended:
    "The worker assignment ended successfully. Its history was preserved.",
  permissions_updated:
    "Seasonal worker account permissions updated successfully.",
};

const permissionLabels: Record<
  Permission,
  { label: string; description: string }
> = {
  "dashboard:view": {
    label: "View dashboard",
    description: "Access the main dashboard.",
  },
  "stock:view": {
    label: "View stock",
    description: "View warehouse stock and balances.",
  },
  "stock:receive": {
    label: "Receive stock",
    description: "Record incoming stock.",
  },
  "stock:dispatch": {
    label: "Dispatch stock",
    description: "Record outgoing stock.",
  },
  "stock:adjustment:request": {
    label: "Request stock adjustments",
    description: "Submit stock correction requests.",
  },
  "stock:adjustment:approve": {
    label: "Approve stock adjustments",
    description: "OWNER-only permission.",
  },
  "products:view": {
    label: "View products",
    description: "View registered products.",
  },
  "products:manage": {
    label: "Manage products",
    description: "Create and update products.",
  },
  "categories:manage": {
    label: "Manage categories",
    description: "Create and update product categories.",
  },
  "wine:price": {
    label: "Manage wine prices",
    description: "Change wine selling prices.",
  },
  "wine:view": {
    label: "View wine information",
    description: "View wine stock and records.",
  },
  "wine:load": {
    label: "Load wine vehicles",
    description: "Record wine vehicle loading.",
  },
  "wine:return": {
    label: "Record wine returns",
    description: "Record returned wine.",
  },
  "wine:close": {
    label: "Close wine sessions",
    description: "Complete and close wine sessions.",
  },
  "activities:view": {
    label: "View activity logs",
    description: "Review recorded system activities.",
  },
  "users:manage": {
    label: "Manage users",
    description: "OWNER-only permission.",
  },
  "seasonal-workers:manage": {
    label: "Manage seasonal workers",
    description: "OWNER-only permission.",
  },
  "permissions:manage": {
    label: "Manage permissions",
    description: "OWNER-only permission.",
  },
};

function formatDate(date: Date) {
  return date.toLocaleString();
}

export default async function SeasonalWorkersPage({
  searchParams,
}: PageProps) {
  const currentUser = await requirePermission(
    "seasonal-workers:manage",
  );

  if (currentUser.role !== "OWNER") {
    return null;
  }

  const params = await searchParams;

  const [workers, account] = await Promise.all([
    db.seasonalWorker.findMany({
      orderBy: {
        createdAt: "desc",
      },
      include: {
        assignments: {
          orderBy: {
            assignedAt: "desc",
          },
          include: {
            assignedBy: {
              select: {
                name: true,
              },
            },
            accountUser: {
              select: {
                username: true,
              },
            },
          },
        },
      },
    }),

    db.user.findFirst({
      where: {
        role: "SEASONAL_WORKER",
      },
      select: {
        id: true,
        name: true,
        username: true,
        active: true,
        isTemporary: true,
        permissions: {
          select: {
            permission: true,
          },
        },
      },
    }),
  ]);

  const activeAccountAssignment = account
    ? await db.seasonalWorkerAssignment.findFirst({
        where: {
          accountUserId: account.id,
          endedAt: null,
        },
        include: {
          worker: {
            select: {
              id: true,
              name: true,
            },
          },
          assignedBy: {
            select: {
              name: true,
            },
          },
        },
      })
    : null;

  const canAssign =
    Boolean(account?.active) && !activeAccountAssignment;

  const assignablePermissions = getAssignablePermissions();

  return (
    <main className="mx-auto max-w-6xl space-y-8 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">
            Seasonal Worker Management
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Register workers, manage the shared account, permissions,
            and assignments.
          </p>
        </div>

        <Link
          href="/"
          className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
        >
          Back to Dashboard
        </Link>
      </div>

      {params.error && errorMessages[params.error] && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-700">
          {errorMessages[params.error]}
        </div>
      )}

      {params.success && successMessages[params.success] && (
        <div className="rounded-lg border border-green-300 bg-green-50 p-4 text-sm text-green-700">
          {successMessages[params.success]}
        </div>
      )}

      {/* Shared account */}
      <section className="space-y-4 rounded-xl border p-6">
        <div>
          <h2 className="text-lg font-semibold">
            Shared Seasonal Worker Account
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Only one shared account exists. The OWNER assigns it to
            one registered worker at a time.
          </p>
        </div>

        {!account ? (
          <form action={createSeasonalWorkerAccountAction}>
            <button
              type="submit"
              className="rounded-lg bg-black px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
            >
              Create Shared Account
            </button>
          </form>
        ) : (
          <div className="space-y-3 rounded-lg bg-gray-50 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-gray-500">
                  Account username
                </p>
                <p className="font-medium">{account.username}</p>
              </div>

              <div>
                <p className="text-xs text-gray-500">
                  Account status
                </p>
                <p className="font-medium">
                  {account.active ? "Active" : "Inactive"}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500">
                  Account type
                </p>
                <p className="font-medium">
                  {account.isTemporary
                    ? "Shared seasonal account"
                    : "Standard account"}
                </p>
              </div>
            </div>

            {activeAccountAssignment ? (
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                <p className="font-semibold text-blue-900">
                  Currently assigned
                </p>

                <p className="mt-1 text-sm text-blue-800">
                  {activeAccountAssignment.worker.name}
                </p>

                <p className="mt-1 text-xs text-blue-700">
                  Assigned by {activeAccountAssignment.assignedBy.name}
                  {" · "}
                  {formatDate(activeAccountAssignment.assignedAt)}
                </p>
              </div>
            ) : (
              <p className="text-sm text-gray-600">
                The shared account is not currently assigned to a worker.
              </p>
            )}
          </div>
        )}
      </section>

      {/* Shared account permissions */}
      {account && (
        <section className="space-y-4 rounded-xl border p-6">
          <div>
            <h2 className="text-lg font-semibold">
              Seasonal Account Permissions
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Select the features available to whoever is currently
              assigned to the shared seasonal account.
            </p>
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            Protected permissions cannot be granted here. The OWNER
            retains control over user management, seasonal-worker
            management, permission management, and stock-adjustment approval.
          </div>

          <div className="text-sm text-gray-600">
            Currently granted:{" "}
            <strong>{account.permissions.length}</strong> permissions
          </div>

          <form
            action={saveSeasonalWorkerPermissionsAction}
            className="space-y-5"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              {assignablePermissions.map((permission) => {
                const metadata = permissionLabels[permission];

                const isChecked = account.permissions.some(
                  (grant) =>
                    grant.permission === permissionCodeMap[permission],
                );

                return (
                  <label
                    key={permission}
                    className="flex cursor-pointer items-start gap-3 rounded-lg border p-4 hover:bg-gray-50"
                  >
                    <input
                      type="checkbox"
                      name="permissions"
                      value={permission}
                      defaultChecked={isChecked}
                      className="mt-1 h-4 w-4"
                    />

                    <span>
                      <span className="block text-sm font-medium">
                        {metadata.label}
                      </span>

                      <span className="mt-1 block text-xs text-gray-500">
                        {metadata.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <p className="text-xs text-gray-500">
                Unchecked permissions will be revoked when you save.
              </p>

              <button
                type="submit"
                className="rounded-lg bg-black px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-800"
              >
                Save Permissions
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Register worker */}
      <section className="space-y-4 rounded-xl border p-6">
        <div>
          <h2 className="text-lg font-semibold">
            Register Seasonal Worker
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Each worker has an individual identity and six-digit PIN.
            Registration does not automatically grant account access.
          </p>
        </div>

        <form
          action={registerSeasonalWorkerAction}
          className="grid gap-4 sm:grid-cols-2"
        >
          <div>
            <label
              htmlFor="worker-name"
              className="mb-1 block text-sm font-medium"
            >
              Worker full name
            </label>

            <input
              id="worker-name"
              name="name"
              type="text"
              maxLength={100}
              required
              placeholder="Enter worker name"
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>

          <div>
            <label
              htmlFor="worker-pin"
              className="mb-1 block text-sm font-medium"
            >
              Six-digit PIN
            </label>

            <input
              id="worker-pin"
              name="pin"
              type="password"
              inputMode="numeric"
              pattern="[0-9]{6}"
              minLength={6}
              maxLength={6}
              required
              placeholder="Enter six digits"
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              className="rounded-lg bg-black px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
            >
              Register Worker
            </button>
          </div>
        </form>
      </section>

      {/* Registered workers */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">
            Registered Seasonal Workers
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Manage worker status, PINs, assignments, and assignment history.
          </p>
        </div>

        {workers.length === 0 ? (
          <div className="rounded-xl border p-6 text-sm text-gray-500">
            No seasonal workers have been registered yet.
          </div>
        ) : (
          <div className="space-y-5">
            {workers.map((worker) => {
              const activeAssignment = worker.assignments.find(
                (assignment) => assignment.endedAt === null,
              );

              const canAssignThisWorker =
                worker.active &&
                canAssign &&
                !activeAssignment;

              return (
                <article
                  key={worker.id}
                  className="space-y-5 rounded-xl border p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h3 className="font-semibold">{worker.name}</h3>

                      <p className="mt-1 text-xs text-gray-500">
                        Registered {formatDate(worker.createdAt)}
                      </p>

                      <p className="mt-2 text-sm">
                        Status:{" "}
                        <span
                          className={
                            worker.active
                              ? "font-medium text-green-700"
                              : "font-medium text-red-700"
                          }
                        >
                          {worker.active ? "Active" : "Inactive"}
                        </span>
                      </p>
                    </div>

                    <form action={toggleSeasonalWorkerActiveAction}>
                      <input
                        type="hidden"
                        name="workerId"
                        value={worker.id}
                      />

                      <button
                        type="submit"
                        className="rounded-lg border px-3 py-2 text-sm hover:bg-gray-50"
                      >
                        {worker.active ? "Deactivate" : "Activate"}
                      </button>
                    </form>
                  </div>

                  {/* Current assignment */}
                  <div className="rounded-lg bg-gray-50 p-4">
                    <h4 className="text-sm font-semibold">
                      Account Assignment
                    </h4>

                    {activeAssignment ? (
                      <div className="mt-2 space-y-2">
                        <p className="text-sm text-green-700">
                          This worker currently has the shared account assigned.
                        </p>

                        <p className="text-xs text-gray-500">
                          Assigned by {activeAssignment.assignedBy.name}
                          {" · "}
                          {formatDate(activeAssignment.assignedAt)}
                        </p>

                        <form action={endSeasonalWorkerAssignmentAction}>
                          <input
                            type="hidden"
                            name="assignmentId"
                            value={activeAssignment.id}
                          />

                          <button
                            type="submit"
                            className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700 hover:bg-red-50"
                          >
                            End Assignment
                          </button>
                        </form>
                      </div>
                    ) : (
                      <div className="mt-2 space-y-2">
                        <p className="text-sm text-gray-600">
                          No active assignment.
                        </p>

                        {canAssignThisWorker ? (
                          <form action={assignSeasonalWorkerAction}>
                            <input
                              type="hidden"
                              name="workerId"
                              value={worker.id}
                            />

                            <button
                              type="submit"
                              className="rounded-lg bg-black px-3 py-2 text-sm font-medium text-white hover:bg-gray-800"
                            >
                              Assign Shared Account
                            </button>
                          </form>
                        ) : !worker.active ? (
                          <p className="text-xs text-gray-500">
                            Activate this worker before assigning the account.
                          </p>
                        ) : !account ? (
                          <p className="text-xs text-gray-500">
                            Create the shared account before assigning a worker.
                          </p>
                        ) : !account.active ? (
                          <p className="text-xs text-gray-500">
                            The shared account is inactive.
                          </p>
                        ) : activeAccountAssignment ? (
                          <p className="text-xs text-gray-500">
                            The shared account is currently assigned to{" "}
                            {activeAccountAssignment.worker.name}.
                            End that assignment before assigning another worker.
                          </p>
                        ) : null}
                      </div>
                    )}
                  </div>

                  {/* PIN reset */}
                  <details className="rounded-lg border p-4">
                    <summary className="cursor-pointer text-sm font-medium">
                      Reset Worker PIN
                    </summary>

                    <form
                      action={resetSeasonalWorkerPinAction}
                      className="mt-4 flex flex-wrap items-end gap-3"
                    >
                      <input
                        type="hidden"
                        name="workerId"
                        value={worker.id}
                      />

                      <div>
                        <label
                          htmlFor={`pin-${worker.id}`}
                          className="mb-1 block text-xs font-medium"
                        >
                          New six-digit PIN
                        </label>

                        <input
                          id={`pin-${worker.id}`}
                          name="pin"
                          type="password"
                          inputMode="numeric"
                          pattern="[0-9]{6}"
                          minLength={6}
                          maxLength={6}
                          required
                          placeholder="Six digits"
                          className="rounded-lg border px-3 py-2 text-sm"
                        />
                      </div>

                      <button
                        type="submit"
                        className="rounded-lg border px-3 py-2 text-sm hover:bg-gray-50"
                      >
                        Reset PIN
                      </button>
                    </form>
                  </details>

                  {/* Assignment history */}
                  <details className="rounded-lg border p-4">
                    <summary className="cursor-pointer text-sm font-medium">
                      Assignment History ({worker.assignments.length})
                    </summary>

                    {worker.assignments.length === 0 ? (
                      <p className="mt-3 text-sm text-gray-500">
                        No assignment history.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-3">
                        {worker.assignments.map((assignment) => (
                          <div
                            key={assignment.id}
                            className="border-l-2 border-gray-300 pl-3"
                          >
                            <p className="text-sm font-medium">
                              {assignment.endedAt
                                ? "Assignment ended"
                                : "Currently assigned"}
                            </p>

                            <p className="mt-1 text-xs text-gray-500">
                              Assigned: {formatDate(assignment.assignedAt)}
                            </p>

                            <p className="text-xs text-gray-500">
                              Assigned by: {assignment.assignedBy.name}
                            </p>

                            <p className="text-xs text-gray-500">
                              Account: {assignment.accountUser.username}
                            </p>

                            {assignment.endedAt && (
                              <p className="text-xs text-gray-500">
                                Ended: {formatDate(assignment.endedAt)}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </details>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
