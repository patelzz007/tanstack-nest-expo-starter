import {
  DateSelector,
  formatDateValue,
  useDateSelector,
  useDateSelectorContext,
  type DateSelectorPeriodType,
  type DateSelectorProps,
  type DateSelectorValue,
} from "@repo/ui/components/date-selector";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type JSX } from "react";
import { renderToString } from "react-dom/server";

// "Today" must not depend on the day the suite runs. Only Date is faked, so timers stay real.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-01-15T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const Controlled = ({ initial, onChange, ...props }: DateSelectorProps & { initial?: DateSelectorValue }): JSX.Element => {
  const [value, setValue] = useState(initial);
  return (
    <DateSelector
      showTwoMonths={false}
      {...props}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
};

const MARCH: DateSelectorValue = { period: "day", operator: "is", startDate: new Date(2025, 2, 5) };

const day = (date: string) => screen.getByRole("button", { name: new RegExp(`${date}, 2025`) });
const field = () => screen.getByRole("textbox");

describe("formatDateValue", () => {
  it.each<[DateSelectorValue, string]>([
    [
      {
        period: "day",
        operator: "between",
        startDate: new Date(2025, 0, 2),
        endDate: new Date(2025, 0, 9),
      },
      "01/02/2025 - 01/09/2025",
    ],
    [{ period: "month", operator: "is", year: 2025, month: 0 }, "Jan 2025"],
    [{ period: "quarter", operator: "is", year: 2025, quarter: 3 }, "Q4 2025"],
    [
      {
        period: "year",
        operator: "between",
        rangeStart: { year: 2020, value: 0 },
        rangeEnd: { year: 2022, value: 0 },
      },
      "2020 - 2022",
    ],
    [{ period: "half-year", operator: "is" }, ""],
    [{ period: "day", operator: "is", startDate: new Date(2025, 0, 2) }, "01/02/2025"],
    [{ period: "day", operator: "is" }, ""],
    [
      {
        period: "month",
        operator: "between",
        rangeStart: { year: 2024, value: 11 },
        rangeEnd: { year: 2025, value: 1 },
      },
      "Dec 2024 - Feb 2025",
    ],
    [{ period: "month", operator: "is", year: 2025 }, ""],
    [
      {
        period: "quarter",
        operator: "between",
        rangeStart: { year: 2024, value: 0 },
        rangeEnd: { year: 2025, value: 1 },
      },
      "Q1 2024 - Q2 2025",
    ],
    [{ period: "quarter", operator: "is" }, ""],
    [
      {
        period: "half-year",
        operator: "between",
        rangeStart: { year: 2024, value: 0 },
        rangeEnd: { year: 2025, value: 1 },
      },
      "H1 2024 - H2 2025",
    ],
    [{ period: "half-year", operator: "is", year: 2025, halfYear: 1 }, "H2 2025"],
    [{ period: "year", operator: "is", year: 2025 }, "2025"],
    [{ period: "year", operator: "is" }, ""],
  ])("formats %o", (value, expected) => {
    expect(formatDateValue(value)).toBe(expected);
  });
});

describe("DateSelector", () => {
  it("selects a day and clears it", async () => {
    const onChange = vi.fn();
    render(<Controlled initial={MARCH} onChange={onChange} />);
    expect(field()).toHaveValue("03/05/2025");

    await userEvent.click(day("March 12th"));
    expect(field()).toHaveValue("03/12/2025");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ startDate: new Date(2025, 2, 12) }));

    await userEvent.click(field().nextElementSibling ?? document.body);
    expect(field()).toHaveValue("");
  });

  it.each(["10th", "25th"])("orders the two ends of a range when March %s is clicked second", (second) => {
    render(<Controlled initial={{ ...MARCH, operator: "between", startDate: new Date(2025, 2, 20) }} />);

    // Hovering redraws the calendar, so the button is looked up again before the click.
    fireEvent.mouseOver(day(`March ${second}`));
    fireEvent.click(day(`March ${second}`));

    expect(field()).toHaveValue(second === "10th" ? "03/10/2025 - 03/20/2025" : "03/20/2025 - 03/25/2025");
  });

  it("moves the focus between days with the arrow keys, across months", async () => {
    render(<Controlled initial={MARCH} />);

    day("March 5th").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(day("March 6th")).toHaveFocus();

    await userEvent.keyboard("{PageDown}");
    expect(day("April 6th")).toHaveFocus();
  });

  it("completes a range backwards from the keyboard, with no hover", async () => {
    render(<Controlled initial={{ ...MARCH, operator: "between", startDate: new Date(2025, 2, 20) }} />);

    day("March 10th").focus();
    await userEvent.keyboard("{Enter}");

    expect(field()).toHaveValue("03/10/2025 - 03/20/2025");
  });

  it("moves between months", async () => {
    render(<Controlled initial={MARCH} />);

    await userEvent.click(screen.getByRole("button", { name: "Next month" }));

    expect(screen.getByText("April 2025")).toBeInTheDocument();
  });

  it("clears the selection when the operator changes", async () => {
    const onChange = vi.fn();
    render(<Controlled initial={MARCH} onChange={onChange} />);

    await userEvent.click(screen.getByRole("tab", { name: "before" }));

    expect(field()).toHaveValue("");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ operator: "before", startDate: undefined }));
  });

  it("picks a quarter from the period grid", async () => {
    render(<Controlled minYear={2025} maxYear={2025} />);

    await userEvent.click(screen.getByRole("tab", { name: /quarter/i }));
    await userEvent.click(screen.getByRole("button", { name: "Q3" }));

    expect(field()).toHaveValue("Q3 2025");
  });

  it("parses typed text when an input hint is given, and drops junk on blur", async () => {
    const onChange = vi.fn();
    render(<Controlled inputHint="Try Q4" onChange={onChange} />);

    await userEvent.type(field(), "Q2 2024");
    expect(onChange).toHaveBeenLastCalledWith({
      period: "quarter",
      operator: "is",
      year: 2024,
      quarter: 1,
    });
    await userEvent.tab();
    expect(field()).toHaveValue("Q2 2024");

    await userEvent.clear(field());
    await userEvent.type(field(), "junk");
    await userEvent.tab();
    expect(field()).toHaveValue("Q2 2024");
  });

  it("honours periodTypes, presetMode and allowRange", () => {
    render(<DateSelector periodTypes={["month", "year"]} presetMode="after" allowRange={false} />);

    expect(screen.queryByRole("tab", { name: "between" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "after" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /month/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("tab", { name: /quarter/i })).not.toBeInTheDocument();
  });

  it("offers the current year by default", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2027, 0, 15));
    render(<DateSelector defaultPeriodType="year" />);
    vi.useRealTimers();

    expect(screen.getByRole("button", { name: "2027" })).toBeInTheDocument();
  });
});

const button = (name: string | RegExp): HTMLElement => screen.getByRole("button", { name });
const tab = (name: string | RegExp): HTMLElement => screen.getByRole("tab", { name });
const ONE_YEAR = { minYear: 2025, maxYear: 2025 };

describe("DateSelector period grids", () => {
  it.each<[DateSelectorPeriodType, string, string, string, string, string]>([
    ["month", "Feb", "May", "Mar", "Feb 2025", "Feb 2025 - May 2025"],
    ["quarter", "Q1", "Q3", "Q2", "Q1 2025", "Q1 2025 - Q3 2025"],
  ])("builds a %s range in either click order, then restarts it", async (period, early, late, middle, single, range) => {
    render(<Controlled {...ONE_YEAR} defaultPeriodType={period} defaultFilterType="between" />);

    for (const [first, second] of [
      [early, late],
      [late, early],
    ]) {
      await userEvent.click(button(first ?? ""));
      await userEvent.click(button(second ?? ""));
      expect(field()).toHaveValue(range);
      expect(button(middle)).toHaveClass("bg-accent");
    }

    await userEvent.click(button(early));
    expect(field()).toHaveValue(single);
    expect(button(middle)).not.toHaveClass("bg-accent");
  });

  it.each<[DateSelectorPeriodType, string, string]>([
    ["month", "Apr", "Apr 2025"],
    ["half-year", "H2", "H2 2025"],
  ])("picks a single %s", async (period, name, text) => {
    render(<Controlled {...ONE_YEAR} defaultPeriodType={period} />);

    await userEvent.click(button(name));

    expect(field()).toHaveValue(text);
  });

  it("builds a half-year range", async () => {
    render(<Controlled {...ONE_YEAR} defaultPeriodType="half-year" defaultFilterType="between" />);

    await userEvent.click(button("H1"));
    await userEvent.click(button("H2"));

    expect(field()).toHaveValue("H1 2025 - H2 2025");
  });

  it("picks a single year", async () => {
    render(<Controlled minYear={2020} maxYear={2025} defaultPeriodType="year" />);

    await userEvent.click(button("2022"));

    expect(field()).toHaveValue("2022");
  });

  it("builds a year range in either click order, then restarts it", async () => {
    render(<Controlled minYear={2020} maxYear={2025} defaultPeriodType="year" defaultFilterType="between" />);

    for (const [first, second] of [
      ["2021", "2024"],
      ["2024", "2021"],
    ]) {
      await userEvent.click(button(first ?? ""));
      await userEvent.click(button(second ?? ""));
      expect(field()).toHaveValue("2021 - 2024");
      expect(button("2022")).toHaveClass("bg-accent");
    }

    await userEvent.click(button("2023"));
    expect(field()).toHaveValue("2023");
    expect(button("2022")).not.toHaveClass("bg-accent");
  });

  it("switches the period tab, clearing what was selected", async () => {
    render(<Controlled initial={MARCH} {...ONE_YEAR} />);

    await userEvent.click(tab(/month/i));

    expect(field()).toHaveValue("");
    expect(button("Jan")).toBeInTheDocument();
  });
});

describe("DateSelector calendar", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("takes a range from two clicks and starts again on the third", async () => {
    render(<Controlled initial={{ period: "day", operator: "between" }} />);
    await userEvent.click(button("Previous month"));
    const pick = async (date: number): Promise<void> => {
      await userEvent.click(button(new RegExp(` ${date}(st|nd|rd|th),`)));
    };

    await pick(10);
    await pick(12);
    expect(field().getAttribute("value")).toMatch(/\/10\/\d{4} - \d\d\/12\//);

    await pick(14);
    expect(field().getAttribute("value")).toMatch(/^\d\d\/14\/\d{4}$/);
  });

  it("previews a range under the pointer and drops it when the pointer leaves", () => {
    render(<Controlled initial={{ ...MARCH, operator: "between" }} />);

    fireEvent.mouseEnter(day("March 8th"));
    expect(day("March 7th")).toHaveAttribute("data-range-middle", "true");
    expect(day("March 8th")).toHaveAttribute("data-range-end", "true");

    fireEvent.mouseLeave(day("March 8th"));
    expect(day("March 8th")).not.toHaveAttribute("data-range-end", "true");
  });

  it("ignores the pointer when picking a single day", () => {
    render(<Controlled initial={MARCH} />);

    fireEvent.mouseEnter(day("March 8th"));
    fireEvent.mouseLeave(day("March 8th"));

    expect(day("March 8th")).not.toHaveAttribute("data-range-end");
    expect(day("March 5th")).toHaveAttribute("data-selected-single", "true");
  });

  it("offers a way back to the current month from either side", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2025, 2, 15));
    render(<Controlled />);
    const back = (): HTMLElement | null => screen.queryByTitle("Today");
    expect(back()).not.toBeInTheDocument();

    for (const direction of ["Previous month", "Next month"]) {
      await userEvent.click(button(direction));
      await userEvent.click(button("Today"));
      expect(screen.getByText("March 2025")).toBeInTheDocument();
      expect(back()).not.toBeInTheDocument();
    }
  });

  it.each([
    [500, true, 1],
    [1024, true, 2],
    [1024, false, 1],
  ])("at width %i with showTwoMonths=%s shows %i month(s)", (width, showTwoMonths, months) => {
    vi.stubGlobal("innerWidth", width);

    render(<DateSelector value={MARCH} showTwoMonths={showTwoMonths} />);

    expect(screen.getAllByRole("grid")).toHaveLength(months);
  });

  it("captions the month with the i18n name", () => {
    const months = ["Ene", "Feb", "Marzo"];

    render(<DateSelector value={MARCH} showTwoMonths={false} i18n={{ months }} />);

    expect(screen.getByText("Marzo 2025")).toBeInTheDocument();
  });

  it.each([
    [{ weekdaysShort: [] }, "Monday"],
    [{ weekdaysShort: [], weekdays: [] }, ""],
  ])("falls back for weekday names given %o", (i18n, expected) => {
    render(<DateSelector value={MARCH} showTwoMonths={false} i18n={i18n} />);

    const headers = screen.getByRole("grid").querySelectorAll("thead th");

    expect(headers.item(1).textContent).toBe(expected);
  });
});

describe("DateSelector input", () => {
  afterEach(() => vi.useRealTimers());

  const type = (text: string, props: DateSelectorProps = {}): DateSelectorValue[] => {
    const onChange = vi.fn<(value: DateSelectorValue) => void>();
    render(<DateSelector inputHint="hint" onChange={onChange} {...props} />);
    onChange.mockClear();
    fireEvent.focus(field());
    fireEvent.change(field(), { target: { value: text } });
    return onChange.mock.calls.map(([value]) => value);
  };

  it("shows the hint while focused and the label above", () => {
    render(<DateSelector inputHint="Try Q4" label="Due date" />);
    expect(field()).toHaveAttribute("placeholder", "Select date...");

    fireEvent.focus(field());

    expect(field()).toHaveAttribute("placeholder", "Try Q4");
    expect(screen.getByRole("heading", { name: "Due date" })).toBeInTheDocument();
  });

  it("can be hidden", () => {
    render(<DateSelector showInput={false} />);

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("parses a bare year", () => {
    expect(type(" 2030 ")).toContainEqual({ period: "year", operator: "is", year: 2030 });
  });

  it("assumes this year for a bare quarter", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2027, 0, 15));

    expect(type("q3")).toContainEqual({
      period: "quarter",
      operator: "is",
      year: 2027,
      quarter: 2,
    });
  });

  it.each<[string, DateSelectorProps]>([
    ["05.03.2025", { dayDateFormats: ["dd.MM.yyyy"] }],
    ["05.03.2025", { dayDateFormat: "dd.MM.yyyy", dayDateFormats: ["dd.MM.yyyy", "yyyy"] }],
    ["2025-03-05", {}],
    // An unusable format is skipped, not thrown
    ["2025-03-05", { dayDateFormats: ["nope", "yyyy-MM-dd"] }],
  ])("parses %s with %o", (text, props) => {
    expect(type(text, props)).toContainEqual({
      period: "day",
      operator: "is",
      startDate: new Date(2025, 2, 5),
    });
  });

  // Out of the accepted years, so neither shorthand applies and no date format fits
  it.each(["   ", "1800", "2200", "Q1 1800", "Q1 2200"])("rejects %o", (text) => {
    expect(type(text)).toEqual([]);
  });

  it.each(["01/15/2", "01/15/202", "2025-03-", "15/01/0202"])("waits for the whole year before reporting %o", (text) => {
    expect(type(text)).toEqual([]);
  });

  it("moves the calendar to the month of a typed date", () => {
    render(<Controlled initial={MARCH} inputHint="hint" />);
    expect(screen.getByRole("grid", { name: "March 2025" })).toBeInTheDocument();
    fireEvent.focus(field());

    fireEvent.change(field(), { target: { value: "08/05/2025" } });

    expect(screen.getByRole("grid", { name: "August 2025" })).toBeInTheDocument();
  });

  it("accepts typing when nobody listens", () => {
    render(<DateSelector inputHint="hint" />);
    fireEvent.focus(field());

    fireEvent.change(field(), { target: { value: "2030" } });

    expect(field()).toHaveValue("2030");
  });
});

describe("DateSelector mode changes", () => {
  const selected = (name: string): void => {
    expect(tab(name)).toHaveAttribute("aria-selected", "true");
  };

  it("keeps a preset operator when another tab is clicked", () => {
    render(<DateSelector presetMode="after" />);

    fireEvent.click(tab("before"));

    selected("after");
  });

  it("follows a new presetMode, with or without a value", () => {
    const { rerender } = render(<DateSelector presetMode="after" />);
    rerender(<DateSelector presetMode="before" />);
    selected("before");

    rerender(<DateSelector value={MARCH} presetMode="before" />);
    selected("before");
    rerender(<DateSelector value={MARCH} />);
    selected("is");
  });

  it("leaves the operator alone when only the value or default goes away", () => {
    const { rerender } = render(<DateSelector value={{ ...MARCH, operator: "after" }} />);

    rerender(<DateSelector defaultFilterType="before" />);
    selected("after");

    rerender(<DateSelector presetMode="before" />);
    rerender(<DateSelector />);
    selected("before");
  });

  it("keeps the default period type when it is offered", () => {
    render(<DateSelector periodTypes={["quarter", "month"]} defaultPeriodType="month" />);
    selected("Month");
  });

  it("falls back to the first offered period type", () => {
    render(<DateSelector periodTypes={["quarter"]} />);
    selected("Quarter");
  });

  it("uses the default period type when none are offered", () => {
    render(<DateSelector periodTypes={[]} showTwoMonths={false} />);

    expect(screen.queryByRole("tab", { name: "Day" })).not.toBeInTheDocument();
    expect(screen.getByRole("grid")).toBeInTheDocument();
  });
});

describe("useDateSelector", () => {
  it("centres the years on baseYear when no bounds are given", () => {
    const { result } = renderHook(() => useDateSelector({ baseYear: 2000, yearRange: 3 }));

    expect(result.current.years).toEqual([1999, 2000, 2001]);
  });

  it("accepts a month or an updater for the calendar", () => {
    const { result } = renderHook(() => useDateSelector({ value: MARCH }));

    act(() => result.current.setCalendarMonth(new Date(2024, 0, 1)));
    act(() => result.current.setCalendarMonth((month) => new Date(month.getFullYear(), 5, 1)));

    expect(result.current.calendarMonth).toEqual(new Date(2024, 5, 1));
  });

  it("ignores a new operator while presetMode is set", () => {
    const { result } = renderHook(() => useDateSelector({ presetMode: "after", value: MARCH }));

    act(() => result.current.setFilterType("before"));

    expect(result.current.filterType).toBe("after");
    expect(result.current.selectedDate).toEqual(MARCH.startDate);
  });

  it("reads no clock on the server, so lists no years and marks no day", () => {
    const Probe = (): JSX.Element => {
      const { today, years } = useDateSelector({});
      return <p>{`${String(today)}:${years.length}`}</p>;
    };

    expect(renderToString(<Probe />)).toBe("<p>undefined:0</p>");
    expect(renderToString(<DateSelector />)).not.toContain('role="grid"');
  });

  it("provides defaults outside a DateSelector", () => {
    const { result } = renderHook(() => useDateSelectorContext());

    expect(result.current).toMatchObject({ variant: "outline", size: "default" });
  });
});

describe("DateSelector years", () => {
  const listed = (): string[] => screen.getAllByText(/^\d{4}$/).map((node) => node.textContent ?? "");

  it.each<[DateSelectorProps, string[]]>([
    [{ baseYear: 2000, yearRange: 3 }, ["1999", "2000", "2001"]],
    [{ yearRange: 3 }, ["2025", "2026", "2027"]],
    [{ baseYear: 2000 }, ["1995", "1996", "1997", "1998", "1999", "2000", "2001", "2002", "2003", "2004"]],
    [{ baseYear: 2000, yearRange: 3, minYear: 2024 }, ["2024", "2025", "2026"]],
    [{ baseYear: 2022, minYear: 2020 }, ["2020", "2021", "2022"]],
    [{ maxYear: 2017 }, ["2015", "2016", "2017"]],
  ])("offers the years asked for by %o", (props, years) => {
    render(<DateSelector defaultPeriodType="year" {...props} />);

    expect(listed()).toEqual(years);
  });
});

describe("DateSelector controlled by an app", () => {
  it("empties the selection when the app takes its value back", () => {
    const { rerender } = render(<DateSelector value={MARCH} />);
    expect(field()).toHaveValue("03/05/2025");

    rerender(<DateSelector />);

    expect(field()).toHaveValue("");
  });

  it("is not told of a change for an equal date made anew on every render", () => {
    const onChange = vi.fn();
    const value = (): DateSelectorValue => ({ period: "day", operator: "is", startDate: new Date(2025, 2, 5) });
    const { rerender } = render(<DateSelector value={value()} onChange={onChange} />);
    onChange.mockClear();

    rerender(<DateSelector value={value()} onChange={onChange} />);

    expect(onChange).not.toHaveBeenCalled();
  });
});
