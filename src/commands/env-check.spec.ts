import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDotEnv,
  requiredEnvKeys,
  isPlaceholderValue,
  isInvalidFormat,
  summarizeEnvReadiness,
} from './env-check.js';

test('parseDotEnv parses key/value pairs and ignores comments', () => {
  const env = parseDotEnv(`\n# comment\nFOO=bar\nBAR="baz"\nEMPTY=\n`);
  assert.equal(env.get('FOO'), 'bar');
  assert.equal(env.get('BAR'), 'baz');
  assert.equal(env.get('EMPTY'), '');
  assert.equal(env.has('# comment'), false);
});

test('requiredEnvKeys includes stripe price IDs when billing module is enabled', () => {
  const keys = requiredEnvKeys(new Set(['core', 'billing-stripe']));
  assert.ok(keys.includes('STRIPE_SECRET_KEY'));
  assert.ok(keys.includes('STRIPE_WEBHOOK_SECRET'));
  assert.ok(keys.includes('STRIPE_PRICE_ID_STARTER'));
  assert.ok(keys.includes('STRIPE_PRICE_ID_PRO'));
  assert.ok(keys.includes('STRIPE_PRICE_ID_ENTERPRISE'));
});

test('isPlaceholderValue detects placeholder values', () => {
  assert.equal(isPlaceholderValue('sk_test_your-stripe-secret-key'), true);
  assert.equal(isPlaceholderValue('replace-me-now'), true);
  assert.equal(isPlaceholderValue('sk_live_123456'), false);
});

test('isInvalidFormat validates critical env key formats', () => {
  assert.equal(isInvalidFormat('STRIPE_SECRET_KEY', 'sk_test_abc123'), false);
  assert.equal(isInvalidFormat('STRIPE_SECRET_KEY', 'secret_abc123'), true);
  assert.equal(isInvalidFormat('STRIPE_WEBHOOK_SECRET', 'whsec_abc123'), false);
  assert.equal(isInvalidFormat('STRIPE_WEBHOOK_SECRET', 'webhook_abc123'), true);
  assert.equal(isInvalidFormat('STRIPE_PRICE_ID_PRO', 'price_abc123'), false);
  assert.equal(isInvalidFormat('STRIPE_PRICE_ID_PRO', 'prod_abc123'), true);
  assert.equal(isInvalidFormat('NEXTAUTH_URL', 'https://app.example.com'), false);
  assert.equal(isInvalidFormat('NEXTAUTH_URL', 'app.example.com'), true);
  assert.equal(isInvalidFormat('DATABASE_URL', 'postgresql://user:pass@localhost:5432/db'), false);
  assert.equal(isInvalidFormat('DATABASE_URL', 'localhost:5432/db'), true);
});

test('summarizeEnvReadiness returns warn for missing .env in non-strict mode', () => {
  const summary = summarizeEnvReadiness(
    {
      requiredKeys: ['DATABASE_URL'],
      missingFromExample: [],
      missingFromDotEnv: [],
      placeholderInDotEnv: [],
      invalidFormatInDotEnv: [],
      hasDotEnv: false,
    },
    { strict: false }
  );

  assert.equal(summary.status, 'warn');
  assert.equal(summary.strictFailure, false);
});

test('summarizeEnvReadiness returns fail + unresolved Stripe keys when billing keys are missing/invalid', () => {
  const summary = summarizeEnvReadiness({
    requiredKeys: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRICE_ID_STARTER'],
    missingFromExample: [],
    missingFromDotEnv: ['STRIPE_SECRET_KEY'],
    placeholderInDotEnv: ['STRIPE_WEBHOOK_SECRET'],
    invalidFormatInDotEnv: ['STRIPE_PRICE_ID_STARTER'],
    hasDotEnv: true,
  });

  assert.equal(summary.status, 'fail');
  assert.equal(summary.issueCount, 3);
  assert.deepEqual(summary.unresolvedStripeKeys, [
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'STRIPE_PRICE_ID_STARTER',
  ]);
});
