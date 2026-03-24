import type { GeneratorContext } from './types.js';

export const ALLOWED_ICON_NAMES = [
  'Zap',
  'Shield',
  'BarChart3',
  'Users',
  'Globe',
  'Lock',
  'MapPin',
  'Calendar',
  'Star',
  'Heart',
  'Search',
  'Bell',
  'Briefcase',
  'Camera',
  'Clock',
  'Code',
  'CreditCard',
  'FileText',
  'Home',
  'Key',
  'Layers',
  'Mail',
  'MessageCircle',
  'Package',
  'Phone',
  'Settings',
  'ShoppingCart',
  'Target',
  'Truck',
  'Video',
  'Wallet',
] as const;

export function buildSystemPrompt(): string {
  return [
    'You generate structured JSON for a SaaS boilerplate generator.',
    'Return JSON only. No markdown. No commentary.',
    'Respect the requested schema exactly.',
  ].join(' ');
}

export function buildUserPrompt(context: GeneratorContext, strictRetry = false): string {
  const strict = strictRetry
    ? '\n\nIMPORTANT RETRY RULE: Your previous response failed parsing. Return STRICT JSON only, with double-quoted keys/values, no trailing commas, and no surrounding text.'
    : '';

  return `Business idea: ${context.projectDescription}\nProject name: ${context.projectName}\n\nReturn JSON with this exact shape:\n{\n  "landing": {\n    "hero": {"badge":"string","headline":"string","subheadline":"string","cta":"string","socialProof":"string"},\n    "features": [{"name":"string","description":"string","iconName":"string"}],\n    "pricing": {"plans": [{"name":"string","price":9,"interval":"month","description":"string","features":["string"],"featured":false,"cta":"string"}]},\n    "cta": {"headline":"string","subheadline":"string","buttonText":"string"}\n  },\n  "readme": {\n    "description":"string",\n    "setupNotes": ["string"],\n    "apiRouteDescriptions": [{"route":"string","method":"GET","description":"string"}]\n  },\n  "domain": {\n    "models": [{"name":"ModelName","description":"string","tableName":"model_names","fields":[{"name":"title","type":"String","optional":false,"isUnique":false}]}],\n    "routes": [{"path":"/api/model-names","method":"GET","description":"string","modelName":"ModelName","operation":"list"}],\n    "seedData": [{"modelName":"ModelName","records":[{"title":"Example"}]}]\n  }\n}\n\nConstraints:\n- Exactly 6 features\n- Exactly 3 pricing plans (middle one featured=true)\n- Keep copy specific to the idea\n- iconName must be one of: ${ALLOWED_ICON_NAMES.join(', ')}\n- domain.models max 4; domain.routes max 8; domain.seedData max 4\n- Never use model names: User, Account, Session, VerificationToken, Plan, Subscription, Payment, Purchase, StripeEvent\n- Allowed model field types: String, Int, Float, Boolean, DateTime, Json\n- Avoid route prefixes: /api/auth, /api/billing, /api/admin, /api/health, /api/docs, /api/csrf, /api/user, /api/webhooks\n- No markdown, no commentary, JSON only.${strict}`;
}
