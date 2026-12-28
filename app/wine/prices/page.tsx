
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";
import { updateWinePrices } from "./actions";

export const dynamic = "force-dynamic";

const errors: Record<string, string> = {
  invalid: "Invalid form data.",
  "invalid-price":
    "All three prices must be valid positive amounts with no more than two decimal places.",
  "not-found": "The wine product was not found or is inactive.",
};

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Addis_Ababa",
  }).format(date);
}

export default async function WinePricesPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    success?: string;
  }>;
}) {
  const user = await requirePermission("wine:price");

  if (user.role !== "OWNER") {
    redirect("/?error=forbidden");
  }

  const { error, success } = await searchParams;

  const category = await db.category.findUnique({
    where: { name: "Wine" },
    include: {
      products: {
        where: { active: true },
        orderBy: { name: "asc" },
        include: {
          winePriceHistory: {
            orderBy: { changedAt: "desc" },
            take: 5,
            include: {
              changedBy: {
                select: {
                  name: true,
                  username: true,
                },
              },
            },
          },
        },
      },
    },
  });

  const products = category?.active
    ? category.products
    : [];

  const field =
    "mt-1 w-full rounded border border-gray-300 p-2";

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">
            Wine Prices
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Manage wine, bottle, and crate selling prices.
          </p>
        </div>

        <Link href="/" className="text-blue-700 underline">
          Dashboard
        </Link>
      </header>

      {error && errors[error] && (
        <p className="rounded border border-red-300 bg-red-50 p-3 text-red-800">
          {errors[error]}
        </p>
      )}

      {success === "updated" && (
        <p className="rounded border border-green-300 bg-green-50 p-3 text-green-800">
          Prices updated successfully.
        </p>
      )}

      {success === "unchanged" && (
        <p className="rounded border p-3 text-gray-700">
          No price changes were necessary.
        </p>
      )}

      <section className="rounded border p-4">
        <h2 className="mb-2 font-semibold">
          Price management rules
        </h2>
        <ul className="list-inside list-disc space-y-1 text-sm text-gray-600">
          <li>Only OWNER can change wine prices.</li>
          <li>Wine, bottle, and crate prices are independent.</li>
          <li>Every changed price receives a historical record.</li>
          <li>Existing trip and daily-session price snapshots are not changed.</li>
          <li>Prices must be greater than zero.</li>
        </ul>
      </section>

      {!category ? (
        <p className="rounded border p-4 text-gray-600">
          The Wine category does not exist yet.
        </p>
      ) : products.length === 0 ? (
        <p className="rounded border p-4 text-gray-600">
          No active products were found in the Wine category.
        </p>
      ) : (
        <div className="space-y-6">
          {products.map((product) => (
            <section
              key={product.id}
              className="space-y-4 rounded border p-4"
            >
              <div>
                <h2 className="text-lg font-semibold">
                  {product.name}
                </h2>
                <p className="text-sm text-gray-500">
                  {product.bottlesPerCrate} bottles per crate
                </p>
              </div>

              <form
                action={updateWinePrices}
                className="space-y-4"
              >
                <input
                  type="hidden"
                  name="productId"
                  value={product.id}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <label className="block text-sm font-medium">
                    Wine selling price
                    <input
                      className={field}
                      type="number"
                      name="wineSellingPrice"
                      min="0.01"
                      max="9999999999.99"
                      step="0.01"
                      required
                      defaultValue={
                        product.wineSellingPrice?.toFixed(2) ?? ""
                      }
                    />
                  </label>

                  <label className="block text-sm font-medium">
                    Bottle price
                    <input
                      className={field}
                      type="number"
                      name="bottlePrice"
                      min="0.01"
                      max="9999999999.99"
                      step="0.01"
                      required
                      defaultValue={
                        product.bottlePrice?.toFixed(2) ?? ""
                      }
                    />
                  </label>

                  <label className="block text-sm font-medium">
                    Crate price
                    <input
                      className={field}
                      type="number"
                      name="cratePrice"
                      min="0.01"
                      max="9999999999.99"
                      step="0.01"
                      required
                      defaultValue={
                        product.cratePrice?.toFixed(2) ?? ""
                      }
                    />
                  </label>
                </div>

                <label className="block text-sm font-medium">
                  Change note (optional)
                  <input
                    className={field}
                    type="text"
                    name="note"
                    maxLength={500}
                    placeholder="Reason for changing prices"
                  />
                </label>

                <button
                  type="submit"
                  className="rounded bg-gray-900 px-4 py-2 text-white hover:bg-gray-700"
                >
                  Save prices
                </button>
              </form>

              <div className="border-t pt-3">
                <h3 className="mb-2 text-sm font-semibold">
                  Recent price history
                </h3>

                {product.winePriceHistory.length === 0 ? (
                  <p className="text-sm text-gray-500">
                    No price changes recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {product.winePriceHistory.map((history) => (
                      <div
                        key={history.id}
                        className="border-b pb-2 text-sm"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <span className="font-medium">
                            {history.priceType} price
                          </span>
                          <span className="text-gray-500">
                            {formatDate(history.changedAt)}
                          </span>
                        </div>

                        <p className="text-gray-700">
                          {history.oldPrice?.toFixed(2) ?? "Not set"}
                          {" → "}
                          {history.newPrice.toFixed(2)}
                        </p>

                        <p className="text-gray-500">
                          Changed by {history.changedBy.name}
                          {" "}
                          ({history.changedBy.username})
                        </p>

                        {history.note && (
                          <p className="text-gray-600">
                            Note: {history.note}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
