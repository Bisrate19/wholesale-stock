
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

  // Latest approved adjustment for each product/location in Current Stock.
  // This query is separate from the 50-row history table so older adjustments
  // can still be marked in Current Stock.
  const adjustmentMarkRecords =
    levels.length > 0
      ? await db.stockAdjustment.findMany({
          where: {
            status: "APPROVED",
            productId: {
              in: [...new Set(levels.map((level) => level.productId))],
            },
            locationId: {
              in: [...new Set(levels.map((level) => level.locationId))],
            },
          },
          select: {
            productId: true,
            locationId: true,
            quantityChange: true,
            reviewedAt: true,
          },
          orderBy: {
            reviewedAt: "desc",
          },
        })
      : [];

  // Records are ordered newest first, so keep only the first adjustment
  // for each product/location pair.
  const latestAdjustmentByStockKey = new Map<
    string,
    (typeof adjustmentMarkRecords)[number]
  >();

  for (const adjustment of adjustmentMarkRecords) {
    const key = `${adjustment.locationId}:${adjustment.productId}`;

    if (!latestAdjustmentByStockKey.has(key)) {
      latestAdjustmentByStockKey.set(key, adjustment);
    }
  }

  // Latest 50 receiving movements
  const receivingMovements = await db.stockMovement.findMany({
    where: {
      type: "RECEIVE",
    },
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
     receiving: {
  select: {
    referenceNo: true,
    supplierName: true,
    driverName: true,
    note: true,
  },
},
    },
    orderBy: {
      occurredAt: "desc",
    },
    take: 50,
  });

  // Latest 50 dispatch records
  const dispatches = await db.dispatch.findMany({
    include: {
      createdBy: {
        select: {
          id: true,
          name: true,
          username: true,
        },
      },
      items: {
        include: {
          product: true,
        },
        orderBy: {
          product: {
            name: "asc",
          },
        },
      },
      movements: {
        include: {
          fromLocation: true,
        },
      },
    },
    orderBy: {
      occurredAt: "desc",
    },
    take: 50,
  });

  // Latest 50 approved stock adjustments
  const adjustments = await db.stockAdjustment.findMany({
    where: {
      status: "APPROVED",
    },
    include: {
      product: true,
      location: true,
      requester: {
        select: {
          name: true,
          username: true,
        },
      },
      reviewer: {
        select: {
          name: true,
          username: true,
        },
      },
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
    orderBy: {
      reviewedAt: "desc",
    },
    take: 50,
  });

  // Collect IDs for activity-log lookup
  const receivingIds = receivingMovements.map(
    (movement) => movement.id,
  );

  const dispatchIds = dispatches.map(
    (dispatch) => dispatch.id,
  );

  // Load audit records for receiving and dispatch operations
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

  // Map activity records by entity ID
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

                    <td>
                      <span>{level.product.name}</span>
                      {(() => {
                        const adjustment = latestAdjustmentByStockKey.get(
                          `${level.locationId}:${level.productId}`,
                        );

                        if (!adjustment) return null;

                        const absoluteQuantity = Math.abs(
                          adjustment.quantityChange,
                        );
                        const crates = Math.floor(
                          absoluteQuantity / level.product.bottlesPerCrate,
                        );
                        const bottles =
                          absoluteQuantity % level.product.bottlesPerCrate;
                        const direction =
                          adjustment.quantityChange > 0 ? "Added" : "Removed";
                        const adjustmentDate =
                          adjustment.reviewedAt?.toLocaleString("en-ET", {
                            timeZone: "Africa/Addis_Ababa",
                          }) ?? "Date not recorded";

                        return (
                          <span
                            className="ml-1 inline-flex cursor-help align-middle text-amber-600"
                            title={`${adjustmentDate} · ${direction}: ${crates} crates, ${bottles} bottles`}
                            aria-label={`Stock adjusted. ${adjustmentDate}. ${direction}: ${crates} crates, ${bottles} bottles.`}
                          >
                            <span aria-hidden="true">●</span>
                          </span>
                        );
                      })()}
                    </td>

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

      {/* RECENT STOCK RECEIVING */}
      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">
          Recent Stock Receiving
        </h2>

        {receivingMovements.length === 0 ? (
          <p>No stock receiving records found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th className="py-3 pr-4">Date and Time</th>
                  <th className="pr-4">Reference</th>
                  <th className="pr-4">Product</th>
                  <th className="pr-4">Warehouse</th>
                  <th className="pr-4">Supplier</th>
                  <th className="pr-4">Incoming Driver</th>
                  <th className="pr-4">Crates</th>
                  <th className="pr-4">Bottles</th>
                  <th className="pr-4">Received By</th>
                  <th>Note</th>
                </tr>
              </thead>

              <tbody>
                {receivingMovements.map((movement) => {
                  const activity = logByEntityId.get(
                    movement.id,
                  );

                  const actualWorker =
                    activity?.seasonalWorker?.name ??
                    activity?.seasonalAssignment?.worker.name;

                  const performer = actualWorker
                    ? `${actualWorker} (seasonal-worker)`
                    : `${movement.createdBy.name} (${movement.createdBy.username})`;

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

                      <td className="pr-4 whitespace-nowrap">
                        {movement.receiving?.referenceNo ?? "—"}
                      </td>

                      <td className="pr-4">
                        {movement.product.name}
                      </td>

                      <td className="pr-4">
                        {movement.toLocation?.name ?? "—"}
                      </td>

                      <td className="pr-4">
                        {movement.receiving?.supplierName ??
                          "Not specified"}
                      </td>

                      <td className="pr-4">
                        {movement.receiving?.driverName ??
                          "Not specified"}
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
  {movement.receiving?.note ?? movement.note ?? "—"}
</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* RECENT STOCK DISPATCHES */}
      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">
          Recent Stock Dispatches
        </h2>

        {dispatches.length === 0 ? (
          <p>No stock dispatch records found.</p>
        ) : (
          <div className="space-y-6">
            {dispatches.map((dispatch) => {
              const activity = logByEntityId.get(
                dispatch.id,
              );

              const actualWorker =
                activity?.seasonalWorker?.name ??
                activity?.seasonalAssignment?.worker.name;

              const performer = actualWorker
                ? `${actualWorker} (seasonal-worker)`
                : `${dispatch.createdBy.name} (${dispatch.createdBy.username})`;

              return (
                <div
                  key={dispatch.id}
                  className="overflow-hidden rounded-lg border"
                >
                  {/* Dispatch header */}
                  <div className="border-b bg-gray-50 p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold">
                        Dispatch {dispatch.referenceNo}
                      </h3>

                      <span className="text-sm text-gray-600">
                        {dispatch.occurredAt.toLocaleString(
                          "en-ET",
                          {
                            timeZone: "Africa/Addis_Ababa",
                          },
                        )}
                      </span>
                    </div>

                    <div className="grid gap-2 text-sm sm:grid-cols-2">
                      <p>
                        <span className="font-medium">
                          Customer:
                        </span>{" "}
                        {dispatch.customerName || "Not specified"}
                      </p>

                      <p>
                        <span className="font-medium">
                          Driver:
                        </span>{" "}
                        {dispatch.driverName || "Not specified"}
                      </p>

                      <p>
                        <span className="font-medium">
                          Dispatched By:
                        </span>{" "}
                        {performer}
                      </p>

                      <p>
                        <span className="font-medium">
                          Warehouse:
                        </span>{" "}
                        {dispatch.movements[0]?.fromLocation?.name ??
                          "—"}
                      </p>

                      <p>
                        <span className="font-medium">
                          Items:
                        </span>{" "}
                        {dispatch.items.length}
                      </p>

                      {dispatch.note && (
                        <p className="sm:col-span-2">
                          <span className="font-medium">
                            Note:
                          </span>{" "}
                          {dispatch.note}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* All products belonging to this dispatch */}
                  <div className="overflow-x-auto p-4">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="py-2 pr-4">Product</th>
                          <th className="pr-4">Crates</th>
                          <th className="pr-4">Bottles</th>
                        </tr>
                      </thead>

                      <tbody>
                        {dispatch.items.map((item) => {
                          const crateSize =
                            item.product.bottlesPerCrate;

                          return (
                            <tr
                              key={item.id}
                              className="border-b last:border-0"
                            >
                              <td className="py-3 pr-4">
                                {item.product.name}
                              </td>

                              <td className="pr-4">
                                {Math.floor(
                                  item.quantity / crateSize,
                                )}
                              </td>

                              <td className="pr-4">
                                {item.quantity % crateSize}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* RECENT APPROVED STOCK ADJUSTMENTS */}
      <section className="mb-10">
        <h2 className="mb-2 text-xl font-semibold">
          Recent Stock Adjustments
        </h2>

        <p className="mb-4 text-sm text-gray-500">
          Approved stock corrections that have changed warehouse balances.
        </p>

        {adjustments.length === 0 ? (
          <p>No approved stock adjustments found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th className="py-3 pr-4">Approved Date</th>
                  <th className="pr-4">Reference</th>
                  <th className="pr-4">Product</th>
                  <th className="pr-4">Warehouse</th>
                  <th className="pr-4">Adjustment</th>
                  <th className="pr-4">Reason</th>
                  <th className="pr-4">Requested By</th>
                  <th className="pr-4">Approved By</th>
                </tr>
              </thead>

              <tbody>
                {adjustments.map((adjustment) => {
                  const crateSize =
                    adjustment.product.bottlesPerCrate;

                  const absoluteQuantity = Math.abs(
                    adjustment.quantityChange,
                  );

                  const crates = Math.floor(
                    absoluteQuantity / crateSize,
                  );

                  const bottles =
                    absoluteQuantity % crateSize;

                  const direction =
                    adjustment.quantityChange > 0
                      ? "Added"
                      : "Removed";

                  const actualWorker =
                    adjustment.seasonalWorker?.name ??
                    adjustment.seasonalAssignment?.worker.name;

                  const requester = actualWorker
                    ? `${actualWorker} (seasonal-worker)`
                    : `${adjustment.requester.name} (${adjustment.requester.username})`;

                  return (
                    <tr
                      key={adjustment.id}
                      className="border-b"
                    >
                      <td className="py-3 pr-4 whitespace-nowrap">
                        {adjustment.reviewedAt?.toLocaleString(
                          "en-ET",
                          {
                            timeZone: "Africa/Addis_Ababa",
                          },
                        ) ?? "—"}
                      </td>

                      <td className="pr-4 whitespace-nowrap">
                        {adjustment.referenceNo}
                      </td>

                      <td className="pr-4">
                        {adjustment.product.name}
                      </td>

                      <td className="pr-4">
                        {adjustment.location.name}
                      </td>

                      <td className="pr-4 whitespace-nowrap font-medium">
                        <span
                          className={
                            adjustment.quantityChange > 0
                              ? "text-green-700"
                              : "text-red-700"
                          }
                        >
                          {direction}: {crates} crates, {bottles} bottles
                        </span>
                      </td>

                      <td className="pr-4">
                        {adjustment.reason}
                      </td>

                      <td className="pr-4">
                        {requester}
                      </td>

                      <td className="pr-4">
                        {adjustment.reviewer
                          ? `${adjustment.reviewer.name} (${adjustment.reviewer.username})`
                          : "Not recorded"}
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
