
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/require-auth";
import { saveVehicleLoadStandard } from "./actions";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{
    vehicleId?: string;
    success?: string;
    error?: string;
  }>;
};

function formatQuantity(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export default async function VehicleStandardsPage({
  searchParams,
}: PageProps) {
  const user = await requireAuth();

  if (user.role !== "OWNER") {
    redirect("/?error=forbidden");
  }

  const params = await searchParams;

  const [vehicles, products, history] = await Promise.all([
    db.vehicle.findMany({
      where: {
        status: "ACTIVE",
        location: {
          active: true,
          type: "VEHICLE",
        },
      },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        plateNumber: true,
        location: {
          select: { name: true },
        },
      },
    }),

    db.product.findMany({
      where: {
        active: true,
        category: {
          name: "Wine",
          active: true,
        },
      },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        bottlesPerCrate: true,
      },
    }),

    db.vehicleLoadStandardHistory.findMany({
      orderBy: { changedAt: "desc" },
      take: 30,
      include: {
        vehicle: {
          select: { name: true },
        },
        product: {
          select: { name: true },
        },
        changedBy: {
          select: { name: true },
        },
      },
    }),
  ]);

  const selectedVehicle =
    vehicles.find((vehicle) => vehicle.id === params.vehicleId) ??
    vehicles[0] ??
    null;

  const standards = selectedVehicle
    ? await db.vehicleLoadStandard.findMany({
        where: { vehicleId: selectedVehicle.id },
        select: {
          productId: true,
          crates: true,
          looseBottles: true,
          bottlesPerCrate: true,
        },
      })
    : [];

  const standardByProduct = new Map(
    standards.map((standard) => [standard.productId, standard]),
  );

  const successMessages: Record<string, string> = {
    updated: "Vehicle load standard saved successfully.",
    unchanged: "No changes were necessary.",
  };

  const errorMessages: Record<string, string> = {
    invalid: "Please enter valid quantities and a note of no more than 500 characters.",
    "invalid-quantity":
      "Loose bottles must be fewer than the product's bottles per crate.",
    "not-found":
      "The selected vehicle or wine product is unavailable or inactive.",
    conflict:
      "A conflicting update occurred. Please refresh and try again.",
  };

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/wine"
              className="text-sm text-blue-700 hover:underline"
            >
              â† Wine Dashboard
            </Link>
            <h1 className="mt-3 text-2xl font-bold text-gray-900">
              Vehicle Standard Loads
            </h1>
            <p className="mt-2 text-sm text-gray-500">
              Configure the target wine quantities for each active vehicle.
              Saving a standard does not move or change physical stock.
            </p>
          </div>
        </header>

        {params.success && successMessages[params.success] && (
          <div className="mb-5 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            {successMessages[params.success]}
          </div>
        )}

        {params.error && errorMessages[params.error] && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {errorMessages[params.error]}
          </div>
        )}

        <section className="mb-8 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">
            Select Vehicle
          </h2>

          {vehicles.length === 0 ? (
            <p className="text-sm text-gray-500">
              No active vehicles with active vehicle locations were found.
              Register or activate a vehicle first.
            </p>
          ) : (
            <form method="GET" className="flex flex-wrap items-end gap-3">
              <div className="min-w-64 flex-1">
                <label
                  htmlFor="vehicleId"
                  className="mb-1 block text-sm font-medium text-gray-700"
                >
                  Vehicle
                </label>
                <select
                  id="vehicleId"
                  name="vehicleId"
                  defaultValue={selectedVehicle?.id ?? ""}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                >
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.name}
                      {vehicle.plateNumber
                        ? ` (${vehicle.plateNumber})`
                        : ""}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="rounded-lg bg-gray-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-700"
              >
                View Standards
              </button>
            </form>
          )}
        </section>

        {selectedVehicle && (
          <section className="mb-10">
            <div className="mb-5">
              <h2 className="text-xl font-semibold text-gray-900">
                {selectedVehicle.name}
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                Location: {selectedVehicle.location.name}
                {selectedVehicle.plateNumber
                  ? ` Â· Plate: ${selectedVehicle.plateNumber}`
                  : ""}
              </p>
            </div>

            {products.length === 0 ? (
              <div className="rounded-xl border border-gray-200 bg-white p-6 text-sm text-gray-500">
                No active products in the active Wine category were found.
              </div>
            ) : (
              <div className="grid gap-5 lg:grid-cols-2">
                {products.map((product) => {
                  const standard = standardByProduct.get(product.id);
                  const crates = standard?.crates ?? 0;
                  const looseBottles = standard?.looseBottles ?? 0;
                  const bottlesPerCrate =
                    standard?.bottlesPerCrate ??
                    product.bottlesPerCrate;

                  const totalBottles =
                    crates * bottlesPerCrate + looseBottles;

                  return (
                    <form
                      key={product.id}
                      action={saveVehicleLoadStandard}
                      className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
                    >
                      <input
                        type="hidden"
                        name="vehicleId"
                        value={selectedVehicle.id}
                      />
                      <input
                        type="hidden"
                        name="productId"
                        value={product.id}
                      />

                      <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-lg font-semibold text-gray-900">
                            {product.name}
                          </h3>
                          <p className="mt-1 text-xs text-gray-500">
                            {standard
                              ? "Existing standard"
                              : "No standard configured yet"}
                          </p>
                        </div>
                        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                          {formatQuantity(totalBottles)} bottles
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor={`crates-${product.id}`}
                            className="mb-1 block text-sm font-medium text-gray-700"
                          >
                            Crates
                          </label>
                          <input
                            id={`crates-${product.id}`}
                            name="crates"
                            type="number"
                            min="0"
                            max="2147483647"
                            step="1"
                            required
                            defaultValue={crates}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`loose-${product.id}`}
                            className="mb-1 block text-sm font-medium text-gray-700"
                          >
                            Loose bottles
                          </label>
                          <input
                            id={`loose-${product.id}`}
                            name="looseBottles"
                            type="number"
                            min="0"
                            max={Math.max(0, product.bottlesPerCrate - 1)}
                            step="1"
                            required
                            defaultValue={looseBottles}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                          />
                        </div>
                      </div>

                      <div className="mt-4 rounded-lg bg-gray-50 p-3 text-sm text-gray-600">
                        <p>
                          Current crate size:{" "}
                          <strong>
                            {formatQuantity(product.bottlesPerCrate)} bottles
                          </strong>
                        </p>
                        <p className="mt-1">
                          Current saved standard:{" "}
                          <strong>
                            {formatQuantity(crates)} crates +{" "}
                            {formatQuantity(looseBottles)} loose
                          </strong>
                        </p>
                        {standard &&
                          standard.bottlesPerCrate !==
                            product.bottlesPerCrate && (
                            <p className="mt-2 text-amber-700">
                              The saved standard uses a previous crate size
                              of {standard.bottlesPerCrate}. Saving will use
                              the product&apos;s current crate size.
                            </p>
                          )}
                      </div>

                      <div className="mt-4">
                        <label
                          htmlFor={`note-${product.id}`}
                          className="mb-1 block text-sm font-medium text-gray-700"
                        >
                         Reason for changing this standard (optional)
                        </label>
                        <input
                          id={`note-${product.id}`}
                          name="note"
                          type="text"
                          maxLength={500}
                          placeholder="Reason for changing this standard"
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                        />
                      </div>

                      <button
                        type="submit"
                        className="mt-5 w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800"
                      >
                        Save Standard
                      </button>
                    </form>
                  );
                })}
              </div>
            )}
          </section>
        )}

        <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">
            Recent Standard Changes
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Latest 30 saved changes across all vehicles.
          </p>

          {history.length === 0 ? (
            <p className="mt-5 text-sm text-gray-500">
              No standard changes have been recorded yet.
            </p>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500">
                    <th className="px-3 py-3 font-medium">Date</th>
                    <th className="px-3 py-3 font-medium">Vehicle</th>
                    <th className="px-3 py-3 font-medium">Product</th>
                    <th className="px-3 py-3 font-medium">Previous</th>
                    <th className="px-3 py-3 font-medium">New standard</th>
                    <th className="px-3 py-3 font-medium">Changed by</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((entry) => (
                    <tr
                      key={entry.id}
                      className="border-b border-gray-100 last:border-0"
                    >
                      <td className="whitespace-nowrap px-3 py-3 text-gray-600">
                        {entry.changedAt.toLocaleString()}
                      </td>
                      <td className="px-3 py-3 font-medium text-gray-900">
                        {entry.vehicle.name}
                      </td>
                      <td className="px-3 py-3 text-gray-700">
                        {entry.product.name}
                      </td>
                      <td className="px-3 py-3 text-gray-600">
                        {entry.oldCrates === null
                          ? "Not set"
                          : `${entry.oldCrates} crates + ${entry.oldLooseBottles} loose (${entry.oldBottlesPerCrate}/crate)`}
                      </td>
                      <td className="px-3 py-3 text-gray-700">
                        {entry.newCrates} crates + {entry.newLooseBottles}{" "}
                        loose ({entry.newBottlesPerCrate}/crate)
                      </td>
                      <td className="px-3 py-3 text-gray-600">
                        {entry.changedBy.name}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer className="mt-10 border-t border-gray-200 pt-5 text-center text-sm text-gray-400">
          Tamrat Zemariam Wholesale Management System
        </footer>
      </div>
    </main>
  );
}
