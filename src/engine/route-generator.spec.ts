import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRouteFiles, isReservedRoute, prismaTypeToZod, filterRouteCollisions } from './route-generator.js';
import type { PrismaModelSpec } from './ai-types.js';
import type { GeneratorContext } from './types.js';

const model: PrismaModelSpec = {
  name: 'Booking',
  description: 'A booking',
  fields: [
    { name: 'title', type: 'String', optional: false, isUnique: false },
    { name: 'amount', type: 'Float', optional: true, isUnique: false },
  ],
  tableName: 'bookings',
};

const ctx: GeneratorContext = {
  projectSlug: 'test-app',
  projectName: 'Test App',
  projectDescription: 'Test',
  enabledModules: ['core', 'auth-nextauth'],
  versions: {},
  year: 2026,
  timestamps: { generated: new Date().toISOString() },
};

test('generateRouteFiles produces 2 files per model', () => {
  const files = generateRouteFiles(model, ctx);
  assert.equal(files.length, 2);
  assert.equal(files[0].relativePath, 'src/app/api/bookings/route.ts');
  assert.equal(files[1].relativePath, 'src/app/api/bookings/[id]/route.ts');
});

test('generateRouteFiles includes auth guard when auth-nextauth is enabled', () => {
  const files = generateRouteFiles(model, ctx);
  assert.ok(files[0].content.includes('getServerSession'));
  assert.ok(files[0].content.includes('Unauthorized'));
});

test('generateRouteFiles skips auth guard when auth-nextauth is not enabled', () => {
  const noAuthCtx = { ...ctx, enabledModules: ['core'] };
  const files = generateRouteFiles(model, noAuthCtx);
  assert.ok(!files[0].content.includes('getServerSession'));
  assert.ok(files[0].content.includes('const userId = "anonymous"'));
});

test('generateRouteFiles includes Zod validation', () => {
  const files = generateRouteFiles(model, ctx);
  assert.ok(files[0].content.includes('z.string()'));
  assert.ok(files[0].content.includes('z.number()'));
  assert.ok(files[0].content.includes('createSchema.safeParse'));
});

test('generateRouteFiles uses string concatenation for rate limit keys', () => {
  const files = generateRouteFiles(model, ctx);
  // Should use string concat, not nested template literals
  assert.ok(files[0].content.includes('"bookings" + ":list:" + ip'));
});

test('isReservedRoute blocks reserved paths', () => {
  assert.equal(isReservedRoute('src/app/api/auth/route.ts'), true);
  assert.equal(isReservedRoute('src/app/api/billing/route.ts'), true);
  assert.equal(isReservedRoute('src/app/api/admin/route.ts'), true);
});

test('isReservedRoute allows non-reserved paths', () => {
  assert.equal(isReservedRoute('src/app/api/bookings/route.ts'), false);
  assert.equal(isReservedRoute('src/app/api/tasks/route.ts'), false);
});

test('prismaTypeToZod returns complete Zod expressions', () => {
  assert.equal(prismaTypeToZod('String', false), 'z.string()');
  assert.equal(prismaTypeToZod('Int', false), 'z.number().int()');
  assert.equal(prismaTypeToZod('Float', false), 'z.number()');
  assert.equal(prismaTypeToZod('Boolean', false), 'z.boolean()');
  assert.equal(prismaTypeToZod('DateTime', false), 'z.string().datetime()');
  assert.equal(prismaTypeToZod('Json', false), 'z.any()');
  assert.equal(prismaTypeToZod('Unknown', false), 'z.string()');
});

test('prismaTypeToZod appends .optional() when optional is true', () => {
  assert.equal(prismaTypeToZod('String', true), 'z.string().optional()');
  assert.equal(prismaTypeToZod('Int', true), 'z.number().int().optional()');
});

test('filterRouteCollisions removes files whose path exists in existingPaths', () => {
  const routeFiles = [
    { relativePath: 'src/app/api/bookings/route.ts', content: 'a', source: 'test' },
    { relativePath: 'src/app/api/tasks/route.ts', content: 'b', source: 'test' },
  ];
  const existing = new Set(['src/app/api/bookings/route.ts']);
  const result = filterRouteCollisions(routeFiles, existing);
  assert.equal(result.length, 1);
  assert.equal(result[0].relativePath, 'src/app/api/tasks/route.ts');
});

test('filterRouteCollisions removes files under RESERVED_ROUTE_PREFIXES', () => {
  const routeFiles = [
    { relativePath: 'src/app/api/auth/route.ts', content: 'a', source: 'test' },
    { relativePath: 'src/app/api/billing/route.ts', content: 'b', source: 'test' },
    { relativePath: 'src/app/api/pets/route.ts', content: 'c', source: 'test' },
  ];
  const existing = new Set<string>();
  const result = filterRouteCollisions(routeFiles, existing);
  assert.equal(result.length, 1);
  assert.equal(result[0].relativePath, 'src/app/api/pets/route.ts');
});

test('byId route uses Next.js 15 async RouteParams', () => {
  const files = generateRouteFiles(model, ctx);
  const byIdContent = files[1].content;
  assert.ok(byIdContent.includes('params: Promise<{ id: string }>'), 'RouteParams should have Promise params');
  assert.ok(byIdContent.includes('await props.params'), 'should destructure id from await props.params');
  assert.ok(!byIdContent.includes('params.id'), 'should not use params.id directly');
});
