import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { loginAction } from "./actions";

export const dynamic = "force-dynamic";

const errors: Record<string, string> = {
  invalid: "Invalid username or password.",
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

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-100 p-6">
      <div className="w-full max-w-md rounded-xl border bg-white p-8 shadow-sm">
        <h1 className="mb-2 text-2xl font-bold">Tamrat Zemariam</h1>

        <p className="mb-6 text-gray-500">Wholesale Management System</p>

        <h2 className="mb-4 text-lg font-semibold">Sign in to your account</h2>

        {error && errors[error] && (
          <p className="mb-4 rounded bg-red-50 p-3 text-sm text-red-700">
            {errors[error]}
          </p>
        )}

        <form action={loginAction} className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Username</span>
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
            <span className="mb-1 block text-sm font-medium">Password</span>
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
    </main>
  );
}
