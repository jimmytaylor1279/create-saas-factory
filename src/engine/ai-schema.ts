import { z } from 'zod';
import { domainSchema } from './ai-types.js';

export const aiContentSchema = z.object({
  landing: z.object({
    hero: z.object({
      badge: z.string(),
      headline: z.string(),
      subheadline: z.string(),
      cta: z.string(),
      socialProof: z.string(),
    }),
    features: z.array(
      z.object({
        name: z.string(),
        description: z.string(),
        iconName: z.string(),
      })
    ),
    pricing: z.object({
      plans: z.array(
        z.object({
          name: z.string(),
          price: z.number(),
          interval: z.enum(['month', 'year']),
          description: z.string(),
          features: z.array(z.string()),
          featured: z.boolean().optional(),
          cta: z.string(),
        })
      ),
    }),
    cta: z.object({
      headline: z.string(),
      subheadline: z.string(),
      buttonText: z.string(),
    }),
  }),
  readme: z.object({
    description: z.string(),
    setupNotes: z.array(z.string()),
    apiRouteDescriptions: z.array(
      z.object({
        route: z.string(),
        method: z.string(),
        description: z.string(),
      })
    ),
  }),
});

export const aiDomainSchema = z.object({
  domain: domainSchema.optional(),
});

export const aiResponseSchema = aiContentSchema;
