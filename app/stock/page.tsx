import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function StockPage() {
  await requirePermission("stock:view");

  // Current stock balances
  const levels = await db.stockLevel.findMany({
    include: { product: true, location: true },
    orderBy: [
      { location: { name: "asc" } },
      { product: { name: "asc" } },
    ],
  });

  // Latest 50 stock receiving movements
  const receivingMovements = await db.stockMovement.findMany({
    where: { type: "RECEIVE" },
    include: {
      product: true,
      toLocation: true,
      createdBy: {
        select: {
          id: true,
          name: true,
          username: true,
        },
      },
    },
    orderBy: { occurredAt: "desc" },
    take: 50,
  });

  // Find the actual seasonal worker associated with each movement
  const movementIds = receivingMovements.map((movement) => movement.id);

  const receivingLogs = movementIds.length
    ? await db.activityLog.findMany({
        where: {
          action: "STOCK_RECEIVED",
          entityType: "STOCK_MOVEMENT",
          entityId: { in: movementIds },
        },
        include: {
          seasonalWorker: {
            select: { name: true },
          },
          seasonalAssignment: {
            include: {
              worker: {
                select: { name: true },
              },
            },
          },
        },
      })
    : [];

  const logByMovementId = new Map(
    receivingLogs
      .filter((log) => log.entityId !== null)
      .map((log) => [log.entityId!, log]),
  );

  return (
    <main className="mx-auto max-w-6xl p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Stock</h1>
        <Link href="/" className="text-blue-700 underline">
          Dashboard
        </Link>
      </div>

      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">Current Stock</h2>

        {levels.length === 0 ? (
          <p>No stock yet. Receive some first.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b">
                  <th className="py-2">Location</th>
                  <th>Product</th>
                  <th>Crates</th>
                  <th>Bottles</th>
                </tr>
              </thead>

              <tbody>
                {levels.map((l) => (
                  <tr key={l.id} className="border-b">
                    <td className="py-2">{l.location.name}</td>
                    <td>{l.product.name}</td>
                    <td>
                      {Math.floor(
                        l.quantity / l.product.bottlesPerCrate,
                      )}
                    </td>
                    <td>
                      {l.quantity % l.product.bottlesPerCrate}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-4 text-xl font-semibold">
          Recent Stock Receiving
        </h2>

        {receivingMovements.length === 0 ? (
          <p>No receiving records found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th className="py-3 pr-4">Date and Time</th>
                  <th className="pr-4">Product</th>
                  <th className="pr-4">Location</th>
                  <th className="pr-4">Crates</th>
                  <th className="pr-4">Bottles</th>
                  <th className="pr-4">Received By</th>
                  <th>Note</th>
                </tr>
              </thead>

              <tbody>
                {receivingMovements.map((movement) => {
                  const activity = logByMovementId.get(movement.id);

                  const actualWorker =
                    activity?.seasonalWorker?.name ??
                    activity?.seasonalAssignment?.worker.name;

                  const receiver = actualWorker
                    ? `${actualWorker} (seasonal-worker)`
                    : `${movement.createdBy.name} (${movement.createdBy.username})`;

                  return (
                    <tr key={movement.id} className="border-b">
                      <td className="py-3 pr-4 whitespace-nowrap">
                        {movement.occurredAt.toLocaleString("en-ET", {
                          timeZone: "Africa/Addis_Ababa",
                        })}
                      </td>

                      <td className="pr-4">{movement.product.name}</td>

                      <td className="pr-4">
                        {movement.toLocation?.name ?? "—"}
                      </td>

                      <td className="pr-4">
                        {Math.floor(
                          movement.quantity /
                            movement.product.bottlesPerCrate,
                        )}
                      </td>

                      <td className="pr-4">
                        {movement.quantity %
                          movement.product.bottlesPerCrate}
                      </td>

                      <td className="pr-4 font-medium">
                        {receiver}
                      </td>

                      <td>{movement.note ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
