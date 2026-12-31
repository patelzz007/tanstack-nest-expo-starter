# ADR-0008: Cursor pages and numbered pages, side by side

- **Status:** Accepted (cursor pages 2026-12-30; numbered pages added later that day)
- **Decided by:** Owner: cursor pagination, and later that the web table should work like the one in
  `nextjs-admin-dashboard-layout`. That numbered pages follow from the second was the plan's conclusion.
- **Related:** [ADR-0014](ADR-0014-url-state-with-the-router.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20), and "Changes after approval" in the
  [plan](../initiatives/tanstack-query/IMPLEMENTATION-PLAN.md)

## Context

The phone shows a list that grows while scrolling. The web and admin tables have sorting, "page 4 of 9" and a total. One
way of paging does not serve both.

## Options

|                                           | Cursor                             | Numbered page                                     |
| ----------------------------------------- | ---------------------------------- | ------------------------------------------------- |
| Someone adds or deletes an item meanwhile | Nothing is skipped or repeated     | Items move, so one can be skipped or shown twice  |
| Go straight to page 7                     | Not possible                       | Yes                                               |
| Total and number of pages                 | No                                 | Yes                                               |
| Sort by a column                          | No: always in the list's own order | Yes                                               |
| Cost once there is a database             | The same for every page            | Grows with the page number, and a count each time |

Only one of the two was not an option: cursor alone cannot open page 7, and numbers alone repeat items on the phone.

## Decision

A list that needs both accepts either `cursor` or `page`, never together. `page` turns on `sort` and `order` and adds
`total` to the answer. Without `page`, the list is read by cursor. A new list starts with cursor pages only
(`PageQuerySchema`); numbered pages are added when a table needs them (`sortablePageQuery`).

## Consequences

- **Good:** the CSV export of the admin app reads by cursor, so no todo is missed while others are editing.
- **Good:** a page number past the end gives the last page, so an old link still opens.
- **Bad:** two ways to page in one endpoint, with rules about what may be combined. The contract checks them.
- **Bad:** after a change by someone else a numbered page is fetched again, because nobody can tell from one event which
  todo moves onto it.

## Look at this again when

- A database is connected. Sorting by an unindexed column, and counting on each request, may then be too slow.
