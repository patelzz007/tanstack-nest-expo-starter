import { DATA_TABLE_CELL_DENSITIES } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { highlightRuns, TextCell } from "@repo/ui/components/data-table-cells/text/text-cell";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";

interface Customer {
  readonly name: string;
  readonly search: string;
}

const CUSTOMER: Customer = { name: "Siti Aminah", search: "amin" };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("highlightRuns", () => {
  it("splits text around every case-insensitive match", () => {
    expect(highlightRuns("Banana", "an")).toEqual([
      { text: "B", match: false, start: 0 },
      { text: "an", match: true, start: 1 },
      { text: "an", match: true, start: 3 },
      { text: "a", match: false, start: 5 },
    ]);
    expect(highlightRuns("ANNA", "anna")).toEqual([{ text: "ANNA", match: true, start: 0 }]);
  });

  it("leaves the text whole for no term, a term too long, or text whose case folding changes its length", () => {
    expect(highlightRuns("Banana", "  ")).toEqual([{ text: "Banana", match: false, start: 0 }]);
    expect(highlightRuns("Banana", "x".repeat(201))).toEqual([{ text: "Banana", match: false, start: 0 }]);
    expect(highlightRuns("İstanbul", "stan")).toEqual([{ text: "İstanbul", match: false, start: 0 }]);
    expect(highlightRuns("", "a")).toEqual([]);
  });
});

describe("TextCell", () => {
  it("truncates to one line with the whole text as its title, or wraps when asked", () => {
    render(
      <>
        <TextCell row={CUSTOMER} value="A long customer note" config={{}} />
        <TextCell row={CUSTOMER} value="Wrapped note" config={{ truncate: false }} />
      </>,
    );
    const truncated = screen.getByText("A long customer note");
    expect(truncated.className).toContain("truncate");
    expect(truncated.getAttribute("title")).toBe("A long customer note");
    expect(screen.getByText("Wrapped note").hasAttribute("title")).toBe(false);
  });

  it("marks the highlighted term, fixed or per row", () => {
    const { container } = render(
      <>
        <TextCell row={CUSTOMER} value="Siti Aminah" config={{ highlight: "siti" }} />
        <TextCell row={CUSTOMER} value="Siti Aminah" config={{ highlight: "x", highlightFor: (row) => row.search }} />
      </>,
    );
    expect([...container.querySelectorAll("mark")].map((mark) => mark.textContent)).toEqual(["Siti", "Amin"]);
  });

  it("copies the text and announces it", async () => {
    const writeText = vi.fn(async (): Promise<void> => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const { container } = render(<TextCell row={CUSTOMER} value="INV-001" config={{ copyable: true }} />);
    expect(await accessibilityViolations(container)).toEqual([]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy INV-001" }));
    });
    expect(writeText).toHaveBeenCalledWith("INV-001");
    expect(screen.getByText("Copied")).toBeDefined();
  });

  it("offers no copy button for empty text", () => {
    render(<TextCell row={CUSTOMER} value="" config={{ copyable: true }} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("names an empty or unreadable value, in the provider's language", () => {
    render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>
        <TextCell row={CUSTOMER} value={null} config={{}} />
        <TextCell row={CUSTOMER} value={42} config={{}} />
      </UiKitLabelsProvider>,
    );
    expect(screen.getByText("Tiada nilai")).toBeDefined();
    expect(screen.getByText("Nilai tidak sah")).toBeDefined();
  });

  it.each(DATA_TABLE_CELL_DENSITIES)("sizes itself at the %s density, right to left too", async (density) => {
    const { container } = render(
      <div dir="rtl">
        <TextCell row={CUSTOMER} value="نص عربي" config={{ copyable: true }} density={density} />
      </div>,
    );
    expect(container.querySelector('[data-slot="cell-text"]')?.className).toContain(
      density === "compact" ? "text-xs" : "text-sm",
    );
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
