"use client";

import { useState } from "react";
import { receiveAction } from "./actions";

type ProductOption = {
  id: string;
  name: string;
  bottlesPerCrate: number;
};

type ReceiveRow = {
  rowId: number;
  productId: string;
  crates: number;
  bottles: number;
};

type ReceiveFormProps = {
  products: ProductOption[];
};

export default function ReceiveForm({
  products,
}: ReceiveFormProps) {
  const [rows, setRows] = useState<ReceiveRow[]>([
    {
      rowId: 1,
      productId: "",
      crates: 0,
      bottles: 0,
    },
  ]);

  const [nextRowId, setNextRowId] = useState(2);
  const [showReview, setShowReview] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [supplierName, setSupplierName] = useState("");
  const [driverName, setDriverName] = useState("");

  function updateRow(
    rowId: number,
    changes: Partial<ReceiveRow>,
  ) {
    setRows((current) =>
      current.map((row) =>
        row.rowId === rowId
          ? { ...row, ...changes }
          : row,
      ),
    );
  }

  function addRow() {
    setRows((current) => [
      ...current,
      {
        rowId: nextRowId,
        productId: "",
        crates: 0,
        bottles: 0,
      },
    ]);

    setNextRowId((current) => current + 1);
  }

  function removeRow(rowId: number) {
    setRows((current) =>
      current.filter((row) => row.rowId !== rowId),
    );
  }

  const selectedRows = rows.filter(
    (row) => row.productId !== "",
  );

  const selectedProductIds = selectedRows.map(
    (row) => row.productId,
  );

  const totalProducts = selectedRows.length;

  const totalBottles = selectedRows.reduce((sum, row) => {
    const product = products.find(
      (item) => item.id === row.productId,
    );

    if (!product) return sum;

    return (
      sum +
      row.crates * product.bottlesPerCrate +
      row.bottles
    );
  }, 0);

  function getRowError(row: ReceiveRow): string | null {
    if (!row.productId) {
      return "Select a product.";
    }

    const product = products.find(
      (item) => item.id === row.productId,
    );

    if (!product) {
      return "The selected product is unavailable.";
    }

    if (
      !Number.isSafeInteger(row.crates) ||
      !Number.isSafeInteger(row.bottles) ||
      row.crates < 0 ||
      row.bottles < 0
    ) {
      return "Enter valid whole-number quantities.";
    }

    if (row.bottles >= product.bottlesPerCrate) {
      return `Extra bottles must be fewer than ${product.bottlesPerCrate}.`;
    }

    if (row.crates === 0 && row.bottles === 0) {
      return "Enter a receiving quantity.";
    }

    const requested =
      row.crates * product.bottlesPerCrate +
      row.bottles;

    if (
      !Number.isSafeInteger(requested) ||
      requested <= 0
    ) {
      return "The receiving quantity is invalid.";
    }

    return null;
  }

  const rowErrors = rows.map((row) => ({
    rowId: row.rowId,
    error: getRowError(row),
  }));

  const hasDuplicateProducts =
    selectedProductIds.length !==
    new Set(selectedProductIds).size;

  const hasInvalidRows = rowErrors.some(
    (item) => item.error !== null,
  );

  const canSubmit =
    rows.length > 0 &&
    selectedRows.length === rows.length &&
    !hasDuplicateProducts &&
    !hasInvalidRows &&
    !isSubmitting;

  const field =
    "mt-1 w-full rounded border border-gray-300 p-2";

  return (
    <form
      action={receiveAction}
      onSubmit={(event) => {
        if (isSubmitting) {
          event.preventDefault();
          return;
        }

        if (!showReview) {
          event.preventDefault();
          setShowReview(true);
          return;
        }

        setIsSubmitting(true);
      }}
      className="space-y-6"
    >
      <input
        type="hidden"
        name="itemsJson"
        value={JSON.stringify(
          selectedRows.map((row) => ({
            productId: row.productId,
            crates: row.crates,
            bottles: row.bottles,
          })),
        )}
      />

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">
          Receiving details
        </h2>

        <label className="block">
          Supplier name (optional)
          <input
            name="supplierName"
            type="text"
            maxLength={200}
            value={supplierName}
            onChange={(event) =>
              setSupplierName(event.target.value)
            }
            className={field}
            placeholder="Enter supplier or company name"
           disabled={isSubmitting}
readOnly={showReview}
          />
        </label>

        <label className="block">
          Incoming driver name (optional)
          <input
            name="driverName"
            type="text"
            maxLength={200}
            value={driverName}
            onChange={(event) =>
              setDriverName(event.target.value)
            }
            className={field}
            placeholder="Enter the driver's name"
           disabled={isSubmitting}
readOnly={showReview}
          />
        </label>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            Products in this delivery
          </h2>

          <button
            type="button"
            onClick={addRow}
            disabled={isSubmitting || showReview}
            className="rounded border border-gray-400 px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            + Add product
          </button>
        </div>

        {rows.map((row, index) => {
          const product = products.find(
            (item) => item.id === row.productId,
          );

          const error = getRowError(row);

          const requested = product
            ? row.crates * product.bottlesPerCrate +
              row.bottles
            : 0;

          return (
            <div
              key={row.rowId}
              className="space-y-3 rounded-lg border p-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-medium">
                  Product {index + 1}
                </h3>

                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRow(row.rowId)}
                    disabled={isSubmitting || showReview}
                    className="text-sm text-red-700 hover:underline disabled:opacity-50"
                  >
                    Remove
                  </button>
                )}
              </div>

              <label className="block">
                Product
                <select
                  required
                  value={row.productId}
                  disabled={isSubmitting || showReview}
                  onChange={(event) =>
                    updateRow(row.rowId, {
                      productId: event.target.value,
                      crates: 0,
                      bottles: 0,
                    })
                  }
                  className={field}
                >
                  <option value="">
                    Select a product
                  </option>

                  {products.map((item) => {
                    const usedByAnotherRow = rows.some(
                      (other) =>
                        other.rowId !== row.rowId &&
                        other.productId === item.id,
                    );

                    return (
                      <option
                        key={item.id}
                        value={item.id}
                        disabled={usedByAnotherRow}
                      >
                        {item.name} ({item.bottlesPerCrate} bottles/crate)
                      </option>
                    );
                  })}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  Crates
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    disabled={isSubmitting || showReview}
                    value={row.crates}
                    onChange={(event) =>
                      updateRow(row.rowId, {
                        crates: Number(event.target.value),
                      })
                    }
                    className={field}
                  />
                </label>

                <label className="block">
                  Extra bottles
                  <input
                    type="number"
                    min="0"
                    max={
                      product
                        ? product.bottlesPerCrate - 1
                        : undefined
                    }
                    step="1"
                    required
                    disabled={isSubmitting || showReview}
                    value={row.bottles}
                    onChange={(event) =>
                      updateRow(row.rowId, {
                        bottles: Number(event.target.value),
                      })
                    }
                    className={field}
                  />
                </label>
              </div>

              {product && (
                <p className="text-sm font-medium">
                  Receiving quantity: {requested} bottles
                </p>
              )}

              {error && (
                <p className="text-sm text-red-700">
                  {error}
                </p>
              )}
            </div>
          );
        })}

        {hasDuplicateProducts && (
          <p className="text-sm text-red-700">
            A product can only appear once in this delivery.
          </p>
        )}
      </section>

      <label className="block">
        Receiving note (optional)
        <input
          name="note"
          type="text"
          maxLength={500}
          className={field}
          placeholder="Add a receiving note"
          disabled={isSubmitting}
readOnly={showReview}
        />
      </label>

      <section className="rounded-lg bg-gray-50 p-4">
        <h2 className="font-semibold">
          Delivery summary
        </h2>

        <div className="mt-2 flex justify-between text-sm">
          <span>Products selected</span>
          <strong>{totalProducts}</strong>
        </div>

        <div className="mt-2 flex justify-between text-sm">
          <span>Total bottles</span>
          <strong>{totalBottles}</strong>
        </div>

        <p className="mt-3 text-sm text-gray-600">
          All products will be recorded under one receiving
          reference. All stock balances will be updated together.
        </p>
      </section>

      {showReview && (
        <section className="space-y-3 rounded-lg border border-gray-400 p-4">
          <h2 className="text-lg font-semibold">
            Review delivery before confirmation
          </h2>

          <div className="text-sm">
            <p>
              <strong>Supplier:</strong>{" "}
              {supplierName.trim() || "Not specified"}
            </p>

            <p>
              <strong>Incoming driver:</strong>{" "}
              {driverName.trim() || "Not specified"}
            </p>
          </div>

          <div className="space-y-2">
            {selectedRows.map((row) => {
              const product = products.find(
                (item) => item.id === row.productId,
              );

              if (!product) return null;

              return (
                <div
                  key={row.rowId}
                  className="flex justify-between gap-3 border-b pb-2 text-sm"
                >
                  <span>{product.name}</span>

                  <strong className="text-right">
                    {row.crates} crates, {row.bottles} bottles
                  </strong>
                </div>
              );
            })}
          </div>

          <div className="flex justify-between text-sm">
            <strong>Total products</strong>
            <strong>{totalProducts}</strong>
          </div>

          <div className="flex justify-between text-sm">
            <strong>Total bottles</strong>
            <strong>{totalBottles}</strong>
          </div>

          <p className="text-sm text-gray-600">
            Confirming this delivery will add all listed
            quantities to warehouse stock under one reference.
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setShowReview(false)}
              className="rounded border border-gray-400 px-4 py-2 text-sm disabled:opacity-50"
            >
              Go back and edit
            </button>

            <button
              type="submit"
              disabled={!canSubmit}
              className="rounded bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting
                ? "Processing receiving..."
                : "Confirm entire receiving"}
            </button>
          </div>
        </section>
      )}

      {!showReview && (
        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full rounded bg-gray-900 p-3 font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Review receiving
        </button>
      )}
    </form>
  );
}