
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";
import {
  changeVehicleStatus,
  saveVehicle,
} from "./actions";

export const dynamic = "force-dynamic";

const errorMessages: Record<string, string> = {
  invalid: "Please enter a valid vehicle name and plate number.",
  duplicate:
    "A vehicle name, plate number, or related unique value is already in use.",
  "duplicate-name": "A vehicle with that name already exists.",
  "duplicate-plate": "Another vehicle already uses that plate number.",
  "location-name-taken":
    "The generated vehicle stock-location name is already in use. Choose a different vehicle name.",
  "not-found": "The requested vehicle could not be found.",
};

const successMessages: Record<string, string> = {
  created: "Vehicle registered successfully.",
  updated: "Vehicle details updated successfully.",
  "status-updated": "Vehicle status updated successfully.",
  unchanged: "The vehicle already has that status.",
};

const cardClass =
  "rounded-xl border border-gray-200 bg-white p-5 shadow-sm";

export default async function VehiclesPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    success?: string;
  }>;
}) {
  await requirePermission("wine:manage");

  const { error, success } = await searchParams;

  const vehicles = await db.vehicle.findMany({
    include: {
      location: true,
    },
    orderBy: [{ status: "asc" }, { name: "asc" }],
  });

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/wine"
              className="text-sm text-blue-700 hover:underline"
            >
              &larr; Wine Management
            </Link>

            <h1 className="mt-3 text-3xl font-bold tracking-tight text-gray-900">
              Vehicle Management
            </h1>

            <p className="mt-1 text-gray-500">
              Register vehicles, update their details, and manage their
              operational status.
            </p>
          </div>

          <Link
            href="/wine/assignments"
            className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Vehicle Assignments
          </Link>
        </header>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {errorMessages[error] ??
              "Something went wrong. Please try again."}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-6 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700"
          >
            {successMessages[success] ?? "Operation completed."}
          </div>
        )}

        <section className={`${cardClass} mb-8`}>
          <h2 className="text-xl font-semibold text-gray-900">
            Register New Vehicle
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            A separate permanent stock location will be created automatically
            for each new vehicle.
          </p>

          <form
            action={saveVehicle}
            className="mt-5 grid gap-4 md:grid-cols-3"
          >
            <div>
              <label
                htmlFor="new-name"
                className="mb-1.5 block text-sm font-medium text-gray-700"
              >
                Vehicle Name
              </label>

              <input
                id="new-name"
                name="name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                placeholder="e.g. Wine car 4"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label
                htmlFor="new-plate"
                className="mb-1.5 block text-sm font-medium text-gray-700"
              >
                Plate Number
              </label>

              <input
                id="new-plate"
                name="plateNumber"
                type="text"
                maxLength={30}
                placeholder="Optional"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                className="w-full rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
              >
                Register Vehicle
              </button>
            </div>
          </form>
        </section>

        <section>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">
                Registered Vehicles
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                {vehicles.length} vehicle
                {vehicles.length === 1 ? "" : "s"} registered
              </p>
            </div>
          </div>

          {vehicles.length === 0 ? (
            <div className={cardClass}>
              <p className="text-sm text-gray-500">
                No vehicles have been registered yet.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              {vehicles.map((vehicle) => (
                <article key={vehicle.id} className={cardClass}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">
                        {vehicle.name}
                      </h3>

                      <p className="mt-1 text-sm text-gray-500">
                        Plate: {vehicle.plateNumber ?? "Not provided"}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        vehicle.status === "ACTIVE"
                          ? "bg-green-100 text-green-700"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {vehicle.status}
                    </span>
                  </div>

                  <div className="mt-5 rounded-lg bg-gray-50 p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                      Stock Location
                    </p>

                    <p className="mt-1 text-sm font-medium text-gray-900">
                      {vehicle.location.name}
                    </p>

                    <p className="mt-3 text-xs text-gray-500">
                      Location type: {vehicle.location.type}
                    </p>
                  </div>

                  <form
                    action={saveVehicle}
                    className="mt-5 grid gap-3 border-t border-gray-100 pt-5 sm:grid-cols-2"
                  >
                    <input
                      type="hidden"
                      name="vehicleId"
                      value={vehicle.id}
                    />

                    <div>
                      <label
                        htmlFor={`name-${vehicle.id}`}
                        className="mb-1 block text-xs font-medium text-gray-600"
                      >
                        Vehicle Name
                      </label>

                      <input
                        id={`name-${vehicle.id}`}
                        name="name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={100}
                        defaultValue={vehicle.name}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`plate-${vehicle.id}`}
                        className="mb-1 block text-xs font-medium text-gray-600"
                      >
                        Plate Number
                      </label>

                      <input
                        id={`plate-${vehicle.id}`}
                        name="plateNumber"
                        type="text"
                        maxLength={30}
                        defaultValue={vehicle.plateNumber ?? ""}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                      >
                        Save Vehicle Details
                      </button>
                    </div>
                  </form>

                  <form
                    action={changeVehicleStatus}
                    className="mt-3 border-t border-gray-100 pt-4"
                  >
                    <input
                      type="hidden"
                      name="vehicleId"
                      value={vehicle.id}
                    />

                    <input
                      type="hidden"
                      name="status"
                      value={
                        vehicle.status === "ACTIVE"
                          ? "INACTIVE"
                          : "ACTIVE"
                      }
                    />

                    <button
                      type="submit"
                      className={`rounded-lg px-4 py-2 text-sm font-medium ${
                        vehicle.status === "ACTIVE"
                          ? "border border-red-200 bg-white text-red-700 hover:bg-red-50"
                          : "border border-green-200 bg-white text-green-700 hover:bg-green-50"
                      }`}
                    >
                      {vehicle.status === "ACTIVE"
                        ? "Deactivate Vehicle"
                        : "Activate Vehicle"}
                    </button>
                  </form>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="mt-12 border-t border-gray-200 pt-5 text-center text-sm text-gray-400">
          Tamrat Zemariam Wholesale Management System
        </footer>
      </div>
    </main>
  );
}
