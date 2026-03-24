import type { SeedRecordSpec } from './ai-types.js';

/**
 * Generate prisma.model.createMany() calls wrapped in try/catch per model.
 * Only generates for models in validModelNames. Max 5 records per model.
 */
export function generateSeedBlock(
  seedData: SeedRecordSpec[],
  validModelNames: string[]
): string {
  const validNames = new Set(validModelNames);
  const validSeeds = seedData.filter((s) => validNames.has(s.modelName));

  if (validSeeds.length === 0) {
    return '';
  }

  const blocks: string[] = [];

  for (const seed of validSeeds) {
    const accessor = seed.modelName.charAt(0).toLowerCase() + seed.modelName.slice(1);
    const records = seed.records.slice(0, 5);
    const dataStr = JSON.stringify(records, null, 4);

    blocks.push(`  // Seed ${seed.modelName}
  try {
    await prisma.${accessor}.createMany({
      data: ${dataStr.split('\n').map((line, i) => (i === 0 ? line : '    ' + line)).join('\n')},
      skipDuplicates: true,
    });
    console.log("Seeded ${seed.modelName}");
  } catch (error) {
    console.error("Failed to seed ${seed.modelName}:", error);
  }`);
  }

  return blocks.join('\n\n') + '\n';
}
