
import { db } from "@/lib/db";
import { dispatchAction } from "./actions";
import { requirePermission } from "@/lib/require-auth";
import Link from "next/link";

export const dynamic = "force-dynamic";

type DispatchPageProps = {
  searchParams: Promise<{
    success?: string;
    reference?: string;
    error?: string;
  }>;
};

export default async function DispatchPage({
  searchParams,
}: DispatchPageProps) {
  await requirePermission("stock:dispatch");

  const params = await searchParams;

  const [products, locations, stockLevels] = await Promise.all([
    db.product.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
    }),

    db.location.findMany({
      where: {
        type: "WAREHOUSE",
        active: true,
      },
      orderBy: { name: "asc" },
    }),

    db.stockLevel.findMany({
      where: {
        product: { active: true },
        location: {
          type: "WAREHOUSE",
          active: true,
        },
      },
      include: {
        product: {
          select: {
            name: true,
            bottlesPerCrate: true,
          },
        },
        location: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        product: { name: "asc" },
      },
    }),
  ]);

  const field =
    "w-full rounded border border-gray-300 p-2";

  return (
    <main className="mx-auto max-w-3xl p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">
            Dispatch stock
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Record products leaving the warehouse.
          </p>
        </div>

        <Link href="/" className="text-blue-700 underline">
          Dashboard
        </Link>
      </div>

      {params.success === "1" && (
        <div className="mb-5 rounded border border-green-300 bg-green-50 p-4 text-green-900">
          <p className="font-semibold">
            Dispatch completed successfully.
          </p>
          <p className="mt-1 text-sm">
            Reference: {params.reference || "Unavailable"}
          </p>
          <p className="mt-1 text-sm">
            Warehouse stock has been updated.
          </p>
        </div>
      )}

      {params.error && (
        <div className="mb-5 rounded border border-red-300 bg-red-50 p-4 text-red-800">
          <p className="font-semibold">Dispatch failed</p>
          <p className="mt-1 text-sm">{params.error}</p>
        </div>
      )}

      {products.length === 0 || locations.length === 0 ? (
        <div className="rounded border border-yellow-300 bg-yellow-50 p-4 text-yellow-900">
          {products.length === 0 && (
            <p>No active products are available.</p>
          )}

          {locations.length === 0 && (
            <p>No active warehouses are available.</p>
          )}
        </div>
      ) : (
        <form action={dispatchAction} className="space-y-5">
          <div>
            <h2 className="mb-3 text-lg font-semibold">
              Dispatch details
            </h2>

            <div className="space-y-4">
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
                      {product.name} ({product.bottlesPerCrate} bottles/crate)
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                From warehouse

                <select
                  name="locationId"
                  required
                  defaultValue=""
                  className={field}
                >
                  <option value="" disabled>
                    Select a warehouse
                  </option>

                  {locations.map((location) => (
                    <option
                      key={location.id}
                      value={location.id}
                    >
                      {location.name}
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
                Customer name (optional)

                <input
                  name="customerName"
                  type="text"
                  maxLength={200}
                  className={field}
                  placeholder="Enter customer or business name"
                />
              </label>

              <label className="block">
                Dispatch note (optional)

                <input
                  name="note"
                  type="text"
                  maxLength={500}
                  className={field}
                  placeholder="Add a dispatch note"
                />
              </label>
            </div>
          </div>

          <div className="rounded bg-gray-50 p-4 text-sm text-gray-700">
            <p className="font-semibold">Before submitting</p>
            <p className="mt-1">
              Confirm the product, warehouse and quantities.
              The system will deduct the dispatched quantity
              from warehouse stock immediately.
            </p>
          </div>

          <button
            type="submit"
            className="w-full rounded bg-gray-900 p-3 font-medium text-white hover:bg-gray-800"
          >
            Confirm dispatch
          </button>
        </form>
      )}

      <section className="mt-10">
        <h2 className="mb-3 text-lg font-semibold">
          Current warehouse stock
        </h2>

        {stockLevels.length === 0 ? (
          <p className="text-sm text-gray-500">
            No warehouse stock balances found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b bg-gray-100 text-left">
                  <th className="p-3">Warehouse</th>
                  <th className="p-3">Product</th>
                  <th className="p-3">Crates</th>
                  <th className="p-3">Bottles</th>
                </tr>
              </thead>

              <tbody>
                {stockLevels.map((level) => (
                  <tr
                    key={level.id}
                    className="border-b"
                  >
                    <td className="p-3">
                      {level.location.name}
                    </td>

                    <td className="p-3">
                      {level.product.name}
                    </td>

                    <td className="p-3">
                      {Math.floor(
                        level.quantity /
                          level.product.bottlesPerCrate
                      )}
                    </td>

                    <td className="p-3">
                      {level.quantity %
                        level.product.bottlesPerCrate}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
