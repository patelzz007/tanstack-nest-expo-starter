# 24 — Golden Reference Implementations

AI agents and juniors pattern-match on concrete code far more reliably than on prose. **Copy an existing, verified feature in the repository first.** The snippets below show the shape of a contract and a feature; they are illustrative (helpers such as `defineListQuery` are not library APIs), and where they disagree with verified live code, the live code wins.

Which style a new use case uses (application service or command) is the tree in `../01-architecture-and-domain-modeling/23-quick-reference-decision-trees.md`.

---

## 1. Shared contract (`packages/contracts/src/contexts/products/schemas/product.ts`)

```ts
import { z } from 'zod';

export const ProductIdSchema = z.uuid().brand<'ProductId'>();
export type ProductId = z.infer<typeof ProductIdSchema>;

export const ProductStatusSchema = z.enum(['draft', 'published', 'archived']);
export type ProductStatus = z.infer<typeof ProductStatusSchema>;

export const PRODUCT_NAME_MAX_LENGTH = 120;
export const PRODUCT_PRICE_MAX = 1_000_000;

// A RESPONSE schema: open (no `.strict()`) — the API strips unknown keys with it and clients
// ignore fields added later . Epoch-ms numbers, never Date / bigint.
export const ProductSchema = z.object({
  id: ProductIdSchema,
  tenantId: z.uuid(),
  name: z.string().min(1, 'Name is required').max(PRODUCT_NAME_MAX_LENGTH),
  price: z.number().int().positive().max(PRODUCT_PRICE_MAX),
  status: ProductStatusSchema,
  createdAtEpochMs: z.number().int().positive(),
});
export type Product = z.infer<typeof ProductSchema>;

// A REQUEST schema derived from it: strict again — unknown keys are a caller bug.
export const CreateProductSchema = ProductSchema.pick({ name: true, price: true }).strict();
export type CreateProductDto = z.infer<typeof CreateProductSchema>;

// The ONE list grammar: page/limit/cursor, sort=-createdAt,name,
// filter[field][op]=value, search — whitelists declared once, here.
export const productListQuery = defineListQuery({
  sortable: ['createdAt', 'price', 'name'],
  defaultSort: [{ field: 'createdAt', direction: 'desc' }],
  filter: {
    status: listFilter.enumeration(ProductStatusSchema, { eq: true, in: true }),
    price: listFilter.number({ gte: true, lte: true }),
  },
  params: { search: ListSearchSchema },
});
export const ProductListQuerySchema = productListQuery.schema;
export type ProductListQuery = z.infer<typeof ProductListQuerySchema>;
export type ProductListSortField = (typeof productListQuery.sortable)[number];

// The route contract: method + path + input + RESPONSE, shared by the API and the typed client.
export const productContract = {
  list: defineContract({ method: 'GET', path: apiRoutes.products.list, input: ProductListQuerySchema, response: paginatedResponse(ProductSchema) }),
  publish: defineContract({ method: 'POST', path: apiRoutes.products.publish, input: z.object({ id: ProductIdSchema }).strict(), response: singleResponse(ProductSchema) }),
};
```

Why it looks like this: branded ID (no mixing IDs), named constants (no magic numbers), `.max()` bounds (server-enforced), allowlisted sort fields and per-field filter operators, bounded `limit`, an open response schema next to strict request schemas, and one contract leaf per route feeding API validation, API response enforcement, the typed client, Swagger and any exported OpenAPI document.

---

## 2. Prisma model (`packages/database`)

```prisma
model Product {
  // id, timestamps, actor and soft-delete fields omitted

  tenantId String
  name           String
  price     Int
  status         ProductStatus @default(DRAFT)
  version        Int          @default(0)

  @@index([tenantId, isDeleted, status, createdAt])
}

enum ProductStatus {
  DRAFT
  PUBLISHED
  ARCHIVED
}
```

`id` (UUID v7), `createdAt`/`updatedAt` (epoch ms), `createdBy`/`updatedBy` and the soft-delete fields belong to every model (`rules/08`, "The schema and the base model"). Plus, in the same PR: the migration and a deterministic `seed.ts` entry with fixed IDs. `version` supports optimistic locking. The composite index matches the list query's filter + sort.

---

## 3. Domain policy

```ts
export type PublishDecision =
  | { allowed: true }
  | { allowed: false; reason: 'already_published' | 'archived' | 'missing_name' };

export class ProductPublishPolicy {
  public canPublish(product: Product): PublishDecision {
    if (product.status === 'published') return { allowed: false, reason: 'already_published' };
    if (product.status === 'archived') return { allowed: false, reason: 'archived' };
    if (product.name.trim().length === 0) return { allowed: false, reason: 'missing_name' };
    return { allowed: true };
  }
}
```

Test file (mandatory, even though this is "just a few ifs"):

```ts
describe('ProductPublishPolicy', () => {
  const policy = new ProductPublishPolicy();
  it('allows publishing a draft product', () => {
    expect(policy.canPublish(buildProduct({ status: 'draft' }))).toEqual({ allowed: true });
  });
  it('rejects an already published product', () => {
    expect(policy.canPublish(buildProduct({ status: 'published' }))).toEqual({ allowed: false, reason: 'already_published' });
  });
  it('rejects an archived product', () => {
    expect(policy.canPublish(buildProduct({ status: 'archived' }))).toEqual({ allowed: false, reason: 'archived' });
  });
  it('rejects a product whose name is only whitespace', () => {
    expect(policy.canPublish(buildProduct({ name: '   ' }))).toEqual({ allowed: false, reason: 'missing_name' });
  });
});
```

---

## 4. Repository (race-safe write, soft-delete aware, no N+1)

```ts
const PRODUCT_SORT_COLUMNS: SortColumns<ProductListSortField, Prisma.ProductOrderByWithRelationInput> = {
  createdAt: (direction) => ({ createdAt: direction }),
  price: (direction) => ({ price: direction }),
  name: (direction) => ({ name: direction }),
};

const PRODUCT_LIST_KEYSET = timestampIdKeyset<PrismaProductRow, Prisma.ProductWhereInput>(
  (row) => ({ at: Number(row.createdAt), id: row.id }),
  ({ at, id }) => ({ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: id } }] }),
);

export class ProductsRepository extends PrismaBaseRepository<Product, ProductId, PrismaProductRow> {
  public constructor(prisma: PrismaService) {
    super(prisma);
  }

  public async findById(id: ProductId, tenantId: string): Promise<Product | null> {
    const row = await this.prisma.product.findFirst({
      where: { id, tenantId, isDeleted: false }, // tenant boundary is visible in the query
    });
    return row ? this.toDomain(row) : null;
  }

  public async list(tenantId: string, query: ProductListQuery): Promise<RepositoryListResult<Product>> {
    const result = await fetchListPage(query, {
      // tenant scope is an argument, never a client filter; every API field maps to ONE explicit column
      where: {
        AND: [
          { tenantId, isDeleted: false },
          ...fieldWhere(toPrismaEqualityFilter(query.filter?.status), (status) => ({ status })),
          ...fieldWhere(toPrismaComparableFilter(query.filter?.price), (price) => ({ price })),
          ...(query.search !== undefined ? [{ name: { contains: query.search, mode: 'insensitive' } }] : []),
        ],
      },
      // whitelisted sort → columns, with the `id` tie-breaker appended so pages are stable
      order: buildListOrder(productListQuery.resolveSort(query.sort), { columns: PRODUCT_SORT_COLUMNS, tieBreaker: (direction) => ({ id: direction }) }),
      keyset: PRODUCT_LIST_KEYSET, // createdAt desc, id desc — the default order
      and: (left, right) => ({ AND: [left, right] }),
      count: (where) => this.prisma.product.count({ where }),
      findMany: (args) => this.prisma.product.findMany(args), // take bounded by the schema's limit max (100)
    });
    return mapListResult(result, (row) => this.toDomain(row));
  }

  public async publish(id: ProductId, tenantId: string): Promise<Product> {
    // Atomic conditional update: only succeeds if the product is STILL a draft
    // at the instant this statement runs. Two concurrent publishes cannot both win.
    const result = await this.prisma.product.updateMany({
      where: { id, tenantId, status: 'DRAFT', isDeleted: false },
      data: { status: 'PUBLISHED', version: { increment: 1 } },
    });
    if (result.count === 0) throw new ProductNotPublishableError(id);
    const product = await this.findById(id, tenantId);
    if (!product) throw new ProductNotFoundError(id);
    return product;
  }

  public async softDelete(id: ProductId, tenantId: string, deletedBy: string): Promise<void> {
    const result = await this.prisma.product.updateMany({
      where: { id, tenantId, isDeleted: false },
      data: { isDeleted: true, deletedAt: new Date(), deletedBy },
    });
    if (result.count === 0) throw new ProductNotFoundError(id);
  }

  public async save(entity: Product): Promise<Product> { /* ... */ }
  public async delete(id: ProductId): Promise<void> { /* hard delete intentionally unsupported */ throw new HardDeleteForbiddenError('Product'); }
  protected toDomain(row: PrismaProductRow): Product { return ProductSchema.parse(mapRow(row)); }
}
```

---

## 5. Application service (uses outbox, not direct publish)

```ts
export class PublishProductService {
  public constructor(
    private readonly products: ProductsRepository,
    private readonly policy: ProductPublishPolicy,
    private readonly outbox: OutboxWriter,
    private readonly prisma: PrismaService,
  ) {}

  public async execute(id: ProductId, user: AuthUser): Promise<Product> {
    const product = await this.products.findById(id, user.tenantId);
    if (!product) throw new ProductNotFoundError(id);

    const decision = this.policy.canPublish(product);
    if (!decision.allowed) throw new ProductNotEligibleError(decision.reason);

    return this.prisma.$transaction(async (tx) => {
      const published = await this.products.publish(id, user.tenantId);
      await this.outbox.write(tx, { type: 'product.published.v1', payload: { productId: id, tenantId: user.tenantId } });
      return published; // no Kafka call inside the transaction
    });
  }
}
```

---

## 6. Controller (thin, fully mapped authorization)

```ts
@ApiController('/products') // served at /api/v1/products, /api/v2/products, …
@ApiTags('products')
export class ProductsController {
  public constructor(private readonly publishProduct: PublishProductService, private readonly listProducts: ListProductsService) {}

  @Get()
  @UseGuards(AuthGuard, PermissionGuard(Permission.PRODUCT_READ))
  @ZodPaginatedResponse(ProductSchema, { description: 'One page of products' })
  public async list(
    @ZodListQuery(ProductListQuerySchema) query: ProductListQuery,
    @CurrentUser() user: AuthUser,
  ): Promise<PaginatedServiceResult<Product>> {
    return this.listProducts.execute(query, user);
  }

  @Post(':id/publish')
  @UseGuards(AuthGuard, PermissionGuard(Permission.PRODUCT_PUBLISH), OwnershipGuard('product', 'tenant'))
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ZodResponse(ProductSchema, { description: 'The published product' })
  public async publish(
    @ZodParam('id', ProductIdSchema) id: ProductId,
    @CurrentUser() user: AuthUser,
  ): Promise<Product> {
    return this.publishProduct.execute(id, user);
  }
}
```

The audit-log interceptor is global, so nothing here can forget it. Every input decorator validates and documents its schema; the ONE response decorator per handler (same schema as the contract leaf) documents the success + `4XX`/`5XX` responses, sets the status, makes the global `ResponseInterceptor` strip and enforce the result, and refuses to compile if the service hands back anything that is not a `Product` (e.g. a Prisma row with `bigint` columns). No `@ApiOkResponse`, no `@HttpCode`, no hand-written DTO class.

---

## 7. Web: smart page + dumb table + client boundary

```tsx
// apps/web/src/app/products/page.tsx  (SMART, server component)
export default async function ProductsPage({ searchParams }: { searchParams: Record<string, string> }): Promise<JSX.Element> {
  const query = ProductListQuerySchema.parse(searchParams);
  const { rows, total } = await getProducts(query); // response re-validated with the shared schema inside
  const tableRows = rows.map(toProductRow);
  return <ProductsTable rows={tableRows} total={total} page={query.page} pageSize={query.pageSize} statusConfig={PRODUCT_STATUS_CONFIG} />;
}
```

```tsx
// packages/ui/src/components/data-table.tsx  (DUMB, generic, memoized, forwardRef where it wraps a DOM primitive)
// The ONE table for records. Three required props, then one options object per job.
interface DataTableProps<TData> {
  data: readonly TData[];
  columns: DataTableColumns<TData>;
  getRowId: (row: TData) => string;   // rows are named by id, never by position
  status?: DataTableStatus;           // { loading, error, onRetry }
  emptyState?: DataTableEmptyState;   // copy comes from the caller — nothing hardcoded
  onRowClick?: (row: TData) => void;
  // …search, filters, sorting, paging, source, rowActions, selection, exporting, columnControls, editing, layout
}
export function DataTable<TData>(props: DataTableProps<TData>): JSX.Element { /* renders skeleton / error / empty / rows */ }
```

```ts
// apps/web/.../product-status-config.ts — domain knowledge lives in the FEATURE, not the primitive
export const PRODUCT_STATUS_CONFIG: Record<ProductStatus, { label: string; variant: BadgeVariant }> = {
  draft: { label: 'Draft', variant: 'secondary' },
  published: { label: 'Published', variant: 'default' },
  archived: { label: 'Archived', variant: 'outline' },
};
```

---

## 8. Web form (same schema as the API)

```tsx
export function CreateProductForm({ onSubmit }: { onSubmit: (dto: CreateProductDto) => Promise<void> }): JSX.Element {
  const form = useForm({
    defaultValues: { name: '', price: 1 } satisfies CreateProductDto,
    validators: { onChange: CreateProductSchema },
    onSubmit: async ({ value }): Promise<void> => onSubmit(CreateProductSchema.parse(value)),
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); void form.handleSubmit(); }}>
      <form.Field name="name">
        {(field) => (
          <TextField label="Name" value={field.state.value} onChange={(e) => field.handleChange(e.target.value)}
            onBlur={field.handleBlur} error={field.state.meta.errors[0]} />
        )}
      </form.Field>
      {/* ... */}
    </form>
  );
}
```

The backend independently re-validates `CreateProductSchema` — the client check is UX, the server check is security.

---

## 9. Reference test set for an endpoint

```ts
describe('POST /products/:id/publish', () => {
  it('publishes a draft product for an authorized user in the same tenant', ...);
  it('returns 403 for a user without PRODUCT.PUBLISH', ...);
  it('returns 404/403 for a product in a different tenant (tenant isolation)', ...);
  it('returns 401 when unauthenticated', ...);
  it('returns 409 when the product is already published', ...);
  it('publishes exactly once when two requests race (concurrency)', ...);
  it('writes an outbox row in the same transaction', ...);
  it('writes an audit log entry, including on denied requests', ...);
  it('rejects a malformed id with 400', ...);
});
```

If your endpoint's test list is shorter than this, ask what you skipped.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **golden reference implementations**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
