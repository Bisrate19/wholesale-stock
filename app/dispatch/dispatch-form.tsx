
"use client";

import { useState } from "react";
import { dispatchAction } from "./actions";

type Warehouse = {
  id: string;
  name: string;
};

type ProductOption = {
  id: string;
  name: string;
  bottlesPerCrate: number;
  stockByLocation: Record<string, number>;
};

type DispatchRow = {
  rowId: number;
  productId: string;
  crates: number;
  bottles: number;
};

type DispatchFormProps = {
  products: ProductOption[];
  locations: Warehouse[];
};

export default function DispatchForm({
  products,
  locations,
}: DispatchFormProps) {
  const [locationId, setLocationId] = useState("");
  const [rows, setRows] = useState<DispatchRow[]>([
    {
      rowId: 1,
      productId: "",
      crates: 0,
      bottles: 0,
    },
  ]);
  const [nextRowId, setNextRowId] = useState(2);

  function updateRow(
    rowId: number,
    changes: Partial<DispatchRow>,
  ) {
    setRows((current) =>
      current.map((row) =>
        row.rowId === rowId ? { ...row, ...changes } : row,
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

  const selectedProductIds = rows
    .map((row) => row.productId)
    .filter(Boolean);

  const selectedRows = rows.filter(
    (row) => row.productId !== "",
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

  const field =
    "mt-1 w-full rounded border border-gray-300 p-2";

  return (
    <form action={dispatchAction} className="space-y-6">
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
          Dispatch details
        </h2>

        <label className="block">
          From warehouse
          <select
            name="locationId"
            required
            value={locationId}
            onChange={(event) => setLocationId(event.target.value)}
            className={field}
          >
            <option value="">Select a warehouse</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          Customer name (optional)
          <input
            name="customerName"
            type="text"
            maxLength={200}
            className={field}
            placeholder="Enter customer or business name"
          />
        </label>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            Products in this order
          </h2>

          <button
            type="button"
            onClick={addRow}
            className="rounded border border-gray-400 px-4 py-2 text-sm hover:bg-gray-50"
          >
            + Add product
          </button>
        </div>

        {rows.map((row, index) => {
          const product = products.find(
            (item) => item.id === row.productId,
          );

          const available = product && locationId
            ? product.stockByLocation[locationId] ?? 0
            : 0;

          const availableCrates = product
            ? Math.floor(available / product.bottlesPerCrate)
            : 0;

          const availableBottles = product
            ? available % product.bottlesPerCrate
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
                    className="text-sm text-red-700 hover:underline"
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
                  onChange={(event) =>
                    updateRow(row.rowId, {
                      productId: event.target.value,
                    })
                  }
                  className={field}
                >
                  <option value="">Select a product</option>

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

              {product && (
                <p className="text-sm text-gray-600">
                  Available stock: {availableCrates} crates,{" "}
                  {availableBottles} bottles
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  Crates
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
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
                    step="1"
                    required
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
                  Dispatch quantity:{" "}
                  {row.crates * product.bottlesPerCrate +
                    row.bottles}{" "}
                  bottles
                </p>
              )}
            </div>
          );
        })}
      </section>

      <label className="block">
        Dispatch note (optional)
        <input
          name="note"
          type="text"
          maxLength={500}
          className={field}
          placeholder="Add a dispatch note"
        />
      </label>

      <section className="rounded-lg bg-gray-50 p-4">
        <h2 className="font-semibold">Order summary</h2>

        <div className="mt-2 flex justify-between text-sm">
          <span>Products selected</span>
          <strong>{totalProducts}</strong>
        </div>

        <div className="mt-2 flex justify-between text-sm">
          <span>Total bottles</span>
          <strong>{totalBottles}</strong>
        </div>

        <p className="mt-3 text-sm text-gray-600">
          All products will be recorded under one dispatch
          reference. Stock will be deducted together.
        </p>
      </section>

      <button
        type="submit"
        disabled={
          !locationId ||
          selectedRows.length === 0 ||
          selectedRows.length !== rows.length ||
          selectedRows.some(
            (row) =>
              row.crates < 0 ||
              row.bottles < 0 ||
              (row.crates === 0 && row.bottles === 0),
          ) ||
          selectedProductIds.length !==
            new Set(selectedProductIds).size
        }
        className="w-full rounded bg-gray-900 p-3 font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Confirm entire dispatch
      </button>
    </form>
  );
}
