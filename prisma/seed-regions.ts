import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../src/generated/prisma/client";

const REGIONS = [
  {
    id: "3273",
    name: "Kota Bandung",
    districts: [
      ["327301", "Sukasari"],
      ["327302", "Coblong"],
      ["327303", "Babakan Ciparay"],
      ["327304", "Bojongloa Kaler"],
      ["327305", "Andir"],
      ["327306", "Cicendo"],
      ["327307", "Sukajadi"],
      ["327308", "Cidadap"],
      ["327309", "Bandung Wetan"],
      ["327310", "Astanaanyar"],
      ["327311", "Regol"],
      ["327312", "Batununggal"],
      ["327313", "Lengkong"],
      ["327314", "Cibeunying Kidul"],
      ["327315", "Bandung Kulon"],
      ["327316", "Kiaracondong"],
      ["327317", "Bojongloa Kidul"],
      ["327318", "Cibeunying Kaler"],
      ["327319", "Sumur Bandung"],
      ["327320", "Antapani"],
      ["327321", "Bandung Kidul"],
      ["327322", "Buahbatu"],
      ["327323", "Rancasari"],
      ["327324", "Arcamanik"],
      ["327325", "Cibiru"],
      ["327326", "Ujungberung"],
      ["327327", "Gedebage"],
      ["327328", "Panyileukan"],
      ["327329", "Cinambo"],
      ["327330", "Mandalajati"],
    ] as const,
  },
] as const;

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is not set");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const main = async () => {
  for (const region of REGIONS) {
    await prisma.regency.upsert({
      where: { id: region.id },
      create: {
        id: region.id,
        name: region.name,
        isActive: true,
      },
      update: {
        name: region.name,
        isActive: true,
      },
    });

    for (const [id, name] of region.districts) {
      await prisma.district.upsert({
        where: { id },
        create: {
          id,
          name,
          regencyId: region.id,
          isActive: true,
        },
        update: {
          name,
          regencyId: region.id,
          isActive: true,
        },
      });
    }
  }

  console.info(
    `Seeded ${REGIONS.length} regency and ${REGIONS.reduce((total, region) => total + region.districts.length, 0)} districts.`
  );
};

main()
  .catch((error: unknown) => {
    console.error("Region seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
