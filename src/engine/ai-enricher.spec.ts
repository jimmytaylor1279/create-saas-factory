import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDefaultAIContent, enrichContext } from './ai-enricher.js';
import type { AIGeneratedContent, GeneratorContext } from './types.js';

const context: GeneratorContext = {
  projectSlug: 'acme-app',
  projectName: 'Acme App',
  projectDescription: 'All-in-one operations suite',
  enabledModules: ['core', 'db-postgres', 'auth-nextauth'],
  versions: { next: '15.3.1' },
  year: 2026,
  timestamps: { generated: '2026-03-23T00:00:00.000Z' },
};

test('ai-enricher: buildDefaultAIContent returns exactly 6 features', () => {
  const out = buildDefaultAIContent(context);
  assert.equal(out.landing.features.length, 6);
});

test('ai-enricher: buildDefaultAIContent returns exactly 3 pricing plans', () => {
  const out = buildDefaultAIContent(context);
  assert.equal(out.landing.pricing.plans.length, 3);
});

test('ai-enricher: buildDefaultAIContent marks Pro plan as featured', () => {
  const out = buildDefaultAIContent(context);
  const pro = out.landing.pricing.plans.find((plan) => plan.name === 'Pro');
  assert.ok(pro);
  assert.equal(pro.featured, true);
});

test('ai-enricher: defaults include context-derived headline and readme description', () => {
  const out = buildDefaultAIContent(context);
  assert.equal(out.landing.hero.headline, 'Acme App');
  assert.equal(out.readme.description, 'All-in-one operations suite');
});

test('ai-enricher: enrichContext uses provided aiContent when present', () => {
  const custom: AIGeneratedContent = {
    landing: {
      hero: {
        badge: 'Custom',
        headline: 'Custom Headline',
        subheadline: 'Custom Subheadline',
        cta: 'Go',
        socialProof: 'Trusted by 1 team',
      },
      features: [],
      pricing: { plans: [] },
      cta: {
        headline: 'Custom CTA',
        subheadline: 'Custom CTA text',
        buttonText: 'Do it',
      },
    },
    readme: {
      description: 'Custom README',
      setupNotes: [],
      apiRouteDescriptions: [],
    },
  };

  const out = enrichContext(context, custom);
  assert.equal(out.ai.landing.hero.headline, 'Custom Headline');
  assert.equal(out.ai.readme.description, 'Custom README');
});

test('ai-enricher: enrichContext builds defaults when aiContent is missing', () => {
  const out = enrichContext(context);
  assert.equal(out.ai.landing.hero.headline, 'Acme App');
  assert.equal(out.ai.landing.pricing.plans.length, 3);
});

test('ai-enricher: enrichContext preserves base generator context fields', () => {
  const out = enrichContext(context);
  assert.equal(out.projectSlug, context.projectSlug);
  assert.deepEqual(out.enabledModules, context.enabledModules);
  assert.deepEqual(out.versions, context.versions);
});
