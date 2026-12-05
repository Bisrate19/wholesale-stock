
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import {
  loginAction,
  seasonalLoginAction,
} from "./actions";

export const dynamic = "force-dynamic";

const errors: Record<string, string> = {
  invalid: "Invalid username or password.",
  seasonal_invalid:
    "Unable to sign in. Check your worker identity and PIN, or contact the OWNER.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getCurrentUser();

  if (user) {
    redirect("/");
  }

  const { error } = await searchParams;

  const assignedWorkers = await db.seasonalWorkerAssignment.findMany({
    where: {
      endedAt: null,
      worker: {
        active: true,
      },
      accountUser: {
        active: true,
        role: "SEASONAL_WORKER",
      },
    },
    select: {
      worker: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: {
      worker: {
        name: "asc",
      },
    },
  });

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-100 p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="rounded-xl border bg-white p-8 shadow-sm">
          <h1 className="mb-2 text-2xl font-bold">
            Tamrat Zemariam
          </h1>

          <p className="mb-6 text-gray-500">
            Wholesale Management System
          </p>

          {error && errors[error] && (
            <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {errors[error]}
            </p>
          )}

          <h2 className="mb-4 text-lg font-semibold">
            Permanent Account Login
          </h2>

          <form action={loginAction} className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-sm font-medium">
                Username
              </span>

              <input
                name="username"
                type="text"
                autoComplete="username"
                required
                className="w-full rounded-md border border-gray-300 p-3 outline-none focus:border-gray-900"
                placeholder="Enter your username"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium">
                Password
              </span>

              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="w-full rounded-md border border-gray-300 p-3 outline-none focus:border-gray-900"
                placeholder="Enter your password"
              />
            </label>

            <button
              type="submit"
              className="w-full rounded-md bg-gray-900 p-3 font-medium text-white hover:bg-gray-800"
            >
              Sign in
            </button>
          </form>
        </div>

        <div className="rounded-xl border bg-white p-8 shadow-sm">
          <h2 className="mb-2 text-lg font-semibold">
            Seasonal Worker Login
          </h2>

          <p className="mb-5 text-sm text-gray-500">
            Select your registered name and enter your personal six-digit PIN.
          </p>

          {assignedWorkers.length === 0 ? (
            <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-600">
              No seasonal worker is currently assigned to the shared account.
              Contact the OWNER.
            </p>
          ) : (
            <form
              action={seasonalLoginAction}
              className="space-y-4"
            >
              <label className="block">
                <span className="mb-1 block text-sm font-medium">
                  Your registered name
                </span>

                <select
                  name="workerId"
                  required
                  defaultValue=""
                  className="w-full rounded-md border border-gray-300 p-3 outline-none focus:border-gray-900"
                >
                  <option value="" disabled>
                    Select your name
                  </option>

                  {assignedWorkers.map(({ worker }) => (
                    <option key={worker.id} value={worker.id}>
                      {worker.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-sm font-medium">
                  Your six-digit PIN
                </span>

                <input
                  name="pin"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  minLength={6}
                  maxLength={6}
                  autoComplete="off"
                  required
                  className="w-full rounded-md border border-gray-300 p-3 outline-none focus:border-gray-900"
                  placeholder="Enter your PIN"
                />
              </label>

              <button
                type="submit"
                className="w-full rounded-md border border-gray-900 p-3 font-medium text-gray-900 hover:bg-gray-100"
              >
                Seasonal Worker Sign in
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}

