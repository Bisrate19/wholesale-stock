
"use server";

import { redirect } from "next/navigation";
import {
  authenticateUser,
  authenticateSeasonalWorker,
} from "@/lib/auth";
import { destroySession } from "@/lib/session";

export async function loginAction(formData: FormData) {
  const username = String(
    formData.get("username") ?? "",
  ).trim();

  const password = String(
    formData.get("password") ?? "",
  );

  if (!username || !password) {
    redirect("/login?error=invalid");
  }

  const user = await authenticateUser(username, password);

  if (!user) {
    redirect("/login?error=invalid");
  }

  redirect("/");
}

export async function seasonalLoginAction(formData: FormData) {
  const workerId = String(
    formData.get("workerId") ?? "",
  );

  const pin = String(
    formData.get("pin") ?? "",
  );

  if (!workerId || !/^\d{6}$/.test(pin)) {
    redirect("/login?error=seasonal_invalid");
  }

  const user = await authenticateSeasonalWorker(workerId, pin);

  if (!user) {
    redirect("/login?error=seasonal_invalid");
  }

  redirect("/");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}
