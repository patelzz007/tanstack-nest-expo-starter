// The grid's port types an app names through this package (#51) are the kit's own, so a port the adapters build fits
// the grid, and an app's application layer never imports the kit's logic.

import type { GridQuery, Todo } from "@repo/contracts";
import type * as Kit from "@repo/ui-kit-logic";
import { describe, expectTypeOf, it } from "vite-plus/test";

import type * as Query from "../index.js";

describe("the grid's port types from @repo/query", () => {
  it("are the kit's types", () => {
    expectTypeOf<Query.GridQueryPort<Todo>>().toEqualTypeOf<Kit.GridQueryPort<Todo>>();
    expectTypeOf<Query.GridFacetPort>().toEqualTypeOf<Kit.GridFacetPort>();
    expectTypeOf<Query.GridCommandPort<Query.GridBulkActionCommand>>().toEqualTypeOf<
      Kit.GridCommandPort<Kit.GridBulkActionCommand>
    >();
    expectTypeOf<Query.GridCommandPort<Query.GridCellEditCommand>>().toEqualTypeOf<
      Kit.GridCommandPort<Kit.GridCellEditCommand>
    >();
    expectTypeOf<Query.GridCallOptions>().toEqualTypeOf<Kit.GridCallOptions>();
    expectTypeOf<Query.GridRecordTarget>().toEqualTypeOf<Kit.GridRecordTarget>();
    expectTypeOf<Query.ServerExportRequest<GridQuery>>().toEqualTypeOf<Kit.ServerExportRequest<GridQuery>>();
    expectTypeOf<Query.ServerExportResponse<Todo>>().toEqualTypeOf<Kit.ServerExportResponse<Todo>>();
  });
});
