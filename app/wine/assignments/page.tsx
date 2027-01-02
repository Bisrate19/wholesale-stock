
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";
import { assignVehicleEmployees } from "./actions";

type SearchParams = Promise<{
  date?: string;
  success?: string;
  error?: string;
}>;

function getEthiopianBusinessDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Addis_Ababa",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

export default async function WineAssignmentsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requirePermission("wine:manage");

  const params = await searchParams;
  const today = getEthiopianBusinessDate();

  const selectedDate =
    params.date && isValidDate(params.date) ? params.date : today;

  const businessDate = new Date(`${selectedDate}T00:00:00.000Z`);

  const [vehicles, assignments] = await Promise.all([
    db.vehicle.findMany({
      where: {
        status: "ACTIVE",
        location: {
          active: true,
          type: "VEHICLE",
        },
      },
      select: {
        id: true,
        name: true,
        plateNumber: true,
      },
      orderBy: { name: "asc" },
    }),

    db.vehicleEmployeeAssignment.findMany({
      where: {
        businessDate,
        endedAt: null,
      },
      select: {
        id: true,
        vehicleId: true,
        driverName: true,
        salespersonName: true,
        assignedAt: true,
      },
    }),
  ]);

  const assignmentByVehicle = new Map(
    assignments.map((assignment) => [
      assignment.vehicleId,
      assignment,
    ]),
  );

  const successMessages: Record<string, string> = {
    assigned: "Vehicle assignment saved successfully.",
    unchanged: "These names are already assigned to this vehicle.",
  };

  const errorMessages: Record<string, string> = {
    invalid: "Enter a driver, salesperson, vehicle, and valid business date. Names must not exceed 120 characters.",
    "invalid-vehicle": "The selected vehicle is unavailable or inactive.",
    closed: "This vehicle's business day is closed. Its assignment cannot be changed.",
  };

  return (
    <main className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            Vehicle Employee Assignments
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Enter the driver and salesperson names assigned to each vehicle
            for a business day. They do not need system accounts.
          </p>
        </div>

        <Link
          href="/wine"
          className="rounded-md border px-4 py-2 text-sm hover:bg-muted"
        >
          Back to Wine Management
        </Link>
      </div>

      {params.success && successMessages[params.success] && (
        <div className="rounded-lg border border-green-300 bg-green-50 p-4 text-sm text-green-900">
          {successMessages[params.success]}
        </div>
      )}

      {params.error && errorMessages[params.error] && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {errorMessages[params.error]}
        </div>
      )}

      <section className="rounded-lg border p-5">
        <h2 className="text-lg font-semibold">Business Date</h2>

        <form method="GET" className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="date"
              className="mb-1 block text-sm font-medium"
            >
              Select business date
            </label>
            <input
              id="date"
              name="date"
              type="date"
              defaultValue={selectedDate}
              required
              className="rounded-md border px-3 py-2"
            />
          </div>

          <button
            type="submit"
            className="rounded-md border px-4 py-2 text-sm hover:bg-muted"
          >
            View Date
          </button>
        </form>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Vehicle Assignments</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Assignments for {selectedDate}. Each vehicle has one current
            assignment for this date. The same person may fill both roles.
          </p>
        </div>

        {vehicles.length === 0 ? (
          <div className="rounded-lg border p-5 text-sm text-muted-foreground">
            No active vehicles are available. Register or activate a vehicle
            before creating an assignment.
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {vehicles.map((vehicle) => {
              const assignment = assignmentByVehicle.get(vehicle.id);

              return (
                <form
                  key={vehicle.id}
                  action={assignVehicleEmployees}
                  className="space-y-4 rounded-lg border p-5"
                >
                  <input
                    type="hidden"
                    name="vehicleId"
                    value={vehicle.id}
                  />

                  <input
                    type="hidden"
                    name="businessDate"
                    value={selectedDate}
                  />

                  <div>
                    <h3 className="font-semibold">{vehicle.name}</h3>
                    <p className="text-sm text-muted-foreground">
                      {vehicle.plateNumber || "No plate number"}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor={`driver-${vehicle.id}`}
                      className="mb-1 block text-sm font-medium"
                    >
                      Driver name
                    </label>

                    <input
                      id={`driver-${vehicle.id}`}
                      name="driverName"
                      type="text"
                      required
                      minLength={1}
                      maxLength={120}
                      defaultValue={assignment?.driverName ?? ""}
                      placeholder="Enter driver's full name"
                      autoComplete="off"
                      className="w-full rounded-md border px-3 py-2"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`salesperson-${vehicle.id}`}
                      className="mb-1 block text-sm font-medium"
                    >
                      Salesperson name
                    </label>

                    <input
                      id={`salesperson-${vehicle.id}`}
                      name="salespersonName"
                      type="text"
                      required
                      minLength={1}
                      maxLength={120}
                      defaultValue={assignment?.salespersonName ?? ""}
                      placeholder="Enter salesperson's full name"
                      autoComplete="off"
                      className="w-full rounded-md border px-3 py-2"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`note-${vehicle.id}`}
                      className="mb-1 block text-sm font-medium"
                    >
                      Assignment note (optional)
                    </label>

                    <textarea
                      id={`note-${vehicle.id}`}
                      name="note"
                      rows={2}
                      maxLength={500}
                      placeholder="Optional assignment note"
                      className="w-full rounded-md border px-3 py-2"
                    />
                  </div>

                  <div className="rounded-md bg-muted/50 p-3 text-sm">
                    {assignment ? (
                      <>
                        <p className="font-medium">Current assignment</p>
                        <p className="mt-1">
                          Driver: {assignment.driverName}
                        </p>
                        <p>
                          Salesperson: {assignment.salespersonName}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Assigned {assignment.assignedAt.toLocaleString()}
                        </p>
                      </>
                    ) : (
                      <p className="text-muted-foreground">
                        No assignment has been saved for this date.
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"
                  >
                    {assignment ? "Update Assignment" : "Save Assignment"}
                  </button>
                </form>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-lg border p-5">
        <h2 className="text-lg font-semibold">Assignment Summary</h2>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-md bg-muted/50 p-4">
            <p className="text-sm text-muted-foreground">Active Vehicles</p>
            <p className="mt-1 text-2xl font-semibold">
              {vehicles.length}
            </p>
          </div>

          <div className="rounded-md bg-muted/50 p-4">
            <p className="text-sm text-muted-foreground">
              Vehicles Assigned
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {assignments.filter((assignment) =>
                vehicles.some((vehicle) => vehicle.id === assignment.vehicleId),
              ).length}
            </p>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/wine/vehicles"
          className="rounded-md border px-4 py-2 text-sm hover:bg-muted"
        >
          Vehicle Management
        </Link>

        <Link
          href="/wine"
          className="rounded-md border px-4 py-2 text-sm hover:bg-muted"
        >
          Wine Dashboard
        </Link>
      </div>
    </main>
  );
}
