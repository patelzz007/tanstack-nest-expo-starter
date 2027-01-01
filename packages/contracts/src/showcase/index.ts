// The row schemas of the admin showcase's datasets (#51), one file per dataset, as the API's
// `/showcase-datasets/:id` serves them, by the catalogue the dataset belongs to. `@repo/contracts/showcase` keeps them
// apart from the app's own contracts.
export * from "./advanced/index.js";
export * from "./examples/index.js";
export * from "./extra/index.js";
export * from "./free/index.js";
