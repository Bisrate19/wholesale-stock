
import { db } from "@/lib/db";
import { receiveAction } from "./actions";
import { requirePermission } from "@/lib/require-auth";
import Link from "next/link";

export const dynamic = "force-dynamic";

type ReceivePageProps = {
  searchParams: Promise<{
    error?: string;
  }>;
};

export default async function ReceivePage({
  searchParams,
}: ReceivePageProps) {
  await requirePermission("stock:receive");

  const params = await searchParams;

  const [products, warehouses] = await Promise.all([
    db.product.findMany({
      where: {
        active: true,
      },
      orderBy: {
        name: "asc",
      },
    }),

    db.location.findMany({
      where: {
        type: "WAREHOUSE",
        active: true,
      },
      select: {
        id: true,
      },
    }),
  ]);

  const field =
    "w-full rounded border border-gray-300 p-2";

  const warehouseAvailable = warehouses.length === 1;

  return (
    <main className="mx-auto max-w-md space-y-5 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">
          Receive stock
        </h1>

        <Link
          href="/"
          className="text-blue-700 underline"
        >
          Dashboard
        </Link>
      </div>

      {params.error && (
        <div className="rounded border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          {params.error}
        </div>
      )}

      {!warehouseAvailable && (
        <div className="rounded border border-yellow-300 bg-yellow-50 p-4 text-sm text-yellow-900">
          {warehouses.length === 0
            ? "No active warehouse is configured."
            : "More than one active warehouse exists. Please contact the owner."}
        </div>
      )}

      {products.length === 0 && (
        <div className="rounded border border-yellow-300 bg-yellow-50 p-4 text-sm text-yellow-900">
          No active products are available.
        </div>
      )}

      {products.length > 0 && warehouseAvailable && (
        <form action={receiveAction} className="space-y-4">
          <label className="block">
            Supplier name
            <input
              name="supplierName"
              type="text"
              maxLength={200}
              className={field}
              placeholder="Enter supplier or company name"
            />
          </label>

          <label className="block">
            Incoming driver name
            <input
              name="driverName"
              type="text"
              maxLength={200}
              className={field}
              placeholder="Enter the driver's name"
            />
          </label>

          <label className="block">
            Product
            <select
              name="productId"
              required
              defaultValue=""
              className={field}
            >
              <option value="" disabled>
                Select a product
              </option>

              {products.map((product) => (
                <option
                  key={product.id}
                  value={product.id}
                >
                  {product.name}
                </option>
              ))}
            </select>
          </label>

          <div className="flex gap-3">
            <label className="block flex-1">
              Crates
              <input
                name="crates"
                type="number"
                min="0"
                step="1"
                defaultValue="0"
                required
                className={field}
              />
            </label>

            <label className="block flex-1">
              Extra bottles
              <input
                name="bottles"
                type="number"
                min="0"
                step="1"
                defaultValue="0"
                required
                className={field}
              />
            </label>
          </div>

          <label className="block">
            Note (optional)
            <input
              name="note"
              type="text"
              maxLength={500}
              className={field}
              placeholder="Add a receiving note"
            />
          </label>

          <button
            type="submit"
            className="w-full rounded bg-gray-900 p-3 text-white hover:bg-gray-800"
          >
            Save receiving
          </button>
        </form>
      )}
    </main>
  );
}
