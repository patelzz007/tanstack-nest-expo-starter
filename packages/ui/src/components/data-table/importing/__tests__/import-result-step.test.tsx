import type { MappingIssue } from "@repo/ui-kit-logic";
import { DEFAULT_IMPORTING_LABELS } from "@repo/ui/internal/data-grid/features/importing/importing-labels";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { ImportErrorList, ImportResultSummary } from "../import-result-step";

const labels = DEFAULT_IMPORTING_LABELS;

describe("ImportResultSummary", () => {
  it("says why a run could not start: the columns no longer fit, or the list cannot save all or nothing", () => {
    const issue = {
      code: "required-unmapped",
      fieldId: "title",
      message: '"Title" is required, but no column fills it.',
    } satisfies MappingIssue;
    const { rerender } = render(
      <ImportResultSummary result={{ kind: "invalid-mapping", issues: [issue, issue] }} labels={labels} />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("The columns do not fit the fields");
    expect(screen.getByRole("alert")).toHaveTextContent(`${issue.message} ${issue.message}`);
    rerender(<ImportResultSummary result={{ kind: "atomic-unsupported" }} labels={labels} />);
    expect(screen.getByRole("alert")).toHaveTextContent("This list cannot save all or nothing.");
  });

  it("counts the rows not imported, not their problems, and is calm when everything was", () => {
    const errors = [
      { sourceRow: 3, fieldId: "title", code: "required", message: "Required" },
      { sourceRow: 3, fieldId: "done", code: "type", message: "Not yes or no" },
    ];
    const { rerender } = render(
      <ImportResultSummary result={{ kind: "committed", mode: "partial", committed: 4, errors }} labels={labels} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("1 row was not imported.");
    rerender(<ImportResultSummary result={{ kind: "committed", mode: "partial", committed: 4, errors: [] }} labels={labels} />);
    expect(screen.getByRole("status")).toHaveTextContent("Imported 4 records.");
  });
});

describe("ImportErrorList", () => {
  it("names the row, and the field by its label when there is one", () => {
    render(
      <ImportErrorList
        errors={[
          { sourceRow: 2, fieldId: null, code: "duplicate-key", message: "Repeats row 1" },
          { sourceRow: 4, fieldId: "title", code: "required", message: "Required" },
          { sourceRow: 5, fieldId: "owner", code: "required", message: "Required" },
        ]}
        fields={[{ id: "title", label: "Title", type: "text" }]}
        labels={labels}
      />,
    );
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Row 2: Repeats row 1",
      "Row 4, Title: Required",
      "Row 5, owner: Required",
    ]);
  });
});
