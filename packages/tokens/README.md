# @repo/tokens

The one source of the design tokens for every platform: colours (palette primitives and semantic roles per
theme), radii, type sizes, z-index layers, easing curves and the Tailwind `@theme` mapping, written as typed
TypeScript data and validated by Zod. A generator turns them into committed CSS and icons.

| Task           | Command                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------- |
| Change a token | Edit `src/`, run `pnpm --filter @repo/tokens generate`, commit `generated/` and the app copies |
| Test           | `pnpm --filter @repo/tokens test`                                                              |

Never edit `generated/` or an app's copy of an icon by hand: a test fails while either differs from the source.

| Consumer                              | Import                                                                      |
| ------------------------------------- | --------------------------------------------------------------------------- |
| Web, admin, docs                      | `@repo/ui/theme.css` (tokens, fonts, base rules and theme variants)         |
| Mobile                                | `@repo/tokens/mobile.css` in `apps/mobile/src/global.css`                   |
| A surface with its own semantic names | `@repo/tokens/palette.css` (primitives only)                                |
| JavaScript that needs a value         | `resolveColorToken(TOKEN_SOURCE, "dark", "background")` from `@repo/tokens` |

Themes: `light` (no class), `.dark` and `.nord` on the web; mobile adds `current-dark`, `harbour` and `mocha`,
which `apps/mobile/metro.config.js` lists as `extraThemes`. `.admin-app` on admin's body applies its own dark
theme.
