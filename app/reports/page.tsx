
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";

export const dynamic = "force-dynamic";

type ReportsPageProps = {
  searchParams: Promise<{
    from?: string;
    to?: string;
    productId?: string;
  }>;
};

// Ethiopia uses UTC+3. Validate the calendar date independently of UTC
// so a valid local date is not rejected because toISOString() returns
// the previous UTC date.
function getDateBoundary(value?: string, endOfDay = false) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return undefined;
  }

  const [year, month, day] = value.split("-").map(Number);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));

  if (
    calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 ||
    calendarDate.getUTCDate() !== day
  ) {
    return undefined;
  }

  const localMidnight = new Date(`${value}T00:00:00+03:00`);

  if (Number.isNaN(localMidnight.getTime())) {
    return undefined;
  }

  // Exclusive upper boundary: midnight at the start of the following day.
  return endOfDay
    ? new Date(localMidnight.getTime() + 24 * 60 * 60 * 1000)
    : localMidnight;
}

function formatDate(date: Date) {
  return date.toLocaleString("en-ET", {
    timeZone: "Africa/Addis_Ababa",
  });
}

function formatQuantity(quantity: number, crateSize: number) {
  return {
    crates: Math.floor(quantity / crateSize),
    bottles: quantity % crateSize,
  };
}

export default async function ReportsPage({
  searchParams,
}: ReportsPageProps) {
  // Access is controlled by the individual reports:view permission.
  await requirePermission("reports:view");

  const params = await searchParams;

  const fromDate = getDateBoundary(params.from);
  const toDate = getDateBoundary(params.to, true);
  const productId = params.productId || undefined;

  const [products, stockLevels] = await Promise.all([
    db.product.findMany({
      where: { active: true },
      select: {
        id: true,
        name: true,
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
        product: true,
      },
      orderBy: {
        product: { name: "asc" },
      },
    }),
  ]);

  // These filters apply to both receiving and dispatch records.
  const movementWhere = {
    type: {
      in: ["RECEIVE" as const, "DISPATCH" as const],
    },

    ...(fromDate || toDate
      ? {
          occurredAt: {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lt: toDate } : {}),
          },
        }
      : {}),

    ...(productId ? { productId } : {}),
  };

  const movements = await db.stockMovement.findMany({
    where: movementWhere,
    include: {
      product: true,
      createdBy: {
        select: {
          name: true,
          username: true,
        },
      },
      receiving: {
        select: {
          referenceNo: true,
          supplierName: true,
          driverName: true,
        },
      },
      dispatch: {
        select: {
          id: true,
          referenceNo: true,
          customerName: true,
          driverName: true,
        },
      },
    },
    orderBy: {
      occurredAt: "desc",
    },
  });

  // Approved adjustments are queried separately from receiving and dispatch.
  // The approval date is used for the report date filter.
  const approvedAdjustments = await db.stockAdjustment.findMany({
    where: {
      status: "APPROVED",
      reviewedAt: {
        not: null,
        ...(fromDate ? { gte: fromDate } : {}),
        ...(toDate ? { lt: toDate } : {}),
      },
      ...(productId ? { productId } : {}),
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
    },
    orderBy: {
      reviewedAt: "desc",
    },
  });

  // Find seasonal-worker attribution from existing activity logs.
  const receivingIds = movements
    .filter((movement) => movement.type === "RECEIVE")
    .map((movement) => movement.id);

  const dispatchIds = [
    ...new Set(
      movements
        .filter((movement) => movement.type === "DISPATCH")
        .map((movement) => movement.dispatchId)
        .filter((id): id is string => id !== null),
    ),
  ];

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

  const activityByEntityId = new Map(
    activityLogs
      .filter((log) => log.entityId !== null)
      .map((log) => [log.entityId!, log]),
  );

  const receivingMovements = movements.filter(
    (movement) => movement.type === "RECEIVE",
  );

  const dispatchMovements = movements.filter(
    (movement) => movement.type === "DISPATCH",
  );

  const totalReceived = receivingMovements.reduce(
    (sum, movement) => sum + movement.quantity,
    0,
  );

  const totalDispatched = dispatchMovements.reduce(
    (sum, movement) => sum + movement.quantity,
    0,
  );

  const totalAdjustmentChange = approvedAdjustments.reduce(
    (sum, adjustment) => sum + adjustment.quantityChange,
    0,
  );

  const totalAdjustmentIncrease = approvedAdjustments
    .filter((adjustment) => adjustment.quantityChange > 0)
    .reduce((sum, adjustment) => sum + adjustment.quantityChange, 0);

  const totalAdjustmentDecrease = approvedAdjustments
    .filter((adjustment) => adjustment.quantityChange < 0)
    .reduce((sum, adjustment) => sum + Math.abs(adjustment.quantityChange), 0);

  function getPerformer(movement: (typeof movements)[number]) {
    const entityId =
      movement.type === "RECEIVE"
        ? movement.id
        : movement.dispatchId;

    const activity = entityId
      ? activityByEntityId.get(entityId)
      : undefined;

    const workerName =
      activity?.seasonalWorker?.name ??
      activity?.seasonalAssignment?.worker.name;

    return workerName
      ? `${workerName} (seasonal-worker)`
      : `${movement.createdBy.name} (${movement.createdBy.username})`;
  }

  function renderMovementTable(
    rows: typeof movements,
    type: "RECEIVE" | "DISPATCH",
  ) {
    if (rows.length === 0) {
      return (
        <p className="rounded-lg border p-4 text-sm text-gray-500">
          No {type === "RECEIVE" ? "receiving" : "dispatch"} records found
          for the selected filters.
        </p>
      );
    }

    return (
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-100">
            <tr>
              <th className="whitespace-nowrap p-3">Date</th>
              <th className="p-3">Reference</th>
              <th className="p-3">
                {type === "RECEIVE" ? "Supplier" : "Customer"}
              </th>
              <th className="p-3">Driver</th>
              <th className="p-3">Product</th>
              <th className="p-3">Crates</th>
              <th className="p-3">Bottles</th>
              <th className="p-3">
                {type === "RECEIVE" ? "Received By" : "Dispatched By"}
              </th>
              <th className="p-3">Note</th>
            </tr>
          </thead>

          <tbody>
            {rows.map((movement) => {
              const quantity = formatQuantity(
                movement.quantity,
                movement.product.bottlesPerCrate,
              );

              const reference =
                type === "RECEIVE"
                  ? movement.receiving?.referenceNo
                  : movement.dispatch?.referenceNo;

              const businessName =
                type === "RECEIVE"
                  ? movement.receiving?.supplierName
                  : movement.dispatch?.customerName;

              const driverName =
                type === "RECEIVE"
                  ? movement.receiving?.driverName
                  : movement.dispatch?.driverName;

              return (
                <tr key={movement.id} className="border-t">
                  <td className="whitespace-nowrap p-3">
                    {formatDate(movement.occurredAt)}
                  </td>

                  <td className="whitespace-nowrap p-3">
                    {reference ?? "—"}
                  </td>

                  <td className="p-3">
                    {businessName ?? "—"}
                  </td>

                  <td className="p-3">
                    {driverName ?? "—"}
                  </td>

                  <td className="p-3">
                    {movement.product.name}
                  </td>

                  <td className="p-3">
                    {quantity.crates}
                  </td>

                  <td className="p-3">
                    {quantity.bottles}
                  </td>

                  <td className="whitespace-nowrap p-3">
                    {getPerformer(movement)}
                  </td>

                  <td className="p-3">
                    {movement.note ?? "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  function renderAdjustmentTable() {
    if (approvedAdjustments.length === 0) {
      return (
        <p className="rounded-lg border p-4 text-sm text-gray-500">
          No approved stock adjustments found for the selected filters.
        </p>
      );
    }

    return (
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-100">
            <tr>
              <th className="whitespace-nowrap p-3">Approval Date</th>
              <th className="p-3">Reference</th>
              <th className="p-3">Product</th>
              <th className="p-3">Warehouse</th>
              <th className="p-3">Adjustment</th>
              <th className="p-3">Crates</th>
              <th className="p-3">Bottles</th>
              <th className="p-3">Reason</th>
              <th className="p-3">Requested By</th>
              <th className="p-3">Approved By</th>
            </tr>
          </thead>

          <tbody>
            {approvedAdjustments.map((adjustment) => {
              const absoluteChange = Math.abs(adjustment.quantityChange);

              const quantity = formatQuantity(
                absoluteChange,
                adjustment.product.bottlesPerCrate,
              );

              const isIncrease = adjustment.quantityChange > 0;

              const requesterName = adjustment.seasonalWorker?.name
                ? `${adjustment.seasonalWorker.name} (seasonal-worker)`
                : `${adjustment.requester.name} (${adjustment.requester.username})`;

              const reviewerName = adjustment.reviewer
                ? `${adjustment.reviewer.name} (${adjustment.reviewer.username})`
                : "—";

              return (
                <tr key={adjustment.id} className="border-t">
                  <td className="whitespace-nowrap p-3">
                    {formatDate(
                      adjustment.reviewedAt ?? adjustment.requestedAt,
                    )}
                  </td>

                  <td className="whitespace-nowrap p-3">
                    {adjustment.referenceNo}
                  </td>

                  <td className="p-3">
                    {adjustment.product.name}
                  </td>

                  <td className="p-3">
                    {adjustment.location.name}
                  </td>

                  <td className="p-3">
                    <span
                      className={
                        isIncrease
                          ? "font-medium text-green-700"
                          : "font-medium text-red-700"
                      }
                    >
                      {isIncrease ? "Increase" : "Decrease"}
                    </span>
                  </td>

                  <td className="p-3">
                    {quantity.crates}
                  </td>

                  <td className="p-3">
                    {quantity.bottles}
                  </td>

                  <td className="p-3">
                    {adjustment.reason}
                  </td>

                  <td className="whitespace-nowrap p-3">
                    {requesterName}
                  </td>

                  <td className="whitespace-nowrap p-3">
                    {reviewerName}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  const selectedProduct = products.find(
    (product) => product.id === productId,
  );

  const hasFilters = Boolean(params.from || params.to || productId);

  return (
    <main className="mx-auto max-w-7xl space-y-8 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Stock Reports</h1>
          <p className="mt-1 text-sm text-gray-600">
            Review warehouse balances, receiving, dispatch, and stock adjustments.
          </p>
        </div>

        <div className="flex gap-4">
          <Link href="/stock" className="text-blue-700 underline">
            Stock
          </Link>
          <Link href="/" className="text-blue-700 underline">
            Dashboard
          </Link>
        </div>
      </header>

      {/* CURRENT STOCK SUMMARY */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">
          Current Warehouse Stock
        </h2>

        {stockLevels.length === 0 ? (
          <p className="text-sm text-gray-500">
            No warehouse stock balances found.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-100">
                <tr>
                  <th className="p-3">Product</th>
                  <th className="p-3">Crates</th>
                  <th className="p-3">Remaining Bottles</th>
                  <th className="p-3">Total Bottles</th>
                </tr>
              </thead>

              <tbody>
                {stockLevels.map((level) => {
                  const quantity = formatQuantity(
                    level.quantity,
                    level.product.bottlesPerCrate,
                  );

                  return (
                    <tr key={level.id} className="border-t">
                      <td className="p-3">{level.product.name}</td>
                      <td className="p-3">{quantity.crates}</td>
                      <td className="p-3">{quantity.bottles}</td>
                      <td className="p-3">{level.quantity}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* REPORT FILTERS */}
      <section className="space-y-4 rounded-lg border p-4">
        <h2 className="text-lg font-semibold">Report Filters</h2>

        <form method="GET" action="/reports">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1 text-sm">
              <span className="font-medium">From Date</span>
              <input
                type="date"
                name="from"
                defaultValue={params.from}
                className="w-full rounded-md border p-2"
              />
            </label>

            <label className="space-y-1 text-sm">
              <span className="font-medium">To Date</span>
              <input
                type="date"
                name="to"
                defaultValue={params.to}
                className="w-full rounded-md border p-2"
              />
            </label>

            <label className="space-y-1 text-sm">
              <span className="font-medium">Product</span>
              <select
                name="productId"
                defaultValue={productId ?? ""}
                className="w-full rounded-md border p-2"
              >
                <option value="">All Products</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="submit"
              className="rounded-md bg-blue-700 px-5 py-2 text-white"
            >
              Apply Filters
            </button>

            <Link
              href="/reports"
              className="rounded-md border px-5 py-2"
            >
              Clear Filters
            </Link>
          </div>
        </form>

        {hasFilters && (
          <p className="text-sm text-blue-700">
            Showing report results
            {params.from ? ` from ${params.from}` : ""}
            {params.to ? ` to ${params.to}` : ""}
            {selectedProduct ? ` for ${selectedProduct.name}` : ""}.
          </p>
        )}
      </section>

      {/* FILTERED RECEIVING RESULTS */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">
          Stock Receiving Report
        </h2>
        {renderMovementTable(receivingMovements, "RECEIVE")}
      </section>

      {/* FILTERED DISPATCH RESULTS */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">
          Stock Dispatch Report
        </h2>
        {renderMovementTable(dispatchMovements, "DISPATCH")}
      </section>

      {/* APPROVED STOCK ADJUSTMENTS */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">
            Approved Stock Adjustments Report
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Shows approved increases and decreases applied to warehouse stock.
          </p>
        </div>

        {renderAdjustmentTable()}
      </section>

      {/* REPORT TOTALS - KEEP AT THE BOTTOM */}
      <section className="space-y-4 border-t pt-6">
        <h2 className="text-xl font-semibold">
          Filtered Report Summary
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border p-5">
            <p className="text-sm text-gray-500">
              Receiving Product Lines
            </p>
            <p className="mt-2 text-2xl font-semibold">
              {receivingMovements.length}
            </p>
            <p className="mt-1 text-sm text-gray-500">
              {totalReceived.toLocaleString()} bottles received
            </p>
          </div>

          <div className="rounded-lg border p-5">
            <p className="text-sm text-gray-500">
              Dispatch Product Lines
            </p>
            <p className="mt-2 text-2xl font-semibold">
              {dispatchMovements.length}
            </p>
            <p className="mt-1 text-sm text-gray-500">
              {totalDispatched.toLocaleString()} bottles dispatched
            </p>
          </div>

          <div className="rounded-lg border p-5">
            <p className="text-sm text-gray-500">
              Net Movement
            </p>
            <p className="mt-2 text-2xl font-semibold">
              {(totalReceived - totalDispatched).toLocaleString()}
            </p>
            <p className="mt-1 text-sm text-gray-500">
              Bottles received minus dispatched
            </p>
          </div>

          <div className="rounded-lg border p-5">
            <p className="text-sm text-gray-500">
              Approved Adjustments
            </p>
            <p className="mt-2 text-2xl font-semibold">
              {approvedAdjustments.length}
            </p>
            <p className="mt-1 text-sm text-gray-500">
              Increase: {totalAdjustmentIncrease.toLocaleString()} bottles
            </p>
            <p className="text-sm text-gray-500">
              Decrease: {totalAdjustmentDecrease.toLocaleString()} bottles
            </p>
            <p className="mt-1 text-sm font-medium">
              Net adjustment: {totalAdjustmentChange.toLocaleString()} bottles
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
