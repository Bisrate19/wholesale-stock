import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";
import { assignVehicleEmployees } from "./actions";

export const dynamic = "force-dynamic";

function getEthiopianBusinessDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Addis_Ababa",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

const errors: Record<string, string> = {
  invalid: "Please complete all required fields correctly.",
  "invalid-vehicle": "The selected vehicle is unavailable.",
  "invalid-employee":
    "Select active, non-temporary employee accounts.",
  closed: "This business day is already closed. Its assignment cannot be changed.",
};

export default async function WineAssignmentsPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    success?: string;
    date?: string;
  }>;
}) {
  await requirePermission("wine:manage");

  const params = await searchParams;

  const today = getEthiopianBusinessDate();
  const selectedDate =
    params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : today;

  const businessDate = new Date(
    `${selectedDate}T00:00:00.000Z`,
  );

  const [vehicles, employees, assignments] = await Promise.all([
    db.vehicle.findMany({
      where: { status: "ACTIVE" },
      orderBy: { name: "asc" },
    }),

    db.user.findMany({
      where: {
        active: true,
        isTemporary: false,
        role: { not: "SEASONAL_WORKER" },
      },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        username: true,
      },
    }),

    db.vehicleEmployeeAssignment.findMany({
      where: {
        businessDate,
        endedAt: null,
      },
      include: {
        vehicle: true,
        driver: true,
        salesperson: true,
      },
      orderBy: {
        vehicle: { name: "asc" },
      },
    }),
  ]);

  const field =
    "mt-1 w-full rounded border border-gray-300 p-2";

  return (
    <main className="mx-auto max-w-5xl p-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">
            Wine Vehicle Assignments
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Assign drivers and salespeople to vehicles for each
            business date.
          </p>
        </div>

        <Link href="/" className="text-blue-700 underline">
          Dashboard
        </Link>
      </header>

      {params.error && errors[params.error] && (
        <p className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-red-700">
          {errors[params.error]}
        </p>
      )}

      {params.success === "assigned" && (
        <p className="mb-4 rounded border border-green-200 bg-green-50 p-3 text-green-700">
          Vehicle assignment saved successfully.
        </p>
      )}

      {params.success === "unchanged" && (
        <p className="mb-4 rounded border p-3 text-gray-700">
          These employees are already assigned to this vehicle.
        </p>
      )}

      <section className="mb-8 rounded-lg border bg-white p-5">
        <h2 className="mb-4 text-lg font-semibold">
          Assign employees
        </h2>

        <form action={assignVehicleEmployees} className="space-y-4">
          <label className="block">
            Business date
            <input
              type="date"
              name="businessDate"
              required
              defaultValue={selectedDate}
              className={field}
            />
          </label>

          <label className="block">
            Vehicle
            <select
              name="vehicleId"
              required
              className={field}
              defaultValue=""
            >
              <option value="" disabled>
                Select vehicle
              </option>

              {vehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.name}
                  {vehicle.plateNumber
                    ? ` (${vehicle.plateNumber})`
                    : ""}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            Driver
            <select
              name="driverUserId"
              required
              className={field}
              defaultValue=""
            >
              <option value="" disabled>
                Select driver
              </option>

              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.name} ({employee.username})
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            Salesperson
            <select
              name="salespersonUserId"
              required
              className={field}
              defaultValue=""
            >
              <option value="" disabled>
                Select salesperson
              </option>

              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.name} ({employee.username})
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            Note (optional)
            <textarea
              name="note"
              rows={2}
              maxLength={500}
              className={field}
            />
          </label>

          <button
            type="submit"
            className="rounded bg-gray-900 px-5 py-2.5 text-white hover:bg-gray-800"
          >
            Save assignment
          </button>
        </form>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">
          Assignments for {selectedDate}
        </h2>

        {assignments.length === 0 ? (
          <p className="rounded border p-4 text-gray-500">
            No active assignments for this business date.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="p-3">Vehicle</th>
                  <th className="p-3">Driver</th>
                  <th className="p-3">Salesperson</th>
                  <th className="p-3">Assigned at</th>
                </tr>
              </thead>

              <tbody>
                {assignments.map((assignment) => (
                  <tr key={assignment.id} className="border-t">
                    <td className="p-3">
                      {assignment.vehicle.name}
                    </td>
                    <td className="p-3">
                      {assignment.driver.name}
                    </td>
                    <td className="p-3">
                      {assignment.salesperson.name}
                    </td>
                    <td className="p-3">
                      {assignment.assignedAt.toLocaleString(
                        "en-GB",
                        { timeZone: "Africa/Addis_Ababa" },
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}