// The row schemas of the phone's showcase datasets (#51), the API's `mobile-*` datasets, one file per group of them.
// `@repo/contracts/showcase/mobile` keeps them apart from the admin's showcase rows: the names say which app reads them.
export * from "./mobile-business.js";
export * from "./mobile-people.js";
export * from "./mobile-records.js";
export * from "./mobile-tables.js";
