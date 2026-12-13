
import Link from "next/link";
import { db } from "@/lib/db";
import {
  requirePermission,
  getUserPermissions,
} from "@/lib/require-auth";
import {
  requestAdjustmentAction,
  reviewAdjustmentAction,
} from "./actions";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{
    error?: string;
    success?: string;
    reference?: string;
  }>;
};

export default async function StockAdjustmentsPage({
  searchParams,
}: PageProps) {
  const user = await requirePermission("stock:view");
  const permissions = await getUserPermissions(user);
  const params = await searchParams;

  const canRequest = permissions.has(
    "stock:adjustment:request",
  );

  const canReview = permissions.has(
    "stock:adjustment:approve",
  );

  const [products, warehouses, adjustments, stockLevels] =
    await Promise.all([
      db.product.findMany({
        where: {
          active: true,
          isWine: false,
        },
        orderBy: {
          name: "asc",
        },
        select: {
          id: true,
          name: true,
          bottlesPerCrate: true,
        },
      }),

      db.location.findMany({
        where: {
          type: "WAREHOUSE",
          active: true,
        },
        select: {
          id: true,
          name: true,
        },
      }),

      db.stockAdjustment.findMany({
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
          requestedAt: "desc",
        },
        take: 100,
      }),

      db.stockLevel.findMany({
        select: {
          productId: true,
          locationId: true,
          quantity: true,
        },
      }),
    ]);

  const warehouse =
    warehouses.length === 1 ? warehouses[0] : null;

  function formatDate(date: Date) {
    return date.toLocaleString("en-ET", {
      timeZone: "Africa/Addis_Ababa",
    });
  }

  function formatQuantity(quantity: number, crateSize: number) {
    const crates = Math.floor(quantity / crateSize);
    const bottles = quantity % crateSize;

    return `${crates} crates, ${bottles} bottles`;
  }

  function getWorkerName(adjustment: {
    seasonalWorker: { name: string } | null;
    seasonalAssignment: {
      worker: { name: string };
    } | null;
  }) {
    return (
      adjustment.seasonalWorker?.name ??
      adjustment.seasonalAssignment?.worker.name ??
      null
    );
  }

  return (
    <main className="mx-auto max-w-7xl p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            Stock Adjustments
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Request and review corrections to warehouse stock.
          </p>
        </div>

        <Link
          href="/"
          className="text-blue-700 underline"
        >
          Dashboard
        </Link>
      </div>

      {/* FEEDBACK */}
      {params.error && (
        <div className="mb-5 rounded border border-red-300 bg-red-50 p-3 text-red-700">
          {params.error}
        </div>
      )}

      {params.success && (
        <div className="mb-5 rounded border border-green-300 bg-green-50 p-3 text-green-800">
          {params.success === "requested"
            ? "Adjustment request submitted successfully."
            : params.success === "approved"
              ? "Adjustment approved successfully."
              : params.success === "rejected"
                ? "Adjustment rejected successfully."
                : "Operation completed successfully."}

          {params.reference && (
            <span className="ml-1 font-semibold">
              Reference: {params.reference}
            </span>
          )}
        </div>
      )}

      {/* REQUEST FORM */}
      {canRequest && (
        <section className="mb-10 rounded-lg border p-5">
          <h2 className="mb-4 text-xl font-semibold">
            Request Stock Adjustment
          </h2>

          {warehouses.length !== 1 ? (
            <p className="text-red-700">
              {warehouses.length === 0
                ? "No active warehouse is configured."
                : "More than one active warehouse exists. Please contact the owner."}
            </p>
          ) : products.length === 0 ? (
            <p>No active non-wine products are available.</p>
          ) : (
            <form
              action={requestAdjustmentAction}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="productId"
                  className="mb-1 block font-medium"
                >
                  Product
                </label>

                <select
                  id="productId"
                  name="productId"
                  required
                  defaultValue=""
                  className="w-full rounded border p-2"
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
              </div>

              <div>
                <label
                  htmlFor="quantityChange"
                  className="mb-1 block font-medium"
                >
                  Quantity Change (bottles)
                </label>

                <input
                  id="quantityChange"
                  name="quantityChange"
                  type="number"
                  step="1"
                  required
                  placeholder="Example: 24 or -12"
                  className="w-full rounded border p-2"
                />

                <p className="mt-1 text-sm text-gray-600">
                  Positive numbers increase stock. Negative
                  numbers decrease stock. Enter quantities
                  in individual bottles.
                </p>
              </div>

              <div>
                <label
                  htmlFor="reason"
                  className="mb-1 block font-medium"
                >
                  Reason for Adjustment
                </label>

                <textarea
                  id="reason"
                  name="reason"
                  required
                  maxLength={1000}
                  rows={3}
                  placeholder="Explain why this stock correction is needed."
                  className="w-full rounded border p-2"
                />
              </div>

              <div className="rounded bg-gray-50 p-3 text-sm">
                <p>
                  <strong>Warehouse:</strong>{" "}
                  {warehouse?.name}
                </p>

                <p className="mt-1">
                  <strong>Requested by:</strong>{" "}
                  {user.name}
                  {user.seasonalWorkerId
                    ? " (seasonal worker)"
                    : ""}
                </p>

                <p className="mt-1 text-gray-600">
                  Your request will not change stock until
                  an authorized reviewer approves it.
                </p>
              </div>

              <button
                type="submit"
                className="rounded bg-blue-700 px-5 py-2 font-medium text-white hover:bg-blue-800"
              >
                Submit Adjustment Request
              </button>
            </form>
          )}
        </section>
      )}

      {/* CURRENT STOCK REFERENCE */}
      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">
          Current Warehouse Stock
        </h2>

        {stockLevels.filter((level) =>
          warehouses.some(
            (location) =>
              location.id === level.locationId,
          ),
        ).length === 0 ? (
          <p>No warehouse stock balances found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th className="py-3 pr-4">Product</th>
                  <th className="pr-4">Warehouse</th>
                  <th className="pr-4">Quantity</th>
                </tr>
              </thead>

              <tbody>
                {stockLevels
                  .filter((level) =>
                    warehouses.some(
                      (location) =>
                        location.id === level.locationId,
                    ),
                  )
                  .map((level) => {
                    const product = products.find(
                      (item) => item.id === level.productId,
                    );

                    if (!product) return null;

                    return (
                      <tr
                        key={`${level.productId}:${level.locationId}`}
                        className="border-b"
                      >
                        <td className="py-3 pr-4">
                          {product.name}
                        </td>

                        <td className="pr-4">
                          {warehouses.find(
                            (item) =>
                              item.id === level.locationId,
                          )?.name}
                        </td>

                        <td className="pr-4">
                          {formatQuantity(
                            level.quantity,
                            product.bottlesPerCrate,
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ADJUSTMENT HISTORY */}
      <section>
        <h2 className="mb-4 text-xl font-semibold">
          Adjustment Request History
        </h2>

        {adjustments.length === 0 ? (
          <p>No adjustment requests found.</p>
        ) : (
          <div className="space-y-5">
            {adjustments.map((adjustment) => {
              const workerName = getWorkerName(adjustment);

              const requesterName = workerName
                ? `${workerName} (seasonal worker)`
                : `${adjustment.requester.name} (${adjustment.requester.username})`;

              const reviewerName = adjustment.reviewer
                ? `${adjustment.reviewer.name} (${adjustment.reviewer.username})`
                : "Not reviewed";

              const change = adjustment.quantityChange;

              return (
                <div
                  key={adjustment.id}
                  className="overflow-hidden rounded-lg border"
                >
                  <div className="border-b bg-gray-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-semibold">
                          {adjustment.referenceNo}
                        </h3>

                        <p className="text-sm text-gray-600">
                          {formatDate(adjustment.requestedAt)}
                        </p>
                      </div>

                      <span
                        className={`rounded px-3 py-1 text-sm font-medium ${
                          adjustment.status === "PENDING"
                            ? "bg-yellow-100 text-yellow-800"
                            : adjustment.status === "APPROVED"
                              ? "bg-green-100 text-green-800"
                              : "bg-red-100 text-red-800"
                        }`}
                      >
                        {adjustment.status}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2 p-4 text-sm">
                    <p>
                      <strong>Product:</strong>{" "}
                      {adjustment.product.name}
                    </p>

                    <p>
                      <strong>Warehouse:</strong>{" "}
                      {adjustment.location.name}
                    </p>

                    <p>
                      <strong>Quantity change:</strong>{" "}
                      <span
                        className={
                          change > 0
                            ? "font-semibold text-green-700"
                            : "font-semibold text-red-700"
                        }
                      >
                        {change > 0 ? "+" : ""}
                        {change} bottles
                      </span>
                    </p>

                    <p>
                      <strong>Current crate equivalent:</strong>{" "}
                      {formatQuantity(
                        Math.abs(change),
                        adjustment.product.bottlesPerCrate,
                      )}
                    </p>

                    <p>
                      <strong>Reason:</strong>{" "}
                      {adjustment.reason}
                    </p>

                    <p>
                      <strong>Requested by:</strong>{" "}
                      {requesterName}
                    </p>

                    <p>
                      <strong>Reviewed by:</strong>{" "}
                      {reviewerName}
                    </p>

                    {adjustment.reviewedAt && (
                      <p>
                        <strong>Review date:</strong>{" "}
                        {formatDate(adjustment.reviewedAt)}
                      </p>
                    )}

                    {adjustment.reviewNote && (
                      <p>
                        <strong>Review note:</strong>{" "}
                        {adjustment.reviewNote}
                      </p>
                    )}

                    {adjustment.movementId && (
                      <p>
                        <strong>Stock movement:</strong>{" "}
                        Recorded
                      </p>
                    )}
                  </div>

                  {/* AUTHORIZED REVIEWER ACTIONS */}
                  {canReview &&
                    adjustment.status === "PENDING" && (
                      <div className="border-t p-4">
                        <h4 className="mb-3 font-semibold">
                          Review Request
                        </h4>

                        <form
                          action={reviewAdjustmentAction}
                          className="space-y-3"
                        >
                          <input
                            type="hidden"
                            name="adjustmentId"
                            value={adjustment.id}
                          />

                          <div>
                            <label
                              htmlFor={`review-${adjustment.id}`}
                              className="mb-1 block text-sm font-medium"
                            >
                              Review Note (optional)
                            </label>

                            <textarea
                              id={`review-${adjustment.id}`}
                              name="reviewNote"
                              rows={2}
                              maxLength={1000}
                              className="w-full rounded border p-2"
                              placeholder="Add an explanation for your decision."
                            />
                          </div>

                          <div className="flex flex-wrap gap-3">
                            <button
                              type="submit"
                              name="decision"
                              value="APPROVED"
                              className="rounded bg-green-700 px-4 py-2 text-white hover:bg-green-800"
                            >
                              Approve
                            </button>

                            <button
                              type="submit"
                              name="decision"
                              value="REJECTED"
                              className="rounded bg-red-700 px-4 py-2 text-white hover:bg-red-800"
                            >
                              Reject
                            </button>
                          </div>
                        </form>
                      </div>
                    )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
