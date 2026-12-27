# @repo/showcase-generator

Writes the generated modules of the Expo component gallery from its example folders and the kit's TypeScript: feature
index, lazy example modules, code coloured with One Dark Pro at generate time, overview and docs, and the API reference.

The app owns its layout and catalog and passes them in (`apps/mobile/scripts/showcase.ts`):

```bash
pnpm --filter @repo/mobile showcase          # write
pnpm --filter @repo/mobile showcase --check  # fail when out of date
```
