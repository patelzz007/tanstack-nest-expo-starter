import { formatDataTableLabel } from "@repo/ui-kit-logic";
import { Pager, type PagerProps } from "@repo/ui/internal/data-table/pager";
import { DEFAULT_DATA_TABLE_LABELS, DEFAULT_TABLE_ENGINE_LABELS } from "@repo/ui/lib/table/labels";
// DataTable's pager on its own: the count, first / previous / next / last, numbered pages with an ellipsis that jumps,
// a press on the current page that does nothing, the refreshing spinner, and a single page with no page buttons.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Mock } from "vite-plus/test";

const LABELS = DEFAULT_DATA_TABLE_LABELS;
const ENGINE_LABELS = DEFAULT_TABLE_ENGINE_LABELS;
const PAGE_SIZE = 10;
const MANY_ROWS = 200;

afterEach((): void => {
  cleanup();
});

interface PagerSpies {
  readonly onPageChange: Mock<(pageIndex: number) => void>;
  readonly onPageSizeChange: Mock<(pageSize: number) => void>;
}

function renderPager(overrides: Partial<PagerProps> = {}): PagerSpies {
  const onPageChange = vi.fn<(pageIndex: number) => void>();
  const onPageSizeChange = vi.fn<(pageSize: number) => void>();
  render(
    <Pager
      pageIndex={9}
      pageSize={PAGE_SIZE}
      totalCount={MANY_ROWS}
      pageSizeOptions={[PAGE_SIZE, 25]}
      isRefreshing={false}
      labels={LABELS}
      engineLabels={ENGINE_LABELS}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
      {...overrides}
    />,
    {},
  );
  return { onPageChange, onPageSizeChange };
}

function pageButton(page: number): HTMLElement {
  return screen.getByRole("button", { name: formatDataTableLabel(LABELS.goToPageAriaLabel, { page }) });
}

describe("Pager", () => {
  it("moves to the first, previous, next and last pages, and to a numbered page", (): void => {
    const { onPageChange } = renderPager();
    fireEvent.click(screen.getByRole("button", { name: LABELS.firstPageAriaLabel }));
    fireEvent.click(screen.getByRole("button", { name: LABELS.previousPageAriaLabel }));
    fireEvent.click(screen.getByRole("button", { name: LABELS.nextPageAriaLabel }));
    fireEvent.click(screen.getByRole("button", { name: LABELS.lastPageAriaLabel }));
    fireEvent.click(pageButton(9));
    expect(onPageChange.mock.calls).toEqual([[0], [8], [10], [19], [8]]);
  });

  it("does nothing for a press on the current page, and jumps from an ellipsis", (): void => {
    const { onPageChange } = renderPager();
    const current = pageButton(10);
    expect(current.getAttribute("aria-current")).toBe("page");
    fireEvent.click(current);
    expect(onPageChange).not.toHaveBeenCalled();
    const ellipses = screen.getAllByText(ENGINE_LABELS.paginationEllipsis);
    expect(ellipses.length).toBe(2);
    for (const ellipsis of ellipses) {
      fireEvent.click(ellipsis);
    }
    expect(onPageChange).toHaveBeenCalledTimes(2);
  });

  it("lets the page numbers and the arrows wrap, so that a narrow table never clips them", (): void => {
    renderPager();
    const navigation = screen.getByRole("navigation");
    expect(navigation.className).toContain("flex-wrap");
    expect(pageButton(10).parentElement?.className).toContain("flex-wrap");
  });

  it("changes the page size from the select", (): void => {
    const { onPageSizeChange } = renderPager();
    act((): void => {
      fireEvent.click(screen.getByRole("combobox"));
    });
    const option = screen.getByRole("option", { name: "25" });
    act((): void => {
      fireEvent.pointerDown(option, { pointerType: "mouse" });
      fireEvent.click(option);
    });
    expect(onPageSizeChange).toHaveBeenCalledWith(25);
  });

  it("spins while refreshing, and hides the page buttons for a single page", (): void => {
    renderPager({ isRefreshing: true, pageIndex: 0, totalCount: 3 });
    expect(document.querySelector('[data-slot="data-table-pager"] .motion-safe\\:animate-spin')).not.toBeNull();
    expect(screen.queryByRole("button", { name: formatDataTableLabel(LABELS.goToPageAriaLabel, { page: 1 }) })).toBeNull();
    expect(screen.getByRole("button", { name: LABELS.nextPageAriaLabel }).hasAttribute("disabled")).toBe(true);
  });
});
