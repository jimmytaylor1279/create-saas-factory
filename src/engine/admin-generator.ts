import type { PrismaModelSpec } from './ai-types.js';
import type { GeneratedFile, GeneratorContext } from './types.js';
import { pluralize } from './pluralize.js';

/**
 * Generate an admin data-table page for a single domain model.
 * Output: src/app/(admin)/admin/{slug}/page.tsx
 */
export function generateAdminPage(
  model: PrismaModelSpec,
  ctx: GeneratorContext
): GeneratedFile {
  const slug = model.tableName || pluralize(model.name.toLowerCase());
  const modelName = model.name;
  const prismaAccessor = modelName.charAt(0).toLowerCase() + modelName.slice(1);
  const hasAuth = ctx.enabledModules.includes('auth-nextauth');

  // Pick up to 5 non-relation fields
  const displayFields = model.fields
    .filter((f) => !['Json'].includes(f.type))
    .slice(0, 5);

  const authImport = hasAuth
    ? `import { auth } from "@/lib/auth";`
    : '';

  const authGuard = hasAuth
    ? `  const session = await auth();
  if (!session?.user?.id) {
    return <div className="p-8 text-red-600">Unauthorized</div>;
  }`
    : '';

  const content = `import { prisma } from "@/lib/prisma";
${authImport}

interface PageProps {
  searchParams: Promise<{ page?: string }>;
}

export default async function Admin${modelName}Page({ searchParams }: PageProps) {
${authGuard}

  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const limit = 20;
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.${prismaAccessor}.findMany({
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
    }),
    prisma.${prismaAccessor}.count(),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">${modelName} Management</h1>
      </div>

      {/* Summary stat card */}
      <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-gray-500">Total ${pluralize(modelName)}</p>
        <p className="text-3xl font-bold text-gray-900">{total}</p>
      </div>

      {/* Data table */}
      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase text-gray-500">ID</th>
${displayFields.map((f) => `              <th className="px-6 py-3 text-left text-xs font-medium uppercase text-gray-500">${f.name}</th>`).join('\n')}
              <th className="px-6 py-3 text-left text-xs font-medium uppercase text-gray-500">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {items.map((item: Record<string, unknown>) => (
              <tr key={String(item.id)}>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">{String(item.id).slice(0, 8)}...</td>
${displayFields.map((f) => `                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-900">{String(item.${f.name} ?? "")}</td>`).join('\n')}
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                  {item.createdAt instanceof Date ? item.createdAt.toLocaleDateString() : String(item.createdAt ?? "")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {total > limit && (
        <div className="flex justify-center gap-2">
          {page > 1 && (
            <a
              href={"?page=" + (page - 1)}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50"
            >
              Previous
            </a>
          )}
          <span className="px-4 py-2 text-sm text-gray-600">
            Page {page} of {Math.ceil(total / limit)}
          </span>
          {page * limit < total && (
            <a
              href={"?page=" + (page + 1)}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50"
            >
              Next
            </a>
          )}
        </div>
      )}
    </div>
  );
}
`;

  return {
    relativePath: `src/app/(admin)/admin/${slug}/page.tsx`,
    content,
    source: 'ai-domain',
  };
}

/**
 * Generate admin pages for all domain models.
 */
export function generateAdminPages(
  models: PrismaModelSpec[],
  ctx: GeneratorContext
): GeneratedFile[] {
  return models.map((model) => generateAdminPage(model, ctx));
}
