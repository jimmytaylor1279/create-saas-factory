import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateSeedBlock } from './seed-generator.js';
import type { SeedRecordSpec } from './ai-types.js';

describe('generateSeedBlock', () => {
  it('generates createMany blocks for valid models', () => {
    const seedData: SeedRecordSpec[] = [
      {
        modelName: 'Listing',
        records: [
          { title: 'Test', price: 100 },
          { title: 'Test 2', price: 200 },
        ],
      },
    ];
    const result = generateSeedBlock(seedData, ['Listing']);
    assert.ok(result.includes('prisma.listing.createMany'));
    assert.ok(result.includes('Seeded Listing'));
    assert.ok(result.includes('skipDuplicates'));
    assert.ok(result.includes('try {'));
    assert.ok(result.includes('catch (error)'));
  });

  it('filters out models not in validModelNames', () => {
    const seedData: SeedRecordSpec[] = [
      { modelName: 'Listing', records: [{ title: 'x' }] },
      { modelName: 'Bogus', records: [{ name: 'y' }] },
    ];
    const result = generateSeedBlock(seedData, ['Listing']);
    assert.ok(result.includes('prisma.listing.createMany'));
    assert.ok(!result.includes('Bogus'));
  });

  it('caps records at 5 per model', () => {
    const records = Array.from({ length: 10 }, (_, i) => ({ title: `Item ${i}` }));
    const seedData: SeedRecordSpec[] = [
      { modelName: 'Product', records },
    ];
    const result = generateSeedBlock(seedData, ['Product']);
    // Count how many "title" entries appear in the JSON
    const matches = result.match(/"title"/g);
    assert.ok(matches !== null);
    assert.ok(matches.length <= 5, `Expected max 5 records, got ${matches.length}`);
  });

  it('returns empty string when no valid seeds', () => {
    const result = generateSeedBlock([], ['Listing']);
    assert.strictEqual(result, '');
  });

  it('returns empty string when no models match', () => {
    const seedData: SeedRecordSpec[] = [
      { modelName: 'Unknown', records: [{ a: 1 }] },
    ];
    const result = generateSeedBlock(seedData, ['Listing']);
    assert.strictEqual(result, '');
  });
});
