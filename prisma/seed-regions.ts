import "dotenv/config";

import { Pool } from "pg";

const BANDUNG_REGENCY = {
  id: "3273",
  name: "Kota Bandung",
} as const;

// ADR-010: official 30 districts of Kota Bandung (Kemendagri codes).
const BANDUNG_DISTRICTS: readonly { id: string; name: string }[] = [
  { id: "327301", name: "Sukasari" },
  { id: "327302", name: "Coblong" },
  { id: "327303", name: "Babakan Ciparay" },
  { id: "327304", name: "Bojongloa Kaler" },
  { id: "327305", name: "Andir" },
  { id: "327306", name: "Cicendo" },
  { id: "327307", name: "Sukajadi" },
  { id: "327308", name: "Cidadap" },
  { id: "327309", name: "Bandung Wetan" },
  { id: "327310", name: "Astana Anyar" },
  { id: "327311", name: "Regol" },
  { id: "327312", name: "Batununggal" },
  { id: "327313", name: "Lengkong" },
  { id: "327314", name: "Cibeunying Kidul" },
  { id: "327315", name: "Bandung Kulon" },
  { id: "327316", name: "Kiaracondong" },
  { id: "327317", name: "Bojongloa Kidul" },
  { id: "327318", name: "Cibeunying Kaler" },
  { id: "327319", name: "Sumur Bandung" },
  { id: "327320", name: "Antapani" },
  { id: "327321", name: "Bandung Kidul" },
  { id: "327322", name: "Buahbatu" },
  { id: "327323", name: "Rancasari" },
  { id: "327324", name: "Arcamanik" },
  { id: "327325", name: "Cibiru" },
  { id: "327326", name: "Ujung Berung" },
  { id: "327327", name: "Gedebage" },
  { id: "327328", name: "Panyileukan" },
  { id: "327329", name: "Cinambo" },
  { id: "327330", name: "Mandalajati" },
];

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DIRECT_URL or DATABASE_URL environment variable is not set");
}

const pool = new Pool({ connectionString });

const seedRegions = async (): Promise<void> => {
  await pool.query(
    `INSERT INTO "regencies" ("id", "name", "is_active")
     VALUES ($1, $2, true)
     ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "is_active" = true`,
    [BANDUNG_REGENCY.id, BANDUNG_REGENCY.name]
  );

  for (const district of BANDUNG_DISTRICTS) {
    await pool.query(
      `INSERT INTO "districts" ("id", "regency_id", "name", "is_active")
       VALUES ($1, $2, $3, true)
       ON CONFLICT ("id") DO UPDATE
       SET "regency_id" = EXCLUDED."regency_id", "name" = EXCLUDED."name", "is_active" = true`,
      [district.id, BANDUNG_REGENCY.id, district.name]
    );
  }

  process.stdout.write(
    `Seeded ${BANDUNG_REGENCY.name} with ${BANDUNG_DISTRICTS.length} districts.\n`
  );
};

seedRegions()
  .catch((error: unknown) => {
    process.stderr.write(`Seed regions failed: ${String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
