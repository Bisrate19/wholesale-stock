import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";
import Link from "next/link";
import ReceiveForm from "./receive-form";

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

  const warehouseAvailable = warehouses.length === 1;

  return (
    <main className="mx-auto max-w-4xl space-y-5 p-6">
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
        <ReceiveForm products={products} />
      )}
    </main>
  );
}