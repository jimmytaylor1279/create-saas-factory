import { RESERVED_ROUTE_PREFIXES } from './ai-types.js';
import type { PrismaModelSpec } from './ai-types.js';
import type { GeneratedFile, GeneratorContext } from './types.js';
import { pluralize } from './pluralize.js';

export { RESERVED_ROUTE_PREFIXES };

/** Check if a relative path collides with a reserved route prefix. */
export function isReservedRoute(relativePath: string): boolean {
  // Normalise: relative paths from GeneratedFile look like "src/app/api/auth/route.ts"
  // Extract the /api/... portion
  const apiMatch = relativePath.match(/src\/app(\/api\/[^/]+)/);
  if (!apiMatch) {
    return false;
  }
  const prefix = apiMatch[1];
  return RESERVED_ROUTE_PREFIXES.some(
    (reserved) => prefix === reserved || prefix.startsWith(reserved + '/')
  );
}

/** Map a Prisma type to a complete Zod expression string. */
export function prismaTypeToZod(type: string, optional: boolean): string {
  let base: string;
  switch (type) {
    case 'String':
      base = 'z.string()';
      break;
    case 'Int':
      base = 'z.number().int()';
      break;
    case 'Float':
      base = 'z.number()';
      break;
    case 'Boolean':
      base = 'z.boolean()';
      break;
    case 'DateTime':
      base = 'z.string().datetime()';
      break;
    case 'Json':
      base = 'z.any()';
      break;
    default:
      base = 'z.string()';
  }
  return optional ? base + '.optional()' : base;
}

/**
 * Filter out route files that collide with existing paths or reserved routes.
 */
export function filterRouteCollisions(
  routeFiles: GeneratedFile[],
  existingPaths: Set<string>
): GeneratedFile[] {
  return routeFiles.filter(
    (rf) => !existingPaths.has(rf.relativePath) && !isReservedRoute(rf.relativePath)
  );
}

/**
 * Generate route files for a single domain model.
 * Returns TWO GeneratedFile entries:
 *   1. src/app/api/{slug}/route.ts       — GET (list) + POST (create)
 *   2. src/app/api/{slug}/[id]/route.ts  — GET (byId) + PATCH + DELETE
 */
export function generateRouteFiles(
  model: PrismaModelSpec,
  ctx: GeneratorContext
): GeneratedFile[] {
  const slug = (model.tableName || pluralize(model.name.toLowerCase()));
  const modelName = model.name;
  const prismaAccessor = modelName.charAt(0).toLowerCase() + modelName.slice(1);
  const hasAuth = ctx.enabledModules.includes('auth-nextauth');

  // Build Zod schema fields for create/update
  const zodFields = model.fields
    .map((f) => `    ${f.name}: ${prismaTypeToZod(f.type, f.optional)},`)
    .join('\n');

  const zodSchemaCreate = `const createSchema = z.object({\n${zodFields}\n});`;
  const zodSchemaUpdate = `const updateSchema = z.object({\n${model.fields.map((f) => `    ${f.name}: ${prismaTypeToZod(f.type, true)},`).join('\n')}\n});`;

  // Auth imports and guard
  const authImport = hasAuth
    ? `import { getServerSession } from "next-auth/next";\nimport { authOptions } from "@/lib/auth";\n`
    : '';

  const authGuard = hasAuth
    ? `  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;`
    : '  const userId = "anonymous";';

  // Rate limit helper (uses string concatenation, NOT nested template literals)
  const rateLimitHelper = `
const rateLimitMap = new Map<string, { count: number; reset: number }>();
const RATE_LIMIT_MAX = 60;
const RATE_LIMIT_WINDOW = 60_000;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.reset) {
    rateLimitMap.set(key, { count: 1, reset: now + RATE_LIMIT_WINDOW });
    return true;
  }
  entry.count += 1;
  return entry.count <= RATE_LIMIT_MAX;
}`;

  // CSRF helper
  const csrfCheck = hasAuth
    ? `  const csrfToken = request.headers.get("x-csrf-token");
  if (!csrfToken) {
    return NextResponse.json({ error: "CSRF token missing" }, { status: 403 });
  }`
    : '';

  // --- List + Create route ---
  const listCreateContent = `import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
${authImport}
${rateLimitHelper}

${zodSchemaCreate}

export async function GET(request: Request) {
${authGuard}

  const ip = request.headers.get("x-forwarded-for") || "unknown";
  const rateLimitKey = "${slug}" + ":list:" + ip;
  if (!checkRateLimit(rateLimitKey)) {
    return NextResponse.json({ error: "Rate limited" }, { status: 429 });
  }

  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 20));
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.${prismaAccessor}.findMany({
      where: { userId },
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
    }),
    prisma.${prismaAccessor}.count({ where: { userId } }),
  ]);

  return NextResponse.json({ data: items, total, page, limit });
}

export async function POST(request: Request) {
${authGuard}

  const ip = request.headers.get("x-forwarded-for") || "unknown";
  const rateLimitKey = "${slug}" + ":create:" + ip;
  if (!checkRateLimit(rateLimitKey)) {
    return NextResponse.json({ error: "Rate limited" }, { status: 429 });
  }

${csrfCheck}

  const body = await request.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const item = await prisma.${prismaAccessor}.create({
    data: { ...parsed.data, userId },
  });

  return NextResponse.json(item, { status: 201 });
}
`;

  // --- GetById + Patch + Delete route ---
  const byIdContent = `import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
${authImport}
${rateLimitHelper}

${zodSchemaUpdate}

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, props: RouteParams) {
  const { id } = await props.params;
${authGuard}

  const ip = request.headers.get("x-forwarded-for") || "unknown";
  const rateLimitKey = "${slug}" + ":get:" + ip;
  if (!checkRateLimit(rateLimitKey)) {
    return NextResponse.json({ error: "Rate limited" }, { status: 429 });
  }

  const item = await prisma.${prismaAccessor}.findFirst({
    where: { id, userId },
  });

  if (!item) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json(item);
}

export async function PATCH(request: Request, props: RouteParams) {
  const { id } = await props.params;
${authGuard}

  const ip = request.headers.get("x-forwarded-for") || "unknown";
  const rateLimitKey = "${slug}" + ":update:" + ip;
  if (!checkRateLimit(rateLimitKey)) {
    return NextResponse.json({ error: "Rate limited" }, { status: 429 });
  }

${csrfCheck}

  const body = await request.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const existing = await prisma.${prismaAccessor}.findFirst({
    where: { id, userId },
  });

  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const updated = await prisma.${prismaAccessor}.update({
    where: { id },
    data: parsed.data,
  });

  return NextResponse.json(updated);
}

export async function DELETE(request: Request, props: RouteParams) {
  const { id } = await props.params;
${authGuard}

  const ip = request.headers.get("x-forwarded-for") || "unknown";
  const rateLimitKey = "${slug}" + ":delete:" + ip;
  if (!checkRateLimit(rateLimitKey)) {
    return NextResponse.json({ error: "Rate limited" }, { status: 429 });
  }

${csrfCheck}

  const existing = await prisma.${prismaAccessor}.findFirst({
    where: { id, userId },
  });

  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.${prismaAccessor}.delete({ where: { id } });

  return NextResponse.json({ success: true });
}
`;

  return [
    {
      relativePath: `src/app/api/${slug}/route.ts`,
      content: listCreateContent,
      source: 'ai-domain',
    },
    {
      relativePath: `src/app/api/${slug}/[id]/route.ts`,
      content: byIdContent,
      source: 'ai-domain',
    },
  ];
}
