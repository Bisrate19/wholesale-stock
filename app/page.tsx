
import Link from "next/link";
import { requirePermission } from "@/lib/require-auth";
import { logoutAction } from "@/app/login/actions";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requirePermission("dashboard:view");
  const { error } = await searchParams;

  return (
    <main className="mx-auto max-w-4xl p-6">
      <header className="mb-8 flex items-center justify-between border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold">
            Tamrat Zemariam
          </h1>
          <p className="text-sm text-gray-500">
            Wholesale Management System
          </p>
        </div>

        <form action={logoutAction}>
          <button className="rounded bg-gray-900 px-4 py-2 text-white">
            Logout
          </button>
        </form>
      </header>

      {error === "forbidden" && (
        <p className="mb-4 rounded bg-red-50 p-3 text-red-700">
          You do not have permission to access that feature.
        </p>
      )}

      <section className="mb-8">
        <h2 className="text-xl font-semibold">
          Welcome, {user.name}
        </h2>
        <p className="text-gray-600">
          Role: {user.role}
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/stock"
          className="rounded-lg border p-5 hover:bg-gray-50"
        >
          <h2 className="font-semibold">Stock</h2>
          <p className="text-sm text-gray-500">
            View current stock levels
          </p>
        </Link>

        {user.role !== "ENCODER" && (
          <Link
            href="/products"
            className="rounded-lg border p-5 hover:bg-gray-50"
          >
            <h2 className="font-semibold">Products</h2>
            <p className="text-sm text-gray-500">
              Manage products and categories
            </p>
          </Link>
        )}

        <Link
          href="/receive"
          className="rounded-lg border p-5 hover:bg-gray-50"
        >
          <h2 className="font-semibold">Receive stock</h2>
          <p className="text-sm text-gray-500">
            Record incoming stock
          </p>
        </Link>

        {user.role === "OWNER" && (
          
  <>
    <Link
      href="/users"
      className="rounded-lg border p-5 hover:bg-gray-50"
    >
      <h2 className="font-semibold">User Management</h2>
      <p className="text-sm text-gray-500">
        Create and manage permanent system users
      </p>
    </Link>

    <Link
      href="/seasonal-workers"
      className="rounded-lg border p-5 hover:bg-gray-50"
    >
      <h2 className="font-semibold">Seasonal Worker Management</h2>
      <p className="text-sm text-gray-500">
        Register workers, manage assignments, PINs, and permissions
      </p>

      
    </Link>
  </>
)}
        
      </section>
    </main>
  );
}
