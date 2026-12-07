import { db } from "./lib/db";

async function main() {
  const movements = await db.stockMovement.findMany({
    where: { type: "RECEIVE" },
    include: {
      product: true,
      createdBy: true,
      toLocation: true,
    },
    orderBy: { occurredAt: "desc" },
    take: 10,
  });

  console.log("RECEIVING MOVEMENTS:");
  console.log(
    JSON.stringify(
      movements.map((m) => ({
        id: m.id,
        product: m.product.name,
        quantity: m.quantity,
        receiver: m.createdBy.username,
        location: m.toLocation?.name,
        date: m.occurredAt,
      })),
      null,
      2
    )
  );

  const logs = await db.activityLog.findMany({
    where: { action: "STOCK_RECEIVED" },
    include: {
      seasonalWorker: true,
      user: true,
    },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  console.log("RECEIVING ACTIVITY LOGS:");
  console.log(
    JSON.stringify(
      logs.map((l) => ({
        movementId: l.entityId,
        user: l.user.username,
        worker: l.seasonalWorker?.name,
        createdAt: l.createdAt,
      })),
      null,
      2
    )
  );
}

main()
  .catch(console.error)
  .finally(() => db.$disconnect());
