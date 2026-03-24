import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOnboardingSteps } from './onboarding.js';
import type { GeneratorContext } from './types.js';

function makeCtx(enabledModules: string[]): GeneratorContext {
  return {
    projectSlug: 'test-app',
    projectName: 'Test App',
    projectDescription: 'Test application',
    enabledModules,
    versions: {},
    year: 2026,
    timestamps: { generated: new Date().toISOString() },
  };
}

test('onboarding: core-only steps (no optional modules)', () => {
  const steps = buildOnboardingSteps(makeCtx(['core', 'db-postgres']));

  assert.ok(steps.length > 0, 'should have steps');
  assert.ok(steps.some((s) => s.command === 'pnpm dev'), 'should include pnpm dev');
  assert.ok(steps.some((s) => s.command?.includes('cd ')), 'should include cd command');
  // No docker, stripe, or auth steps
  assert.ok(!steps.some((s) => s.command?.includes('docker')), 'should not include docker');
  assert.ok(!steps.some((s) => s.command?.includes('stripe')), 'should not include stripe');
  assert.ok(!steps.some((s) => s.command?.includes('openssl')), 'should not include openssl');
});

test('onboarding: with devops-docker includes docker compose', () => {
  const steps = buildOnboardingSteps(makeCtx(['core', 'db-postgres', 'devops-docker']));

  assert.ok(
    steps.some((s) => s.command?.includes('docker compose up')),
    'should include docker compose up'
  );
});

test('onboarding: with billing-stripe includes Stripe CLI', () => {
  const steps = buildOnboardingSteps(makeCtx(['core', 'db-postgres', 'billing-stripe']));

  assert.ok(
    steps.some((s) => s.command?.includes('stripe listen')),
    'should include stripe listen command'
  );
});

test('onboarding: with auth-nextauth includes NEXTAUTH_SECRET generation', () => {
  const steps = buildOnboardingSteps(makeCtx(['core', 'db-postgres', 'auth-nextauth']));

  assert.ok(
    steps.some((s) => s.command?.includes('openssl rand')),
    'should include openssl rand for NEXTAUTH_SECRET'
  );
});

test('onboarding: full module set has correct ordering', () => {
  const steps = buildOnboardingSteps(
    makeCtx(['core', 'db-postgres', 'auth-nextauth', 'billing-stripe', 'devops-docker'])
  );

  const labels = steps.map((s) => s.label);

  // cd should come first
  assert.equal(labels[0], 'Navigate to project');

  // pnpm dev should come last
  assert.equal(labels[labels.length - 1], 'Start development server');

  // Auth should come before Stripe
  const authIdx = labels.findIndex((l) => l.includes('NEXTAUTH_SECRET'));
  const stripeIdx = labels.findIndex((l) => l.includes('Stripe'));
  assert.ok(authIdx < stripeIdx, 'NEXTAUTH_SECRET step should come before Stripe step');

  // Docker should come before db:push
  const dockerIdx = labels.findIndex((l) => l.includes('Docker'));
  const dbPushIdx = labels.findIndex((l) => l.includes('Push database'));
  assert.ok(dockerIdx < dbPushIdx, 'Docker step should come before db:push');
});
