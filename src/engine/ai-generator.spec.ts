import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAIContent } from './ai-generator.js';
import type { GeneratorContext } from './types.js';

const context: GeneratorContext = {
  projectSlug: 'test-app',
  projectName: 'Test App',
  projectDescription: 'Marketplace for dog walkers',
  enabledModules: ['core', 'landing'],
  versions: {},
  year: 2026,
  timestamps: { generated: new Date().toISOString() },
};

test('generateAIContent retries invalid JSON and normalizes features/plans', async () => {
  const originalFetch = global.fetch;
  let calls = 0;

  global.fetch = (async () => {
    calls += 1;

    if (calls === 1) {
      return {
        ok: true,
        json: async () => ({ content: [{ type: 'text', text: '{not-json' }] }),
      } as Response;
    }

    return {
      ok: true,
      json: async () => ({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              landing: {
                hero: {
                  badge: 'Trusted',
                  headline: 'Find vetted walkers fast',
                  subheadline: 'Book local dog pros in minutes',
                  cta: 'Book now',
                  socialProof: 'Loved by 1,200 pet parents',
                },
                features: [
                  { name: 'Fast booking', description: 'Book in under 2 minutes', iconName: 'MapPin' },
                  { name: 'Bad icon', description: 'Should fallback', iconName: 'NotAnIcon' },
                ],
                pricing: {
                  plans: [
                    {
                      name: 'Starter',
                      price: 19,
                      interval: 'month',
                      description: 'For solo walkers',
                      features: ['Up to 10 bookings'],
                      featured: false,
                      cta: 'Start starter',
                    },
                  ],
                },
                cta: {
                  headline: 'Grow your walking business',
                  subheadline: 'Start accepting clients today',
                  buttonText: 'Get started',
                },
              },
              readme: {
                description: 'A marketplace for dog walkers',
                setupNotes: ['Run migrations'],
                apiRouteDescriptions: [
                  { route: '/api/bookings', method: 'GET', description: 'List bookings' },
                ],
              },
              domain: {
                models: [
                  {
                    name: 'Booking',
                    description: 'Appointment booking',
                    tableName: 'bookings',
                    fields: [
                      { name: 'title', type: 'String', optional: false, isUnique: false },
                      { name: 'meta', type: 'Json', optional: true, isUnique: false },
                    ],
                  },
                  {
                    name: 'User',
                    description: 'Reserved should be dropped',
                    tableName: 'users_shadow',
                    fields: [{ name: 'oops', type: 'String', optional: false, isUnique: false }],
                  },
                ],
                routes: [
                  {
                    path: '/api/bookings',
                    method: 'GET',
                    description: 'List bookings',
                    modelName: 'Booking',
                    operation: 'list',
                  },
                  {
                    path: '/api/auth/leak',
                    method: 'GET',
                    description: 'Should be filtered',
                    modelName: 'Booking',
                    operation: 'list',
                  },
                ],
                seedData: [
                  { modelName: 'Booking', records: [{ title: 'First Booking' }] },
                  { modelName: 'User', records: [{ oops: 'bad' }] },
                ],
              },
            }),
          },
        ],
      }),
    } as Response;
  }) as typeof fetch;

  try {
    const result = await generateAIContent(context, { apiKey: 'test-key' });

    assert.equal(calls, 2);
    assert.equal(result.landing.features.length, 6);
    assert.equal(result.landing.pricing.plans.length, 3);
    assert.equal(result.landing.pricing.plans[1].featured, true);
    assert.equal(result.landing.pricing.plans[0].featured, false);
    assert.equal(result.landing.pricing.plans[2].featured, false);
    assert.equal(result.landing.features[0].iconName, 'MapPin');
    assert.notEqual(result.landing.features[1].iconName, 'NotAnIcon');
    assert.ok(result.domain);
    assert.equal(result.domain?.models.length, 1);
    assert.equal(result.domain?.models[0].name, 'Booking');
    assert.equal(result.domain?.routes.length, 1);
    assert.equal(result.domain?.routes[0].path, '/api/bookings');
    assert.equal(result.domain?.seedData.length, 1);
  } finally {
    global.fetch = originalFetch;
  }
});

test('generateAIContent ignores invalid domain while keeping valid content', async () => {
  const originalFetch = global.fetch;

  global.fetch = (async () => ({
    ok: true,
    json: async () => ({
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            landing: {
              hero: {
                badge: 'Trusted',
                headline: 'Valid content',
                subheadline: 'But invalid domain',
                cta: 'Go',
                socialProof: 'Proof',
              },
              features: [{ name: 'One', description: 'Two', iconName: 'Zap' }],
              pricing: {
                plans: [
                  {
                    name: 'Pro',
                    price: 29,
                    interval: 'month',
                    description: 'desc',
                    features: ['a'],
                    featured: false,
                    cta: 'Buy',
                  },
                ],
              },
              cta: { headline: 'X', subheadline: 'Y', buttonText: 'Z' },
            },
            readme: { description: 'Doc', setupNotes: ['Step'], apiRouteDescriptions: [] },
            domain: {
              models: [{ name: 'Booking', description: 'x', tableName: 'bookings', fields: [] }],
              routes: [],
              seedData: [],
            },
          }),
        },
      ],
    }),
  })) as unknown as typeof fetch;

  try {
    const result = await generateAIContent(context, { apiKey: 'test-key' });
    assert.equal(result.landing.hero.headline, 'Valid content');
    assert.equal(result.domain, undefined);
  } finally {
    global.fetch = originalFetch;
  }
});

test('generateAIContent falls back when schema is invalid', async () => {
  const originalFetch = global.fetch;

  global.fetch = (async () => ({
    ok: true,
    json: async () => ({
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            landing: {
              hero: {
                badge: 'Trusted',
                headline: 'Invalid structure sample',
                subheadline: 'Should fallback cleanly',
                cta: 'Go',
                socialProof: 'Proof',
              },
              features: [{ name: 'One', description: 'Two', iconName: 'Zap' }],
              pricing: { plans: [{ name: 'Pro', price: '29' }] },
              cta: { headline: 'X', subheadline: 'Y', buttonText: 'Z' },
            },
            readme: { description: 'Doc', setupNotes: ['Step'], apiRouteDescriptions: [] },
          }),
        },
      ],
    }),
  })) as unknown as typeof fetch;

  try {
    const result = await generateAIContent(context, { apiKey: 'test-key' });
    assert.equal(result.landing.features.length, 6);
    assert.equal(result.landing.pricing.plans.length, 3);
    assert.equal(result.landing.pricing.plans[1].featured, true);
  } finally {
    global.fetch = originalFetch;
  }
});

test('generateAIContent falls back when API key is missing', async () => {
  const result = await generateAIContent(context, {});
  assert.equal(result.landing.features.length, 6);
  assert.equal(result.landing.pricing.plans.length, 3);
});
