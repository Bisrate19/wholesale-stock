
import { db } from "@/lib/db";
import { receiveAction } from "./actions";
import { requirePermission } from "@/lib/require-auth";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function ReceivePage() {
  // Only users with stock:receive permission can access this page.
  await requirePermission("stock:receive");

  const [products, locations] = await Promise.all([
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
      orderBy: {
        name: "asc",
      },
    }),
  ]);

  const field =
    "w-full rounded border border-gray-300 p-2";

  return (
    <main className="mx-auto max-w-md p-6">
      <div className="mb-6 flex items-center justify-between">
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

      {products.length === 0 || locations.length === 0 ? (
        <div className="rounded border border-yellow-300 bg-yellow-50 p-4 text-sm text-yellow-900">
          {products.length === 0 && (
            <p>No active products are available.</p>
          )}

          {locations.length === 0 && (
            <p>No active warehouse locations are available.</p>
          )}
        </div>
      ) : (
        <form action={receiveAction} className="space-y-4">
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

          <label className="block">
            Into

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
            Save
          </button>
        </form>
      )}
    </main>
  );
}
