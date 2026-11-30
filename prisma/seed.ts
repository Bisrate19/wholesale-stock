
import "dotenv/config";
import { db } from "../lib/db";

const categories = [
  "Beer",
  "Gin",
  "National alcohol",
  "Soft drinks",
  "Wine",
];

async function main() {
  // 1. Preserve existing categories and create missing ones.
  for (const name of categories) {
    await db.category.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  // 2. Initialize the main warehouse.
  await db.location.upsert({
    where: { name: "Warehouse" },
    update: { type: "WAREHOUSE", active: true },
    create: {
      name: "Warehouse",
      type: "WAREHOUSE",
    },
  });

  // 3. Initialize three wine vehicles and their locations.
  const vehicles = ["Wine car 1", "Wine car 2", "Wine car 3"];

  for (const name of vehicles) {
    const location = await db.location.upsert({
      where: { name },
      update: { type: "VEHICLE", active: true },
      create: {
        name,
        type: "VEHICLE",
      },
    });

    await db.vehicle.upsert({
      where: { name },
      update: {
        locationId: location.id,
        status: "ACTIVE",
      },
      create: {
        name,
        locationId: location.id,
        status: "ACTIVE",
      },
    });
  }

  console.log("Database initialization completed successfully.");
}

main()
  .catch((error) => {
    console.error("Database initialization failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
