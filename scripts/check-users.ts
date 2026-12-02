import "dotenv/config";
import { db } from "../lib/db";

async function main() {
  const users = await db.user.findMany({
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      active: true,
      createdAt: true,
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  if (users.length === 0) {
    console.log("No users found.");
  } else {
    console.table(users);
  }
}

main()
  .catch((error) => {
    console.error("Database inspection failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });