import { PrismaClient } from "./generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

async function main() {
  const vehicles = await prisma.$queryRawUnsafe(`
    SELECT
      v."id",
      v."name",
      v."plateNumber",
      v."status",
      l."id" AS "locationId",
      l."name" AS "locationName",
      l."active" AS "locationActive"
    FROM "Vehicle" v
    JOIN "Location" l ON l."id" = v."locationId"
    ORDER BY v."name"
  `);

  console.dir(vehicles, { depth: null });
}
main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
