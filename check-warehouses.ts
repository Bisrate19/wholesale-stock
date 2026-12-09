import { db } from "./lib/db";

async function main() {
  const warehouses = await db.location.findMany({
    where: {
      type: "WAREHOUSE",
      active: true,
    },
    select: {
      id: true,
      name: true,
      active: true,
    },
  });

  console.log("ACTIVE WAREHOUSES:");
  console.table(warehouses);
  console.log("TOTAL:", warehouses.length);

  await db.$disconnect();
}

main();
