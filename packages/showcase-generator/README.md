# @repo/showcase-generator

Writes the generated modules of a component showcase from its example folders and the kit's TypeScript: feature index,
lazy example modules, overview and docs, and the API reference. For an app that cannot run a highlighter (`highlight`),
each source is also coloured with One Dark Pro at generate time.

The app owns its layout and catalog and passes them in (`apps/mobile/scripts/showcase.ts`, `apps/admin/scripts/showcase.ts`):

```bash
pnpm --filter @repo/mobile showcase          # write
pnpm --filter @repo/mobile showcase --check  # fail when out of date
pnpm --filter @repo/admin showcase           # write
pnpm --filter @repo/admin showcase --check
```
