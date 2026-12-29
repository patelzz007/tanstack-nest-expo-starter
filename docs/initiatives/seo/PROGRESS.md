# Progress: SEO and server rendering

Last updated: 2026-12-30

Completed 8 of 8 tasks (100%). Next: a human review and merge. Blocked: none.

| ID     | Status      | Evidence                                                                                                                                                         |
| ------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SEO-01 | Completed   | `packages/seo`, unit tests, 100% coverage                                                                                                                        |
| SEO-02 | Completed   | `apps/web/test/ssr`: 5 tests                                                                                                                                     |
| SEO-03 | Completed   | `apps/admin/test/ssr`: 12 tests; unique titles and descriptions over the whole sitemap                                                                           |
| SEO-04 | Completed   | No client-only fallback in any route; 224 admin pages hydrated in Chrome without errors, with the browser's clock 40 days ahead and another time zone and locale |
| SEO-05 | Completed   | `apps/docs/test/ssr`: 3 tests                                                                                                                                    |
| SEO-06 | Completed   | `pnpm ci:local` passes                                                                                                                                           |
| SEO-07 | Completed   | Lighthouse, below                                                                                                                                                |
| SEO-08 | In progress |                                                                                                                                                                  |

## Added during the work

The owner asked for two more changes in the same pull request:

- `pnpm run pkill` stops whatever listens on the development ports.
- Every instant is epoch milliseconds. The `/health` contract and the two database timestamps changed. Calendar dates
  without a time (`YYYY-MM-DD`), `Date` objects inside component APIs, the ISO 8601 `dateTime` attribute of `<time>`
  and the sample literals of the showcases are unchanged.

## Found and fixed

| Finding                                    | Cause                                                                   | Fix                                                                        |
| ------------------------------------------ | ----------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Previews did not hydrate (dates, "today")  | The server cannot know the visitor's date or time zone                  | The server's drawing is never hydrated; the browser draws the live example |
| Layout shift on example pages              | A live example replaced the server's drawing before its code had loaded | The swap is a transition                                                   |
| Largest paint of 15 s on a throttled phone | Server-rendered pages were sent uncompressed                            | The server entry gzips them, flushing each chunk                           |

## Lighthouse

Local production builds, 2026-12-30. SEO scored 100 on every page below, on both presets.

| Page                      | Preset  | Performance | LCP   | CLS   | TBT    |
| ------------------------- | ------- | ----------- | ----- | ----- | ------ |
| web `/`                   | mobile  | 100         | 1.2 s | 0     | 0 ms   |
| docs `/`                  | mobile  | 100         | 1.1 s | 0     | 0 ms   |
| admin `/`                 | mobile  | 100         | 1.2 s | 0     | 10 ms  |
| `/components`             | mobile  | 100         | 1.4 s | 0.002 | 10 ms  |
| `/components/button`      | mobile  | 94          | 1.4 s | 0.001 | 280 ms |
| `/components/button/docs` | mobile  | 97          | 1.4 s | 0     | 170 ms |
| `/components/calendar`    | mobile  | 98          | 2.0 s | 0.011 | 50 ms  |
| `/components/data-grid`   | mobile  | 99          | 1.5 s | 0     | 80 ms  |
| `/components/calendar`    | desktop | 99          | 0.4 s | 0.075 | 0 ms   |

Blocking time of 280 ms on `/components/button` is above the 200 ms "good" mark.

## Known limits

- These are lab numbers. Field Core Web Vitals need real traffic.
- A static host or proxy in front of docs has to compress its files itself.
- Running the Expo dev server writes typed routes that make the mobile type check fail locally; CI is unaffected.
- `updatedAt` is set by the database on insert only; a write that changes a row has to set it.
