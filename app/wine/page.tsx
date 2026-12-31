
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  requireAuth,
  getUserPermissions,
} from "@/lib/require-auth";
import { logoutAction } from "@/app/login/actions";

export const dynamic = "force-dynamic";

export default async function WineDashboardPage() {
  const user = await requireAuth();
  const permissions = await getUserPermissions(user);

  const canManageWine = permissions.has("wine:manage");
  const canManagePrices = permissions.has("wine:price");
  const isOwner = user.role === "OWNER";

  if (!canManageWine && !canManagePrices) {
    redirect("/?error=forbidden");
  }

  const cardClass =
    "group rounded-xl border border-gray-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md";

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/"
              className="text-sm text-blue-700 hover:underline"
            >
              ← Wholesale Dashboard
            </Link>

            <h1 className="mt-3 text-3xl font-bold tracking-tight text-gray-900">
              Wine Management
            </h1>

            <p className="mt-1 text-gray-500">
              Vehicle operations, wine inventory and daily sales management.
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

        <section className="mb-8 rounded-2xl bg-gray-900 p-7 text-white shadow-sm">
          <p className="text-sm text-gray-300">Welcome back</p>
          <h2 className="mt-2 text-2xl font-semibold">
            {user.name}
          </h2>
          <p className="mt-2 text-sm text-gray-300">
            Wine operations workspace
          </p>
        </section>

        <section>
          <div className="mb-5">
            <h2 className="text-xl font-semibold text-gray-900">
              Management Modules
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Select an available module to continue.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {canManageWine && (
              <Link
                href="/wine/vehicles"
                className={cardClass}
              >
                <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
                  <span className="text-xl">V</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Vehicle Management
                </h3>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Register vehicles, update their details and manage operational status.
                </p>
                <p className="mt-4 text-sm font-medium text-blue-700">
                  Open Vehicles →
                </p>
              </Link>
            )}

            {canManageWine && (
              <Link
                href="/wine/assignments"
                className={cardClass}
              >
                <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                  <span className="text-xl">A</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Vehicle Assignments
                </h3>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Assign drivers and salespeople to vehicles for each business day.
                </p>
                <p className="mt-4 text-sm font-medium text-blue-700">
                  Open Assignments →
                </p>
              </Link>
            )}

            {isOwner && (
              <Link
                href="/wine/standards"
                className={cardClass}
              >
                <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                  <span className="text-xl">S</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Vehicle Standard Loads
                </h3>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Configure target wine quantities for each vehicle, including crates and loose bottles.
                </p>
                <p className="mt-4 text-sm font-medium text-blue-700">
                  Manage Load Standards →
                </p>
              </Link>
            )}

            {canManagePrices && (
              <Link
                href="/wine/prices"
                className={cardClass}
              >
                <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
                  <span className="text-xl">P</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Wine Prices
                </h3>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                  Manage wine, bottle and crate selling prices and their history.
                </p>
                <p className="mt-4 text-sm font-medium text-blue-700">
                  Open Price Management →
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
