import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAdminPage, generateAdminPages } from './admin-generator.js';
import type { PrismaModelSpec } from './ai-types.js';
import type { GeneratorContext } from './types.js';

const ctx: GeneratorContext = {
  projectSlug: 'test-app',
  projectName: 'Test App',
  projectDescription: 'Test application',
  enabledModules: ['core', 'db-postgres', 'auth-nextauth', 'admin'],
  versions: {},
  year: 2026,
  timestamps: { generated: new Date().toISOString() },
};

const bookingModel: PrismaModelSpec = {
  name: 'Booking',
  description: 'Appointment booking',
  tableName: 'bookings',
  fields: [
    { name: 'title', type: 'String', optional: false, isUnique: false },
    { name: 'status', type: 'String', optional: false, isUnique: false },
  ],
};

const serviceModel: PrismaModelSpec = {
  name: 'Service',
  description: 'Available services',
  fields: [
    { name: 'name', type: 'String', optional: false, isUnique: true },
    { name: 'price', type: 'Float', optional: false, isUnique: false },
  ],
};

test('generateAdminPage: generates page for model with tableName', () => {
  const file = generateAdminPage(bookingModel, ctx);

  assert.equal(file.relativePath, 'src/app/(admin)/admin/bookings/page.tsx');
  assert.ok(file.content.includes('AdminBookingPage'), 'should include page function name');
  assert.ok(file.content.includes('prisma.booking.findMany'), 'should query prisma');
  assert.ok(file.content.includes('auth()'), 'should use auth() for auth guard');
  assert.ok(file.content.includes('Total Bookings'), 'should have stat card');
  assert.ok(file.content.includes('title'), 'should display title field');
  assert.ok(file.content.includes('status'), 'should display status field');
});

test('generateAdminPage: uses fallback slug when no tableName', () => {
  const file = generateAdminPage(serviceModel, ctx);

  assert.equal(file.relativePath, 'src/app/(admin)/admin/services/page.tsx');
  assert.ok(file.content.includes('AdminServicePage'), 'should include page function name');
  assert.ok(file.content.includes('prisma.service.findMany'), 'should query prisma');
});

test('generateAdminPages: generates pages for each domain model', () => {
  const files = generateAdminPages([bookingModel, serviceModel], ctx);

  assert.equal(files.length, 2);
  assert.equal(files[0].relativePath, 'src/app/(admin)/admin/bookings/page.tsx');
  assert.equal(files[1].relativePath, 'src/app/(admin)/admin/services/page.tsx');
});

test('generateAdminPages: no pages when no models', () => {
  const files = generateAdminPages([], ctx);
  assert.equal(files.length, 0);
});
