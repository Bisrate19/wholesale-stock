
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function StockPage() {
  await requirePermission("stock:view");

  // Current stock balances
  const levels = await db.stockLevel.findMany({
    include: {
      product: true,
      location: true,
    },
    orderBy: [
      { location: { name: "asc" } },
      { product: { name: "asc" } },
    ],
  });

  // Latest 50 receiving and dispatch movements
  const movements = await db.stockMovement.findMany({
    where: {
      type: {
        in: ["RECEIVE", "DISPATCH"],
      },
    },
    include: {
      product: true,
      fromLocation: true,
      toLocation: true,
      createdBy: {
        select: {
          id: true,
          name: true,
          username: true,
        },
      },
    },
    orderBy: {
      occurredAt: "desc",
    },
    take: 50,
  });

  // Separate receiving movement IDs and dispatch IDs.
  const receivingIds = movements
    .filter((movement) => movement.type === "RECEIVE")
    .map((movement) => movement.id);

  const dispatchIds = movements
    .filter(
      (movement) =>
        movement.type === "DISPATCH" && movement.dispatchId !== null,
    )
    .map((movement) => movement.dispatchId!);

  // Find the audit records for both types of movement.
  const activityLogs =
    receivingIds.length > 0 || dispatchIds.length > 0
      ? await db.activityLog.findMany({
          where: {
            OR: [
              ...(receivingIds.length > 0
                ? [
                    {
                      action: "STOCK_RECEIVED",
                      entityType: "STOCK_MOVEMENT",
                      entityId: { in: receivingIds },
                    },
                  ]
                : []),

              ...(dispatchIds.length > 0
                ? [
                    {
                      action: "STOCK_DISPATCHED",
                      entityType: "DISPATCH",
                      entityId: { in: dispatchIds },
                    },
                  ]
                : []),
            ],
          },
          include: {
            seasonalWorker: {
              select: {
                name: true,
              },
            },
            seasonalAssignment: {
              include: {
                worker: {
                  select: {
                    name: true,
                  },
                },
              },
            },
          },
        })
      : [];

  // Map activity records by their entity ID.
  const logByEntityId = new Map(
    activityLogs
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

      {/* CURRENT STOCK */}
      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">
          Current Stock
        </h2>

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
                {levels.map((level) => (
                  <tr key={level.id} className="border-b">
                    <td className="py-2">
                      {level.location.name}
                    </td>

                    <td>{level.product.name}</td>

                    <td>
                      {Math.floor(
                        level.quantity /
                          level.product.bottlesPerCrate,
                      )}
                    </td>

                    <td>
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

      {/* RECENT STOCK MOVEMENTS */}
      <section>
        <h2 className="mb-4 text-xl font-semibold">
          Recent Stock Movements
        </h2>

        {movements.length === 0 ? (
          <p>No stock movement records found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th className="py-3 pr-4">Date and Time</th>
                  <th className="pr-4">Type</th>
                  <th className="pr-4">Product</th>
                  <th className="pr-4">Warehouse</th>
                  <th className="pr-4">Crates</th>
                  <th className="pr-4">Bottles</th>
                  <th className="pr-4">Performed By</th>
                  <th>Note</th>
                </tr>
              </thead>

              <tbody>
                {movements.map((movement) => {
                  // Receiving logs use movement ID.
                  // Dispatch logs use dispatch ID.
                  const activityId =
                    movement.type === "RECEIVE"
                      ? movement.id
                      : movement.dispatchId;

                  const activity = activityId
                    ? logByEntityId.get(activityId)
                    : undefined;

                  const actualWorker =
                    activity?.seasonalWorker?.name ??
                    activity?.seasonalAssignment?.worker.name;

                  const performer = actualWorker
                    ? `${actualWorker} (seasonal-worker)`
                    : `${movement.createdBy.name} (${movement.createdBy.username})`;

                  const isReceiving =
                    movement.type === "RECEIVE";

                  const warehouse = isReceiving
                    ? movement.toLocation?.name
                    : movement.fromLocation?.name;

                  const crateSize =
                    movement.product.bottlesPerCrate;

                  return (
                    <tr key={movement.id} className="border-b">
                      <td className="py-3 pr-4 whitespace-nowrap">
                        {movement.occurredAt.toLocaleString(
                          "en-ET",
                          {
                            timeZone: "Africa/Addis_Ababa",
                          },
                        )}
                      </td>

                      <td className="pr-4">
                        <span
                          className={
                            isReceiving
                              ? "font-medium text-green-700"
                              : "font-medium text-red-700"
                          }
                        >
                          {isReceiving ? "RECEIVE" : "DISPATCH"}
                        </span>
                      </td>

                      <td className="pr-4">
                        {movement.product.name}
                      </td>

                      <td className="pr-4">
                        {warehouse ?? "—"}
                      </td>

                      <td className="pr-4">
                        {Math.floor(
                          movement.quantity / crateSize,
                        )}
                      </td>

                      <td className="pr-4">
                        {movement.quantity % crateSize}
                      </td>

                      <td className="pr-4 font-medium">
                        {performer}
                      </td>

                      <td>
                        {movement.note ?? "—"}
                      </td>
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
