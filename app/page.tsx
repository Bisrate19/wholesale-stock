
import Link from "next/link";
import {
  requireAuth,
  getUserPermissions,
} from "@/lib/require-auth";
import { logoutAction } from "@/app/login/actions";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  // Allow every authenticated user to reach the dashboard,
  // even if they do not have dashboard:view.
  const user = await requireAuth();
  const permissions = await getUserPermissions(user);
  const { error } = await searchParams;

  // Dashboard visibility is controlled by individual permissions.
  const canViewStock = permissions.has("stock:view");
  const canViewProducts = permissions.has("products:view");
  const canViewReports = permissions.has("reports:view");

  const canReceive = permissions.has("stock:receive");
  const canDispatch = permissions.has("stock:dispatch");

  const canRequestAdjustment = permissions.has(
    "stock:adjustment:request",
  );
  const canApproveAdjustment = permissions.has(
    "stock:adjustment:approve",
  );

  const canManageUsers = permissions.has("users:manage");
  const canManageSeasonalWorkers = permissions.has(
    "seasonal-workers:manage",
  );

  // Wine Management access.
  const canAccessWine =
    permissions.has("wine:manage") ||
    permissions.has("wine:price");

  const cardClass =
    "group rounded-xl border border-gray-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md";

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-gray-900">
              Tamrat Zemariam
            </h1>
            <p className="mt-1 text-gray-500">
              Wholesale Management System
            </p>
          </div>

          <form action={logoutAction}>
            <button
              type="submit"
              className="rounded-lg border border-red-200 bg-white px-5 py-2.5 font-medium text-red-700 transition hover:bg-red-50"
            >
              Logout
            </button>
          </form>
        </header>

        {error === "forbidden" && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
            You do not have permission to access that feature.
          </div>
        )}

        <section className="mb-8 rounded-2xl bg-gray-900 p-7 text-white shadow-sm">
          <p className="text-sm text-gray-300">Welcome back</p>

          <h2 className="mt-2 text-2xl font-semibold">
            {user.name}
          </h2>

          <div className="mt-4 inline-flex rounded-full bg-white/10 px-4 py-1.5 text-sm text-gray-200">
            {user.role.replaceAll("_", " ")}
          </div>
        </section>

        <section>
          <div className="mb-5">
            <h2 className="text-xl font-semibold text-gray-900">
              Management
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Select a section to continue working.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {canViewStock && (
              <Link href="/stock" className={cardClass}>
                <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                  <span className="text-xl">S</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Stock
                </h3>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                  View current stock balances and recent stock movements.
                </p>
                <p className="mt-4 text-sm font-medium text-blue-700">
                  Open Stock →
                </p>
              </Link>
            )}

            {canAccessWine && (
              <Link href="/wine" className={cardClass}>
                <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
                  <span className="text-xl">W</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Wine Management
                </h3>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Manage wine vehicle operations, assignments and selling prices.
                </p>
                <p className="mt-4 text-sm font-medium text-blue-700">
                  Open Wine Management →
                </p>
              </Link>
            )}

            {canViewReports && (
              <Link href="/reports" className={cardClass}>
                <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                  <span className="text-xl">R</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Stock Reports
                </h3>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Review warehouse balances, receiving history, and dispatch reports.
                </p>
                <p className="mt-4 text-sm font-medium text-blue-700">
                  Open Reports →
                </p>
              </Link>
            )}

            {canViewProducts && (
              <Link href="/products" className={cardClass}>
                <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
                  <span className="text-xl">P</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Products
                </h3>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                  View and manage products in your inventory.
                </p>
                <p className="mt-4 text-sm font-medium text-blue-700">
                  Open Products →
                </p>
              </Link>
            )}

            {canReceive && (
              <Link href="/receive" className={cardClass}>
                <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-green-50 text-green-700">
                  <span className="text-xl">↓</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Receive Stock
                </h3>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Record incoming products and update warehouse stock.
                </p>
                <p className="mt-4 text-sm font-medium text-blue-700">
                  Open Receiving →
                </p>
              </Link>
            )}

            {canDispatch && (
              <Link href="/dispatch" className={cardClass}>
                <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-red-50 text-red-700">
                  <span className="text-xl">↑</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Dispatch Stock
                </h3>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Record outgoing products and deduct quantities from warehouse stock.
                </p>
                <p className="mt-4 text-sm font-medium text-blue-700">
                  Open Dispatch →
                </p>
              </Link>
            )}

            {(canRequestAdjustment || canApproveAdjustment) && (
              <Link
                href="/stock-adjustments"
                className={cardClass}
              >
                <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                  <span className="text-xl">±</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Stock Adjustments
                </h3>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Request stock corrections and review pending adjustments.
                </p>
                <p className="mt-4 text-sm font-medium text-blue-700">
                  Open Adjustments →
                </p>
              </Link>
            )}

            {canManageUsers && (
              <Link href="/users" className={cardClass}>
                <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-orange-50 text-orange-700">
                  <span className="text-xl">U</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  User Management
                </h3>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Create users and manage their system access.
                </p>
                <p className="mt-4 text-sm font-medium text-blue-700">
                  Manage Users →
                </p>
              </Link>
            )}

            {canManageSeasonalWorkers && (
              <Link href="/seasonal-workers" className={cardClass}>
                <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                  <span className="text-xl">W</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Seasonal Worker Management
                </h3>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Register workers, manage assignments, and control the shared account.
                </p>
                <p className="mt-4 text-sm font-medium text-blue-700">
                  Manage Workers →
                </p>
              </Link>
            )}
          </div>
        </section>

        <footer className="mt-12 border-t border-gray-200 pt-5 text-center text-sm text-gray-400">
          Tamrat Zemariam Wholesale Management System
        </footer>
      </div>
    </main>
  );
}
