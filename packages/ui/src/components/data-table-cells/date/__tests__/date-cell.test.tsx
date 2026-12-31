import { DateCell } from "@repo/ui/components/data-table-cells/date/date-cell";
import { DataTableCellFormatProvider } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { DATA_TABLE_CELL_DENSITIES } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { RELATIVE_CELL_REFRESH_MS } from "@repo/ui/components/data-table-cells/shared/use-cell-clock";
import { act, cleanup, render, screen } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";

import { accessibilityViolations } from "../../../../../test/axe";

/** 1:00 am on 1 January 2027 in Kuala Lumpur, which is 12:00 pm on 31 December 2026 in New York. */
const NEW_YEAR_IN_KL = Date.UTC(2026, 11, 31, 17, 0, 0);
const ROW = { id: "r1" };

/** Makes the runtime report `timeZone` as its own zone, as a viewer's browser would. */
function viewerIn(timeZone: string): void {
  const real = new Intl.DateTimeFormat().resolvedOptions();
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ ...real, timeZone });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("DateCell", () => {
  it("shows the same instant on each viewer's own wall clock", () => {
    viewerIn("America/New_York");
    render(
      <DataTableCellFormatProvider locale="en-MY">
        <DateCell row={ROW} value={NEW_YEAR_IN_KL} config={{ style: "dateTime" }} />
      </DataTableCellFormatProvider>,
    );
    const time = screen.getByText("31 Dec 2026, 12:00");
    expect(time.tagName).toBe("TIME");
    expect(time.getAttribute("dateTime")).toBe("2026-12-31T17:00:00.000Z");
    expect(time.getAttribute("data-time-zone")).toBe("America/New_York");
    expect(time.getAttribute("data-time-zone-source")).toBe("viewer");
    cleanup();
    viewerIn("Asia/Kuala_Lumpur");
    render(
      <DataTableCellFormatProvider locale="en-MY">
        <DateCell row={ROW} value={NEW_YEAR_IN_KL} config={{ style: "dateTime" }} />
      </DataTableCellFormatProvider>,
    );
    expect(screen.getByText("1 Jan 2027, 01:00")).toBeDefined();
  });

  it("uses the consumer's zone when one is named", () => {
    viewerIn("America/New_York");
    render(
      <DataTableCellFormatProvider locale="en-GB" timeZone="Europe/London">
        <DateCell row={ROW} value={NEW_YEAR_IN_KL} config={{ style: "time" }} />
      </DataTableCellFormatProvider>,
    );
    expect(screen.getByText("17:00").getAttribute("data-time-zone-source")).toBe("consumer");
  });

  it("never moves a calendar date to another day", async () => {
    viewerIn("America/New_York");
    const { container } = render(
      <DataTableCellFormatProvider locale="en-MY">
        <DateCell row={ROW} value="2027-01-01" config={{ dateOnly: true, style: "fullDate" }} />
      </DataTableCellFormatProvider>,
    );
    const time = screen.getByText("Friday, 1 January 2027");
    expect(time.getAttribute("dateTime")).toBe("2027-01-01");
    expect(time.hasAttribute("data-time-zone")).toBe(false);
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("writes a relative time once there is a clock, with the absolute time as its title", () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(NEW_YEAR_IN_KL + 5 * 60_000);
    viewerIn("Asia/Kuala_Lumpur");
    render(
      <DataTableCellFormatProvider locale="en-MY">
        <DateCell row={ROW} value={NEW_YEAR_IN_KL} config={{ mode: "relative" }} />
      </DataTableCellFormatProvider>,
    );
    expect(screen.getByText("5 minutes ago").getAttribute("title")).toBe("1 Jan 2027, 01:00");
    act(() => {
      vi.setSystemTime(NEW_YEAR_IN_KL + 9 * 60_000);
      vi.advanceTimersByTime(RELATIVE_CELL_REFRESH_MS);
    });
    expect(screen.getByText("9 minutes ago")).toBeDefined();
  });

  it("names empty and unreadable values", () => {
    render(
      <DataTableCellFormatProvider locale="en-MY">
        <DateCell row={ROW} value={null} config={{}} />
        <DateCell row={ROW} value="soon" config={{}} />
        <DateCell row={ROW} value={9e15} config={{}} />
        <DateCell row={ROW} value="2026-02-30" config={{ dateOnly: true }} />
      </DataTableCellFormatProvider>,
    );
    expect(screen.getByText("No value")).toBeDefined();
    expect(screen.getAllByText("Invalid value")).toHaveLength(3);
  });

  it("ignores a consumer zone the runtime does not know", () => {
    render(
      <DataTableCellFormatProvider locale="en-MY" timeZone="Mars/Olympus_Mons">
        <DateCell row={ROW} value={0} config={{}} />
      </DataTableCellFormatProvider>,
    );
    expect(screen.getByText("1 Jan 1970")).toBeDefined();
  });

  it.each(DATA_TABLE_CELL_DENSITIES)("sizes its text at the %s density, right to left too", (density) => {
    render(
      <div dir="rtl">
        <DateCell row={ROW} value="2026-12-31" config={{ dateOnly: true }} density={density} />
      </div>,
    );
    expect(screen.getByText("31 Dec 2026").className).toContain(density === "compact" ? "text-xs" : "text-sm");
  });
});

describe("DateCell on the server", () => {
  it("renders the platform zone on the server and hydrates without a mismatch, then shows the viewer's zone", () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(NEW_YEAR_IN_KL + 60_000);
    viewerIn("America/New_York");
    const tree = (
      <DataTableCellFormatProvider locale="en-MY">
        <DateCell row={ROW} value={NEW_YEAR_IN_KL} config={{ style: "dateTime" }} />
        <DateCell row={ROW} value={NEW_YEAR_IN_KL} config={{ mode: "relative" }} />
      </DataTableCellFormatProvider>
    );
    const html = renderToString(tree);
    expect(html).toContain("1 Jan 2027, 01:00");
    expect(html).not.toContain("ago");
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const onRecoverableError = vi.fn();
    const consoleError = vi.spyOn(console, "error");
    let root: Root | undefined;
    act(() => {
      root = hydrateRoot(container, tree, { onRecoverableError });
    });
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    expect(container.textContent).toBe("31 Dec 2026, 12:001 minute ago");
    act(() => {
      root?.unmount();
    });
    container.remove();
  });
});
