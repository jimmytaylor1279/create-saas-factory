import { buildDefaultAIContent } from './ai-enricher.js';
import { aiContentSchema, aiDomainSchema } from './ai-schema.js';
import {
  ALLOWED_FIELD_TYPES,
  RESERVED_MODEL_NAMES,
  RESERVED_ROUTE_PREFIXES,
  type DomainSpec,
} from './ai-types.js';
import { ALLOWED_ICON_NAMES, buildSystemPrompt, buildUserPrompt } from './ai-prompts.js';
import type { AIGeneratedContent, GeneratorContext } from './types.js';

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const DEFAULT_MODEL = 'claude-3-5-haiku-latest';
const API_TIMEOUT_MS = 45000;
const RETRY_DELAY_MS = 2000;
const FEATURE_TARGET = 6;
const PLAN_TARGET = 3;
const ALLOWED_ICONS = new Set<string>(ALLOWED_ICON_NAMES);

export async function generateAIContent(
  context: GeneratorContext,
  options: { apiKey?: string; model?: string }
): Promise<AIGeneratedContent> {
  if (!options.apiKey) {
    return buildDefaultAIContent(context);
  }

  const fallback = buildDefaultAIContent(context);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const parsed = await requestAI(context, options.apiKey, options.model, attempt === 1);
      if (!parsed) {
        if (attempt === 0) {
          await delay(RETRY_DELAY_MS);
          continue;
        }
        return fallback;
      }

      return mergeWithFallback(parsed.content, parsed.domain, fallback);
    } catch {
      if (attempt === 0) {
        await delay(RETRY_DELAY_MS);
        continue;
      }
      return fallback;
    }
  }

  return fallback;
}

async function requestAI(
  context: GeneratorContext,
  apiKey: string,
  model?: string,
  strictRetry = false
): Promise<{ content: Partial<AIGeneratedContent>; domain?: DomainSpec } | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const response = await fetch(ANTHROPIC_API_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: model || DEFAULT_MODEL,
        max_tokens: 4000,
        temperature: 0,
        system: buildSystemPrompt(),
        messages: [
          {
            role: 'user',
            content: buildUserPrompt(context, strictRetry),
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      // only retry on explicit rate limit; other statuses are treated as non-recoverable for this run
      if (response.status === 429) {
        throw new Error('rate_limited');
      }
      return null;
    }

    const payload = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };

    const text = payload.content?.find((c) => c.type === 'text')?.text;
    if (!text) {
      return null;
    }

    return safeParseJson(text);
  } finally {
    clearTimeout(timeout);
  }
}

function safeParseJson(text: string): { content: Partial<AIGeneratedContent>; domain?: DomainSpec } | null {
  const candidates: unknown[] = [];

  try {
    candidates.push(JSON.parse(text));
  } catch {
    // no-op
  }

  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    try {
      candidates.push(JSON.parse(text.slice(start, end + 1)));
    } catch {
      // no-op
    }
  }

  for (const candidate of candidates) {
    const parsedContent = aiContentSchema.safeParse(candidate);
    if (!parsedContent.success) {
      continue;
    }

    const parsedDomain = aiDomainSchema.safeParse(candidate);
    const domain = parsedDomain.success ? validateDomain(parsedDomain.data.domain) : undefined;

    return { content: parsedContent.data as Partial<AIGeneratedContent>, domain };
  }

  return null;
}

function validateDomain(input?: DomainSpec): DomainSpec | undefined {
  if (!input) {
    return undefined;
  }

  const validModels = input.models
    .filter((model) => !RESERVED_MODEL_NAMES.has(model.name))
    .map((model) => ({
      ...model,
      fields: model.fields.filter((field) => ALLOWED_FIELD_TYPES.has(field.type)),
    }))
    .filter((model) => model.fields.length > 0)
    .slice(0, 4);

  const modelNames = new Set(validModels.map((model) => model.name));

  const validRoutes = input.routes
    .filter((route) => modelNames.has(route.modelName))
    .filter((route) =>
      !RESERVED_ROUTE_PREFIXES.some((prefix) => route.path === prefix || route.path.startsWith(`${prefix}/`))
    )
    .slice(0, 8);

  const validSeedData = input.seedData
    .filter((seed) => modelNames.has(seed.modelName))
    .slice(0, 4);

  if (validModels.length === 0 && validRoutes.length === 0 && validSeedData.length === 0) {
    return undefined;
  }

  return {
    models: validModels,
    routes: validRoutes,
    seedData: validSeedData,
  };
}

function mergeWithFallback(
  input: Partial<AIGeneratedContent>,
  domain: DomainSpec | undefined,
  fallback: AIGeneratedContent
): AIGeneratedContent {
  const rawFeatures = Array.isArray(input.landing?.features) && input.landing.features.length > 0
    ? input.landing.features
    : fallback.landing.features;
  const rawPlans = Array.isArray(input.landing?.pricing?.plans) && input.landing.pricing.plans.length > 0
    ? input.landing.pricing.plans
    : fallback.landing.pricing.plans;

  const features = Array.from({ length: FEATURE_TARGET }).map((_, idx) => {
    const source = rawFeatures[idx] || rawFeatures[idx % rawFeatures.length];
    const fallbackFeature = fallback.landing.features[idx % fallback.landing.features.length];
    return {
      name: source?.name || fallbackFeature.name,
      description: source?.description || fallbackFeature.description,
      iconName:
        source?.iconName && ALLOWED_ICONS.has(source.iconName)
          ? source.iconName
          : fallbackFeature.iconName,
    };
  });

  const plans = Array.from({ length: PLAN_TARGET }).map((_, idx) => {
    const source = rawPlans[idx] || rawPlans[idx % rawPlans.length];
    const fallbackPlan = fallback.landing.pricing.plans[idx % fallback.landing.pricing.plans.length];
    const interval: 'month' | 'year' = source?.interval === 'year' ? 'year' : 'month';
    return {
      name: source?.name || fallbackPlan.name,
      price: typeof source?.price === 'number' ? source.price : fallbackPlan.price,
      interval,
      description: source?.description || fallbackPlan.description,
      features:
        Array.isArray(source?.features) && source.features.length > 0
          ? source.features.filter(Boolean)
          : fallbackPlan.features,
      featured: idx === 1,
      cta: source?.cta || fallbackPlan.cta,
    };
  });

  return {
    domain,
    landing: {
      hero: {
        badge: input.landing?.hero?.badge || fallback.landing.hero.badge,
        headline: input.landing?.hero?.headline || fallback.landing.hero.headline,
        subheadline: input.landing?.hero?.subheadline || fallback.landing.hero.subheadline,
        cta: input.landing?.hero?.cta || fallback.landing.hero.cta,
        socialProof: input.landing?.hero?.socialProof || fallback.landing.hero.socialProof,
      },
      features,
      pricing: { plans },
      cta: {
        headline: input.landing?.cta?.headline || fallback.landing.cta.headline,
        subheadline: input.landing?.cta?.subheadline || fallback.landing.cta.subheadline,
        buttonText: input.landing?.cta?.buttonText || fallback.landing.cta.buttonText,
      },
    },
    readme: {
      description: input.readme?.description || fallback.readme.description,
      setupNotes:
        Array.isArray(input.readme?.setupNotes) && input.readme.setupNotes.length > 0
          ? input.readme.setupNotes.filter(Boolean)
          : fallback.readme.setupNotes,
      apiRouteDescriptions:
        Array.isArray(input.readme?.apiRouteDescriptions)
          ? input.readme.apiRouteDescriptions
              .filter((route) => route?.route && route?.method && route?.description)
              .map((route) => ({
                route: route.route,
                method: route.method,
                description: route.description,
              }))
          : fallback.readme.apiRouteDescriptions,
    },
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
