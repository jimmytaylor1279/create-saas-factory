import type {
  AIGeneratedContent,
  EnrichedGeneratorContext,
  GeneratorContext,
} from './types.js';

const DEFAULT_ICONS = ['Zap', 'Shield', 'BarChart3', 'Users', 'Globe', 'Lock'];

export function buildDefaultAIContent(
  context: GeneratorContext
): AIGeneratedContent {
  return {
    landing: {
      hero: {
        badge: 'Now in public beta',
        headline: context.projectName,
        subheadline: `${context.projectDescription}. The all-in-one platform that helps you save time, reduce costs, and grow your business faster than ever.`,
        cta: 'Get Started Free',
        socialProof: '500+ teams already onboard',
      },
      features: [
        {
          name: 'Lightning Fast',
          description:
            'Built on Next.js 15 with server components for blazing fast page loads and optimal Core Web Vitals.',
          iconName: DEFAULT_ICONS[0],
        },
        {
          name: 'Secure by Default',
          description:
            'Enterprise-grade security with NextAuth, CSRF protection, rate limiting, and encrypted data at rest.',
          iconName: DEFAULT_ICONS[1],
        },
        {
          name: 'Analytics Dashboard',
          description:
            'Real-time analytics and insights to help you understand your users and grow your business.',
          iconName: DEFAULT_ICONS[2],
        },
        {
          name: 'Team Collaboration',
          description:
            'Invite team members, manage roles, and collaborate seamlessly within your organization.',
          iconName: DEFAULT_ICONS[3],
        },
        {
          name: 'Global Scale',
          description:
            'Deploy worldwide with edge computing. Your app stays fast no matter where your users are.',
          iconName: DEFAULT_ICONS[4],
        },
        {
          name: 'Privacy First',
          description:
            "GDPR compliant with full data portability. Your users' data is always under their control.",
          iconName: DEFAULT_ICONS[5],
        },
      ],
      pricing: {
        plans: [
          {
            name: 'Starter',
            price: 9,
            interval: 'month',
            description: 'Perfect for getting started',
            features: ['Up to 100 items', 'Basic analytics', 'Email support', '1 team member'],
            featured: false,
            cta: 'Start Free Trial',
          },
          {
            name: 'Pro',
            price: 29,
            interval: 'month',
            description: 'For growing businesses',
            features: [
              'Unlimited items',
              'Advanced analytics',
              'Priority support',
              'API access',
              'Custom branding',
              'Up to 10 team members',
            ],
            featured: true,
            cta: 'Start Free Trial',
          },
          {
            name: 'Enterprise',
            price: 99,
            interval: 'month',
            description: 'For large organizations',
            features: [
              'Everything in Pro',
              'Dedicated account manager',
              'Custom integrations',
              'SLA guarantee',
              'SSO / SAML',
              'Audit logs',
              'Unlimited team members',
            ],
            featured: false,
            cta: 'Contact Sales',
          },
        ],
      },
      cta: {
        headline: 'Ready to get started?',
        subheadline: `Join thousands of teams using ${context.projectName} to build better products faster. Start your 14-day free trial today.`,
        buttonText: 'Start Free Trial',
      },
    },
    readme: {
      description: context.projectDescription,
      setupNotes: [
        'Copy .env.example to .env and fill required keys before first run.',
        'Run docker compose up -d postgres redis before db:push.',
      ],
      apiRouteDescriptions: [],
    },
  };
}

export function enrichContext(
  context: GeneratorContext,
  aiContent?: AIGeneratedContent
): EnrichedGeneratorContext {
  return {
    ...context,
    ai: aiContent ?? buildDefaultAIContent(context),
  };
}
