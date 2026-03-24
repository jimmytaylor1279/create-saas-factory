import { z } from 'zod';

export const RESERVED_MODEL_NAMES = new Set([
  'User',
  'Account',
  'Session',
  'VerificationToken',
  'Plan',
  'Subscription',
  'Payment',
  'Purchase',
  'StripeEvent',
]);

export const ALLOWED_FIELD_TYPES = new Set([
  'String',
  'Int',
  'Float',
  'Boolean',
  'DateTime',
  'Json',
]);

export const RESERVED_ROUTE_PREFIXES = [
  '/api/auth',
  '/api/billing',
  '/api/admin',
  '/api/health',
  '/api/docs',
  '/api/csrf',
  '/api/user',
  '/api/webhooks',
] as const;

export const prismaFieldSchema = z.object({
  name: z.string().regex(/^[a-z][a-zA-Z0-9]*$/),
  type: z.string(),
  optional: z.boolean().optional().default(false),
  isUnique: z.boolean().optional().default(false),
  defaultValue: z.string().regex(/^[a-zA-Z0-9_()"'. -]*$/).optional(),
});

export const prismaModelSchema = z.object({
  name: z.string().regex(/^[A-Z][a-zA-Z0-9]*$/),
  description: z.string(),
  fields: z.array(prismaFieldSchema).min(1).max(12),
  tableName: z.string().regex(/^[a-z][a-z0-9_]*$/).optional(),
});

export const apiRouteSchema = z.object({
  path: z.string().regex(/^\/api\/[a-z][a-z0-9\-\/]*/),
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
  description: z.string(),
  modelName: z.string(),
  operation: z.enum(['list', 'getById', 'create', 'update', 'delete']),
});

export const seedRecordSchema = z.object({
  modelName: z.string(),
  records: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))).min(1).max(5),
});

export const domainSchema = z.object({
  models: z.array(prismaModelSchema).max(4),
  routes: z.array(apiRouteSchema).max(8),
  seedData: z.array(seedRecordSchema).max(4),
});

export type PrismaFieldSpec = z.infer<typeof prismaFieldSchema>;
export type PrismaModelSpec = z.infer<typeof prismaModelSchema>;
export type ApiRouteSpec = z.infer<typeof apiRouteSchema>;
export type SeedRecordSpec = z.infer<typeof seedRecordSchema>;
export type DomainSpec = z.infer<typeof domainSchema>;
