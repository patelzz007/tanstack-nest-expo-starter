import type * as CascaderContext from "@repo/ui/components/cascader/cascader-context";
import { FilterMenu } from "@repo/ui/components/filters/filters-editors";
import { DEFAULT_FILTER_LABELS } from "@repo/ui/components/filters/filters-i18n";
import { act, render, screen } from "@testing-library/react";

/**
 * Base UI keeps the highlight as an index and rebuilds its map from a
 * `MutationObserver`; jsdom never leaves it on the wrong row. So the test says
 * what the cascader reports and watches what the menu does about it.
 */
const reported = vi.hoisted(() => ({ highlight: { value: "a", index: 1 } }));

vi.mock("@repo/ui/components/cascader/cascader-context", async (importOriginal) => ({
  ...(await importOriginal<typeof CascaderContext>()),
  useCascaderHighlight: () => reported.highlight,
}));

const items = [
  { value: "c", label: "Cherry" },
  { value: "a", label: "Apple" },
  { value: "b", label: "Banana" },
];

const menu = (selected: string[], list = items) => (
  <FilterMenu
    items={list}
    selected={selected}
    multiple
    pinSelected
    onSelectionChange={() => {}}
    labels={DEFAULT_FILTER_LABELS}
    ariaLabel="Fruit"
  />
);

const setup = () => {
  reported.highlight = { value: "a", index: 1 };
  const view = render(menu([]));
  const onMove = vi.fn();
  screen.getByRole("option", { name: "Apple" }).addEventListener("mousemove", onMove);
  const report = (value: string, index: number, selected = ["a"], list = items) => {
    reported.highlight = { value, index };
    view.rerender(menu(selected, list));
  };
  return { ...view, onMove, report };
};

const runTimers = () => act(() => vi.runAllTimers());

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("filter menu highlight restore", () => {
  it("chases the moved row a bounded number of times", () => {
    const { onMove, report } = setup();
    report("a", 1);
    report("c", 1);
    // A further report while the chase is on must not start a second one.
    report("b", 1);

    runTimers();

    expect(onMove).toHaveBeenCalledTimes(4);
  });

  it.each([
    ["it is back where it belongs", "a", 0],
    ["the user moved on", "c", 2],
  ])("stops once %s", (_why, value, index) => {
    const { onMove, report } = setup();
    report("a", 1);
    report("c", 1);
    act(() => vi.advanceTimersToNextTimer());

    report(value, index);
    runTimers();

    expect(onMove).toHaveBeenCalledTimes(1);
  });

  it("stops when the pointer event itself settles the highlight", () => {
    const { report } = setup();
    const onMove = vi.fn(() => report("a", 0));
    screen.getByRole("option", { name: "Apple" }).addEventListener("mousemove", onMove);
    report("a", 1);
    report("c", 1);

    // No `act` around the timers: the re-render inside the handler has to flush
    // during the event, as a real store update would.
    vi.runAllTimers();

    expect(onMove).toHaveBeenCalledTimes(1);
  });

  it("leaves a list that renders fewer rows than it ordered", () => {
    const { onMove, report } = setup();
    report("a", 1);
    screen.getByRole("option", { name: "Banana" }).remove();
    report("c", 1);

    runTimers();

    expect(onMove).not.toHaveBeenCalled();
  });

  it("leaves a highlight that is not in the list", () => {
    const { onMove, report } = setup();
    report("gone", 1, []);
    report("gone", 1);
    report("c", 1);

    runTimers();

    expect(onMove).not.toHaveBeenCalled();
  });

  it("ignores new data, an empty highlight and a pick that moves nothing", () => {
    const { onMove, report } = setup();
    report("a", 1, ["c"]);
    report("b", 1, ["c"]);
    report("", 1, []);
    report("", 1, ["a"]);
    report("a", 1, ["a"], [...items]);
    report("c", 1, ["a"], [...items]);

    runTimers();

    expect(onMove).not.toHaveBeenCalled();
  });
});
