
"use server";

import { redirect } from "next/navigation";
import { authenticateUser } from "@/lib/auth";
import { destroySession } from "@/lib/session";

export async function loginAction(formData: FormData) {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!username || !password) {
    redirect("/login?error=invalid");
  }

  const user = await authenticateUser(username, password);

  if (!user) {
    redirect("/login?error=invalid");
  }

  redirect("/");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}
