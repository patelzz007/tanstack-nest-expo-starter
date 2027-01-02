import { reviewQueuePreset, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";

/** An application, with the lines it covers. */
interface Application {
  readonly id: string;
  readonly name: string;
  readonly credit: number;
  readonly children?: readonly Application[];
}

const applications: readonly Application[] = [
  { id: "a", name: "Kedai Maju", credit: 8, children: [{ id: "a1", name: "Door A1", credit: 4 }] },
  { id: "b", name: "Syarikat Jaya", credit: 2 },
];
const columns: readonly DataTableColumnDef<Application>[] = [
  { accessorKey: "name", header: "Applicant", size: 160 },
  { accessorKey: "credit", header: "Credit", size: 80 },
];
/** An application's id. */
const idOf = (application: Application): string => application.id;
/** An application's lines. */
const childrenOf = (application: Application): readonly Application[] | undefined => application.children;
/** The ids of the features in a list. */
const idsOf = (features: readonly { readonly id: string }[]): readonly string[] => features.map((feature) => feature.id);

describe("reviewQueuePreset", () => {
  it("is the records preset with tree rows, and a side sheet when given", () => {
    expect(idsOf(reviewQueuePreset())).toEqual([
      "mobileCards",
      "globalSearch",
      "sorting",
      "pagination",
      "columnVisibility",
      "columnOrdering",
      "columnSizing",
      "rowSelection",
      "density",
      "keyboardNavigation",
      "expanding",
    ]);
    expect(
      idsOf(
        reviewQueuePreset({
          expanding: false,
          sideSheet: { render: () => "Sheet" },
          mobileCards: false,
          density: false,
          columnOrdering: false,
        }),
      ),
    ).toEqual([
      "globalSearch",
      "sorting",
      "pagination",
      "columnVisibility",
      "columnSizing",
      "rowSelection",
      "keyboardNavigation",
      "sideSheet",
    ]);
  });

  it("renders a tree of records that opens a row's children and passes axe", async () => {
    const { container } = render(
      <ServedDataTable
        rows={applications}
        columns={columns}
        getRowId={idOf}
        getSubRows={childrenOf}
        aria-label="Applications"
        features={reviewQueuePreset({ mobileCards: false })}
      />,
    );
    expect(screen.getByRole("treegrid", { name: "Applications" })).toBeTruthy();
    expect(screen.getByRole("searchbox")).toBeTruthy();
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
