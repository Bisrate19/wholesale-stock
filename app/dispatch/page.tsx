
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";
import DispatchForm from "./dispatch-form";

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

  const [products, warehouses] = await Promise.all([
    db.product.findMany({
      where: {
        active: true,
        isWine: false,
      },
      select: {
        id: true,
        name: true,
        bottlesPerCrate: true,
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

  const warehouseId =
    warehouses.length === 1 ? warehouses[0].id : "";

  const stockLevels = warehouseId
    ? await db.stockLevel.findMany({
        where: {
          locationId: warehouseId,
          product: {
            active: true,
            isWine: false,
          },
        },
        include: {
          product: {
            select: {
              name: true,
              bottlesPerCrate: true,
            },
          },
        },
        orderBy: {
          product: {
            name: "asc",
          },
        },
      })
    : [];

  const productsWithStock = products.map((product) => {
    const stockByLocation: Record<string, number> = {};

    for (const level of stockLevels) {
      if (level.productId === product.id) {
        stockByLocation[warehouseId] = level.quantity;
      }
    }

    return {
      ...product,
      stockByLocation,
    };
  });

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            Multi-product dispatch
          </h1>

          <p className="mt-1 text-sm text-gray-600">
            Dispatch several products together as one customer order.
          </p>
        </div>

        <Link
          href="/"
          className="text-blue-700 underline"
        >
          Dashboard
        </Link>
      </header>

      {params.success === "1" && (
        <div className="rounded border border-green-300 bg-green-50 p-4 text-green-900">
          <p className="font-semibold">
            Dispatch completed successfully.
          </p>

          <p className="mt-1 text-sm">
            Reference: {params.reference || "Unavailable"}
          </p>

          <p className="mt-1 text-sm">
            All products in this order have been deducted from stock.
          </p>
        </div>
      )}

      {params.error && (
        <div className="rounded border border-red-300 bg-red-50 p-4 text-red-800">
          <p className="font-semibold">
            Dispatch failed
          </p>

          <p className="mt-1 text-sm">
            {params.error}
          </p>
        </div>
      )}

      {warehouses.length !== 1 && (
        <div className="rounded border border-yellow-300 bg-yellow-50 p-4 text-sm text-yellow-900">
          {warehouses.length === 0
            ? "No active warehouse is configured."
            : "More than one active warehouse exists. Please contact the owner."}
        </div>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">
            Current Stock
          </h2>

          <span className="text-xs text-gray-500">
            Scroll to see all products
          </span>
        </div>

        {warehouses.length === 1 && stockLevels.length === 0 ? (
          <p className="text-sm text-gray-500">
            No stock balances found.
          </p>
        ) : stockLevels.length > 0 ? (
          <div className="max-h-[260px] overflow-y-auto overflow-x-auto rounded-lg border">
            <table className="w-full border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-gray-100">
                <tr className="border-b text-left">
                  <th className="p-3">Product</th>
                  <th className="p-3">Crates</th>
                  <th className="p-3">Bottles</th>
                </tr>
              </thead>

              <tbody>
                {stockLevels.map((level) => (
                  <tr
                    key={level.id}
                    className="border-b last:border-0"
                  >
                    <td className="p-3 font-medium">
                      {level.product.name}
                    </td>

                    <td className="p-3">
                      {Math.floor(
                        level.quantity /
                          level.product.bottlesPerCrate,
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
        ) : null}
      </section>

      {products.length === 0 ? (
        <div className="rounded border border-yellow-300 bg-yellow-50 p-4 text-yellow-900">
          No active non-wine products are available.
        </div>
      ) : warehouses.length !== 1 ? null : (
        <DispatchForm
          products={productsWithStock}
          warehouseId={warehouseId}
        />
      )}
    </main>
  );
}
