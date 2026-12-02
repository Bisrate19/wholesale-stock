
import "dotenv/config";
import { createInterface } from "node:readline";
import { hash } from "bcryptjs";
import { db } from "../lib/db";

function ask(question: string): Promise<string> {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const input = process.stdin;

    if (!input.isTTY || !input.setRawMode) {
      reject(new Error("Run this script in an interactive terminal."));
      return;
    }

    process.stdout.write(question);
    input.setRawMode(true);
    input.resume();
    input.setEncoding("utf8");

    let value = "";

    function cleanup() {
      input.removeListener("data", onData);
      input.setRawMode(false);
      process.stdout.write("\n");
    }

    function onData(key: string) {
      if (key === "\u0003") {
        cleanup();
        reject(new Error("Cancelled."));
        return;
      }

      if (key === "\r" || key === "\n") {
        cleanup();
        resolve(value);
        return;
      }

      if (key === "\u007f" || key === "\b") {
        value = value.slice(0, -1);
        return;
      }

      if (key >= " " && key.length === 1) {
        value += key;
      }
    }

    input.on("data", onData);
  });
}

async function main() {
  console.log("\n=== Initial OWNER Account Setup ===\n");

  const name = await ask("Owner's full name: ");
  const username = await ask("Username: ");

  const password = await askHidden("Password: ");
  const confirmation = await askHidden("Confirm password: ");

  if (!name || !username) {
    throw new Error("Name and username are required.");
  }

  if (!/^[a-zA-Z0-9._-]{3,30}$/.test(username)) {
    throw new Error(
      "Username must be 3-30 characters (letters, numbers, ., _ or -).",
    );
  }

  if (password.length < 12) {
    throw new Error("Password must contain at least 12 characters.");
  }

  if (password !== confirmation) {
    throw new Error("Passwords do not match.");
  }

  // Check that an OWNER does not already exist.
  const existingOwner = await db.user.count({
    where: { role: "OWNER" },
  });

  if (existingOwner > 0) {
    throw new Error(
      "An OWNER already exists. Initial setup is disabled.",
    );
  }

  // Hash the password before saving it.
  const passwordHash = await hash(password, 12);

  // Create the initial OWNER account.
  await db.user.create({
    data: {
      name,
      username,
      passwordHash,
      role: "OWNER",
      active: true,
    },
  });

  console.log("\nOWNER account created successfully.");
  console.log(`Username: ${username}`);
  console.log("You can now sign in at /login.");
}

main()
  .catch((error: unknown) => {
    const message =
      error instanceof Error ? error.message : String(error);

    console.error("\nOWNER setup failed:", message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
