import { db } from "./lib/db";

async function main() {
  const [
    movementCount,
    movementTypes,
    receivingCount,
    dispatchCount,
    stockCount,
    recentMovements,
  ] = await Promise.all([
    db.stockMovement.count(),

    db.stockMovement.groupBy({
      by: ["type"],
      _count: { _all: true },
    }),

    db.receiving.count(),
    db.dispatch.count(),
    db.stockLevel.count(),

    db.stockMovement.findMany({
      take: 15,
      orderBy: { occurredAt: "desc" },
      select: {
        type: true,
        occurredAt: true,
        quantity: true,
        receivingId: true,
        dispatchId: true,
        product: {
          select: { name: true },
        },
      },
    }),
  ]);

  console.log("\n========== REPORT DIAGNOSTICS ==========");
  console.log("Total stock movements:", movementCount);
  console.log("Movement types:", JSON.stringify(movementTypes, null, 2));
  console.log("Receiving records:", receivingCount);
  console.log("Dispatch records:", dispatchCount);
  console.log("Stock balance records:", stockCount);
  console.log("Latest movements:", JSON.stringify(recentMovements, null, 2));
  console.log("========================================\n");
}

main()
  .catch(console.error)
  .finally(async () => {
    await db.$disconnect();
  });
