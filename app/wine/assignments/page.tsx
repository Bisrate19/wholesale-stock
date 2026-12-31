
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";
type SearchParams = Promise<{
  date?: string;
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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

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

  const [vehicles, employees] = await Promise.all([
    db.vehicle.findMany({
      where: { status: "ACTIVE" },
      select: {
        id: true,
        name: true,
        plateNumber: true,
      },
      orderBy: { name: "asc" },
    }),

    db.user.findMany({
      where: {
        active: true,
        isTemporary: false,
        role: { not: "SEASONAL_WORKER" },
      },
      select: {
        id: true,
        name: true,
        username: true,
      },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <main className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            Vehicle Employee Assignments
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Assign a driver and salesperson to each vehicle for a business day.
          </p>
        </div>

        <Link
          href="/wine"
          className="rounded-md border px-4 py-2 text-sm hover:bg-muted"
        >
          Back to Wine Management
        </Link>
      </div>

      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
        <h2 className="font-semibold">
          Wine v1 database migration is pending
        </h2>
        <p className="mt-1 text-sm">
          Assignment saving and existing assignment records are unavailable
          until the Wine v1 database migration is applied. This page is
          currently a read-only preview. No assignments will be created or
          changed here.
        </p>
      </div>

      <section className="rounded-lg border p-5">
        <h2 className="text-lg font-semibold">Assignment Preview</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Selected business date: {selectedDate}
        </p>

        <form method="GET" className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="date"
              className="mb-1 block text-sm font-medium"
            >
              Business Date
            </label>
            <input
              id="date"
              name="date"
              type="date"
              defaultValue={selectedDate}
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

        <fieldset disabled className="mt-6 space-y-4 opacity-70">
          <div>
            <label className="mb-1 block text-sm font-medium">
              Vehicle
            </label>
            <select className="w-full rounded-md border px-3 py-2">
              <option value="">Select vehicle</option>
              {vehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.name} — {vehicle.plateNumber}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium">
                Driver
              </label>
              <select className="w-full rounded-md border px-3 py-2">
                <option value="">Select driver</option>
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name} ({employee.username})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">
                Salesperson
              </label>
              <select className="w-full rounded-md border px-3 py-2">
                <option value="">Select salesperson</option>
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name} ({employee.username})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">
              Note (optional)
            </label>
            <textarea
              rows={3}
              className="w-full rounded-md border px-3 py-2"
              placeholder="Assignment note"
            />
          </div>

          <button
            type="button"
            className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground"
          >
            Save Assignment
          </button>
        </fieldset>

        <p className="mt-3 text-xs text-muted-foreground">
          Saving is disabled until the database migration is installed.
        </p>
      </section>

      <section className="rounded-lg border p-5">
        <h2 className="text-lg font-semibold">Available Resources</h2>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-md bg-muted/50 p-4">
            <p className="text-sm text-muted-foreground">Active Vehicles</p>
            <p className="mt-1 text-2xl font-semibold">
              {vehicles.length}
            </p>
            {vehicles.length > 0 ? (
              <ul className="mt-3 space-y-2 text-sm">
                {vehicles.map((vehicle) => (
                  <li key={vehicle.id}>
                    <span className="font-medium">{vehicle.name}</span>
                    <span className="text-muted-foreground">
                      {" "}— {vehicle.plateNumber}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No active vehicles found.
              </p>
            )}
          </div>

          <div className="rounded-md bg-muted/50 p-4">
            <p className="text-sm text-muted-foreground">
              Eligible Employees
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {employees.length}
            </p>
            {employees.length > 0 ? (
              <ul className="mt-3 space-y-2 text-sm">
                {employees.map((employee) => (
                  <li key={employee.id}>
                    <span className="font-medium">{employee.name}</span>
                    <span className="text-muted-foreground">
                      {" "}({employee.username})
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No eligible employees found.
              </p>
            )}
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
