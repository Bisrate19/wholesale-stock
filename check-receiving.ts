import { db } from "./lib/db";

async function main() {
  console.log("Receiving records:", await db.receiving.count());

  console.log(
    "Receiving movements:",
    JSON.stringify(
      await db.stockMovement.findMany({
        where: { type: "RECEIVE" },
        orderBy: { occurredAt: "desc" },
        take: 5,
        select: {
          occurredAt: true,
          receivingId: true,
          receiving: {
            select: {
              referenceNo: true,
              supplierName: true,
              driverName: true,
            },
          },
          product: {
            select: { name: true },
          },
        },
      }),
      null,
      2,
    ),
  );
}

main()
  .catch(console.error)
  .finally(async () => {
    await db.$disconnect();
  });
