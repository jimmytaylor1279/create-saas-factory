import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePrismaDSL, buildUserRelationFields } from './prisma-generator.js';
import type { PrismaModelSpec } from './ai-types.js';

const validModel: PrismaModelSpec = {
  name: 'Booking',
  description: 'A booking record',
  fields: [
    { name: 'title', type: 'String', optional: false, isUnique: false },
    { name: 'amount', type: 'Float', optional: true, isUnique: false },
  ],
  tableName: 'bookings',
};

test('generatePrismaDSL produces correct DSL for a valid model', () => {
  const dsl = generatePrismaDSL([validModel]);
  assert.ok(dsl.includes('model Booking {'));
  assert.ok(dsl.includes('id        String   @id @default(cuid())'));
  assert.ok(dsl.includes('userId    String'));
  assert.ok(dsl.includes('user      User     @relation'));
  assert.ok(dsl.includes('title'));
  assert.ok(dsl.includes('createdAt DateTime @default(now())'));
  assert.ok(dsl.includes('updatedAt DateTime @updatedAt'));
  assert.ok(dsl.includes('@@map("bookings")'));
});

test('generatePrismaDSL filters reserved model names', () => {
  const reserved: PrismaModelSpec = {
    name: 'User',
    description: 'Should be filtered',
    fields: [{ name: 'oops', type: 'String', optional: false, isUnique: false }],
    tableName: 'users_shadow',
  };
  const dsl = generatePrismaDSL([reserved]);
  assert.equal(dsl, '');
});

test('generatePrismaDSL filters disallowed field types', () => {
  const model: PrismaModelSpec = {
    name: 'Task',
    description: 'A task',
    fields: [
      { name: 'title', type: 'String', optional: false, isUnique: false },
      { name: 'badField', type: 'Bytes', optional: false, isUnique: false },
    ],
    tableName: 'tasks',
  };
  const dsl = generatePrismaDSL([model]);
  assert.ok(dsl.includes('title'));
  assert.ok(!dsl.includes('badField'));
});

test('generatePrismaDSL skips cross-model references', () => {
  const models: PrismaModelSpec[] = [
    {
      name: 'Order',
      description: 'An order',
      fields: [
        { name: 'total', type: 'Float', optional: false, isUnique: false },
        { name: 'item', type: 'Item', optional: false, isUnique: false },
      ],
      tableName: 'orders',
    },
    {
      name: 'Item',
      description: 'An item',
      fields: [
        { name: 'name', type: 'String', optional: false, isUnique: false },
      ],
      tableName: 'items',
    },
  ];
  const dsl = generatePrismaDSL(models);
  // Item field in Order should be skipped (cross-model ref)
  assert.ok(!dsl.includes('  item  Item'));
});

test('generatePrismaDSL returns empty string when no valid models', () => {
  const dsl = generatePrismaDSL([]);
  assert.equal(dsl, '');
});

test('buildUserRelationFields generates relation fields', () => {
  const result = buildUserRelationFields([validModel]);
  assert.ok(result.includes('bookings  Booking[]'));
});

test('buildUserRelationFields deduplicates on tableName', () => {
  const models: PrismaModelSpec[] = [
    { ...validModel },
    { ...validModel, name: 'Booking' }, // same tableName
  ];
  const result = buildUserRelationFields(models);
  const matches = result.match(/Booking\[\]/g);
  assert.equal(matches?.length, 1);
});

test('buildUserRelationFields filters reserved names', () => {
  const models: PrismaModelSpec[] = [
    { name: 'User', description: 'x', fields: [{ name: 'a', type: 'String', optional: false, isUnique: false }], tableName: 'users' },
  ];
  const result = buildUserRelationFields(models);
  assert.equal(result, '');
});
