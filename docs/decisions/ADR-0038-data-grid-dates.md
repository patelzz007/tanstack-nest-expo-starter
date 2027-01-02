# ADR-0038: Dates are epoch ms, shown in the viewer's time zone

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 9
- **Decided by:** Owner (Phase 0 answer 2: "Say I update something at 1:00am 1st Jan 2027 in KL, but it's 1pm 31st Dec
  2026 in USA, people from KL and USA should view it based on their current timezone". This replaces the "UTC" reading
  of answer 52, whose "every date is an epoch value in code" stands). The project profile: every instant is epoch
  milliseconds. Agent: the server-render design below (the cookie, the fallback zone, the update after mount); the
  owner did not choose it separately.
- **Related:** [ADR-0034](ADR-0034-data-grid-ports.md), [ADR-0040](ADR-0040-data-grid-decimal-and-money.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [owner's Phase 0 answers](../initiatives/data-grid/OWNER-ANSWERS-PHASE0.md); the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md), defect D14

## Context

The repository keeps every instant as epoch milliseconds and turns it into text only when it is shown, through
formatters that take an explicit `DisplayRegion`: a locale and an IANA zone
(`packages/ui/src/lib/format/date-time.ts:1-23`). The server and the browser then write the same text, so React reports
no hydration mismatch. The default region is `PLATFORM_DISPLAY_REGION`, Malaysian English in `Asia/Kuala_Lumpur`
(`packages/ui-kit-logic/src/time/display-region.ts:13`). Calendar dates are `LocalDate` (`YYYY-MM-DD`,
`packages/ui-kit-logic/src/time/local-date.ts`).

The grid's date-range filter uses the host's zone (`packages/ui-kit-logic/src/table/filters.ts:58-62`), so the server
and the browser can disagree on where a day starts.

The owner wants each viewer to see an instant in their own zone. The server cannot know that zone on a first visit:
the browser does not send it. Admin's `TimeAgo` already solves a smaller case: UTC on the server and in the first
client render, the viewer's zone after hydration
(`apps/admin/src/features/todos/components/time-ago.tsx:9-13`).

## Options

| Option                                                                                 | For                                                                 | Against                                                           |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Always UTC in the grid (the first reading of answer 52)                                | The same text everywhere                                            | Not the viewer's time; the owner refused it                       |
| The consumer passes one region for the app (Kuala Lumpur today)                        | One rule across the app                                             | A viewer in another zone sees Kuala Lumpur time                   |
| The viewer's zone, rendered in the browser only                                        | Always right                                                        | Empty date cells in the server's HTML, and a shift on every visit |
| **The viewer's zone; a cookie for the server; a fixed fallback zone on a first visit** | The viewer's time from the second request on; no hydration mismatch | A first visit shows the fallback zone until mount                 |

## Decision

**Instants are epoch ms everywhere in code**: data, state, queries, URLs, contracts and exports. **A date-only value is
a `LocalDate`** (`YYYY-MM-DD`) and never shifts with a zone.

**Instants are shown in the viewer's own zone.** A renderer takes a `timeZone`; the consumer passes the viewer's zone.
Date filters compute a day's start and end in the same zone, so the server never guesses one (the contract in
`packages/contracts/src/grid.ts` sends `gte` the day's start and `lt` the next day's).

**Server rendering without a hydration mismatch:**

1. After mount, the browser writes the zone it resolves (`Intl.DateTimeFormat().resolvedOptions().timeZone`) to a `tz`
   cookie. Each app's server reads the cookie, validates it as an IANA zone through `ui-kit-logic`, and renders in that
   zone. Every later request renders the viewer's time on the server.
2. A request with no cookie (a first visit) renders in a fixed fallback zone, UTC, and sends that zone with the page.
   The first client render uses the **same** zone, from the props, so the markup matches.
3. After mount, the `GridTimeZoneSource` port reports the runtime zone. If it differs, the grid renders the dates again
   in one update, and the cookie is written.
4. A date cell is a `<time dateTime="…">` with the ISO 8601 instant, so the instant stays machine-readable whatever
   zone the text is in.

**`packages/ui` reads no cookie and no router.** The app's server passes the zone in. The browser's zone comes through
the `GridTimeZoneSource` port, whose web adapter is in `packages/ui`. The app owns the cookie, reading and writing.

The formatting work owns the formatter; this record owns the rule. How each export format writes an instant follows
the rule and is settled with the export work.

**Follow-up:** the rest of the apps keep `PLATFORM_DISPLAY_REGION` until the owner asks for viewer zones across the
apps. Until then, a grid can show a different clock time from the page around it.

## As built (format track, 2027-01-01)

The formatting work refined the server-render steps above. The rule is the viewer's zone. The server renders the
platform zone, and the client renders again after hydration.

- `resolveDisplayRegion({ locale, timeZone?, viewerTimeZone })` picks the zone and says where it came from:
  1. the consumer's `timeZone` (a profile, or a `tz` cookie the app read), if the runtime knows the zone;
  2. else the viewer's zone, read from Phase 1's `GridTimeZoneSource`;
  3. else `PLATFORM_DISPLAY_REGION.timeZone` (`Asia/Kuala_Lumpur`).

  The fallback is the platform zone, not UTC, so the grid's text matches the rest of the app.

- **The domain takes the zone as a value, never the port.** `createRuntimeGridTimeZoneSource` reads `Intl`;
  `createFixedGridTimeZoneSource` serves tests and pinned zones.
- **The web hook** (`useViewerDisplayRegion`) reads the runtime source through `useSyncExternalStore`, with `null` as
  the server snapshot.
  - The server and the hydrating client both write the platform zone, so there is no mismatch and no
    `suppressHydrationWarning`.
  - The client then renders again in the viewer's zone.
- **A relative time** shows the absolute time until the client's clock exists.
- The format context extends `DisplayRegion`, so `PLATFORM_DISPLAY_REGION` stays the one platform default.

Still to do (Phase 9.3): the apps' `tz` cookie, which lets a returning viewer get their own zone on the server too. The
query track's browser adapter must reuse `createRuntimeGridTimeZoneSource`, so one adapter remains.

## Consequences

- **Good:** each viewer sees their own time, from the second request on even in the server's HTML.
- **Good:** the server and the first client render always agree.
- **Bad:** a first visit shows UTC until mount, then the viewer's zone, in one update.
- **Bad:** a viewer who travels sees the old zone on the first page after the move, until mount writes the new one.
- **Bad:** grids and the rest of the app can show different clock times for the same instant until the follow-up.

## Look at this again when

- The owner asks for viewer zones across the apps: move this rule out of the grid.
- Signed-in people get a saved zone after #41: prefer it to the cookie.
