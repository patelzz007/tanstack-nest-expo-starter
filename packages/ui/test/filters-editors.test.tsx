import { Filters, useFilterState } from "@repo/ui/components/filters/filters";
import {
  FilterBooleanEditor,
  FilterMenu,
  FilterMultiSelectEditor,
  FilterNumberEditor,
  FilterRangeEditor,
  FilterSelectEditor,
  FilterTextEditor,
  DEFAULT_FILTER_EDITORS,
  resolveFilterEditor,
  useFilterOptions,
  useFilterValueResolution,
  type FilterListItem,
} from "@repo/ui/components/filters/filters-editors";
import { DEFAULT_FILTER_LABELS } from "@repo/ui/components/filters/filters-i18n";
import { resetFilterWarnings } from "@repo/ui/components/filters/filters-lib";
import { createFilterQuery, createFilterRule } from "@repo/ui/components/filters/filters-query";
import type {
  FilterEditor,
  FilterEditorHost,
  FilterEditorProps,
  FilterField,
  FilterLoadResult,
  FilterOperator,
  FilterOption,
  FilterOptionsState,
} from "@repo/ui/components/filters/filters-types";
import type { DataValue } from "@repo/ui/lib/types";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactElement, type ReactNode } from "react";

const operator: FilterOperator = { value: "is", label: "is" };

interface HostProps {
  editor: (props: FilterEditorProps) => ReactElement;
  field: FilterField;
  initial?: DataValue;
  host?: FilterEditorHost;
  onDraft?: (value: DataValue) => void;
  onCommit?: (value: DataValue) => void;
  onCancel?: () => void;
}

/** Drives one editor the way a popover does, with the real option service. */
const Host = ({ editor: Editor, field, initial, host = "amend", onDraft, onCommit, onCancel }: HostProps) => {
  const [value, setValue] = useState<DataValue>(initial);
  const options = useFilterOptions(field, true, 0);

  return (
    <Editor
      field={field}
      operator={operator}
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onDraft?.(next);
      }}
      host={host}
      autoFocusProps={{ ref: () => {}, autoFocus: true }}
      commit={(next) => onCommit?.(next)}
      cancel={() => onCancel?.()}
      back={() => {}}
      options={options}
      labels={DEFAULT_FILTER_LABELS}
    />
  );
};

const text: FilterField = { id: "title", label: "Title", type: "text" };
const amount: FilterField = { id: "amount", label: "Amount", type: "number" };
const colors: FilterField = {
  id: "color",
  label: "Color",
  type: "multiselect",
  options: [
    { value: "red", label: "Red", icon: <i />, description: "Warm", keywords: ["scarlet"] },
    { value: "blue", label: "Blue" },
    { value: "gone", label: "Gone", disabled: true },
    { value: "none", label: "No color", exclusive: true },
  ],
};

describe("text and number editors", () => {
  it("commits on Enter and on the apply button, cancels on Escape and discard", async () => {
    const onDraft = vi.fn<(value: DataValue) => void>();
    const onCommit = vi.fn<(value: DataValue) => void>();
    const onCancel = vi.fn();
    render(<Host editor={FilterTextEditor} field={text} onDraft={onDraft} onCommit={onCommit} onCancel={onCancel} />);
    const input = screen.getByRole("textbox", { name: "Title" });
    expect(input).toHaveAttribute("placeholder", "enter text...");
    expect(input).toHaveValue("");

    await userEvent.type(input, "ab{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    await userEvent.type(input, "{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));

    expect(onDraft).toHaveBeenLastCalledWith("ab");
    expect(onCommit).toHaveBeenCalledTimes(2);
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it("draws no buttons in the create host and uses the field placeholder", () => {
    render(<Host editor={FilterTextEditor} field={{ ...text, placeholder: "Find a title" }} initial={null} host="create" />);

    expect(screen.getByPlaceholderText("Find a title")).toHaveValue("");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("drafts a number, and nothing for an emptied box", async () => {
    const onDraft = vi.fn<(value: DataValue) => void>();
    const onCommit = vi.fn<(value: DataValue) => void>();
    const onCancel = vi.fn();
    render(
      <Host editor={FilterNumberEditor} field={amount} initial={4} onDraft={onDraft} onCommit={onCommit} onCancel={onCancel} />,
    );
    const input = screen.getByRole("spinbutton", { name: "Amount" });

    await userEvent.type(input, "2");
    expect(onDraft).toHaveBeenLastCalledWith(42);
    await userEvent.clear(input);
    expect(onDraft).toHaveBeenLastCalledWith(undefined);
    await userEvent.type(input, "{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));

    expect(onCommit).toHaveBeenCalledTimes(2);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("starts a number box empty and without buttons in the create host", () => {
    render(<Host editor={FilterNumberEditor} field={amount} initial={null} host="create" />);

    expect(screen.getByRole("spinbutton")).toHaveValue(null);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("range editor", () => {
  it("writes each bound beside the other one", async () => {
    const onDraft = vi.fn<(value: DataValue) => void>();
    const onCommit = vi.fn<(value: DataValue) => void>();
    const onCancel = vi.fn();
    render(
      <Host
        editor={FilterRangeEditor}
        field={amount}
        initial={[1, 9]}
        onDraft={onDraft}
        onCommit={onCommit}
        onCancel={onCancel}
      />,
    );
    const from = screen.getByRole("spinbutton", { name: "Amount from" });
    const to = screen.getByRole("spinbutton", { name: "Amount to" });

    await userEvent.clear(from);
    expect(onDraft).toHaveBeenLastCalledWith([undefined, 9]);
    await userEvent.type(from, "3");
    await userEvent.clear(to);
    expect(onDraft).toHaveBeenLastCalledWith([3, undefined]);
    await userEvent.type(to, "7{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));

    expect(onDraft).toHaveBeenLastCalledWith([3, 7]);
    expect(onCommit).toHaveBeenCalledTimes(2);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("writes no value once both bounds are emptied", async () => {
    const onDraft = vi.fn<(value: DataValue) => void>();
    render(<Host editor={FilterRangeEditor} field={amount} initial={[1, 9]} onDraft={onDraft} />);

    await userEvent.clear(screen.getByRole("spinbutton", { name: "Amount from" }));
    await userEvent.clear(screen.getByRole("spinbutton", { name: "Amount to" }));

    expect(onDraft).toHaveBeenLastCalledWith(undefined);
  });

  it("shows empty bounds for a value that is no pair and hides the footer on create", () => {
    render(<Host editor={FilterRangeEditor} field={amount} initial={5} host="create" />);

    for (const box of screen.getAllByRole("spinbutton")) expect(box).toHaveValue(null);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("boolean editor", () => {
  it.each([
    [undefined, "True", true],
    [true, "False", false],
    [false, "True", true],
  ])("commits the other word from %s", async (initial, label, expected) => {
    const onCommit = vi.fn<(value: DataValue) => void>();
    render(<Host editor={FilterBooleanEditor} field={text} initial={initial} onCommit={onCommit} />);

    await userEvent.click(screen.getByRole("option", { name: label }));

    expect(onCommit).toHaveBeenCalledWith(expected);
  });

  it("keeps the value when the committed row is pressed again", async () => {
    const onCommit = vi.fn<(value: DataValue) => void>();
    render(<Host editor={FilterBooleanEditor} field={text} initial onCommit={onCommit} />);

    await userEvent.click(screen.getByRole("option", { name: "True" }));

    expect(onCommit).not.toHaveBeenCalled();
  });
});

describe("option editors", () => {
  it("commits one pick and cancels when the empty value is picked", async () => {
    const onCommit = vi.fn<(value: DataValue) => void>();
    const onCancel = vi.fn();
    render(
      <Host
        editor={FilterSelectEditor}
        field={{
          ...colors,
          searchable: false,
          options: [
            { value: "blue", label: "Blue" },
            { value: "", label: "Nothing" },
          ],
        }}
        onCommit={onCommit}
        onCancel={onCancel}
      />,
    );

    await userEvent.click(screen.getByRole("option", { name: /blue/i }));
    expect(onCommit).toHaveBeenLastCalledWith("blue");
    await userEvent.click(screen.getByRole("option", { name: "Nothing" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("toggles several picks and filters them by the typed text", async () => {
    const onCommit = vi.fn<(value: DataValue) => void>();
    render(<Host editor={FilterMultiSelectEditor} field={colors} initial={["red"]} onCommit={onCommit} />);

    await userEvent.click(screen.getByRole("option", { name: /blue/i }));
    expect(onCommit).toHaveBeenLastCalledWith(["red", "blue"]);
    await userEvent.type(screen.getByRole("combobox"), "scar");

    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option", { name: /red/i })).toHaveTextContent("Warm");
  });

  it("lets the exclusive row clear the rest even outside a Filters root", async () => {
    const onCommit = vi.fn<(value: DataValue) => void>();
    render(<Host editor={FilterMultiSelectEditor} field={colors} initial="red" onCommit={onCommit} />);

    await userEvent.click(screen.getByRole("option", { name: /no color/i }));

    expect(onCommit).toHaveBeenLastCalledWith(["none"]);
  });

  it("warns when a stored value cannot be told apart from the exclusive row", async () => {
    resetFilterWarnings();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(<Host editor={FilterMultiSelectEditor} field={colors} initial={["mystery"]} />);

    await userEvent.click(screen.getByRole("option", { name: /blue/i }));

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"mystery" resolves to no option'));
    warn.mockRestore();
  });

  it("does not warn for known values or a list without an exclusive row", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const plain: FilterField = {
      id: "p",
      label: "P",
      options: [
        { value: "a", label: "A" },
        { value: "b", label: "B" },
      ],
    };
    const { unmount } = render(<Host editor={FilterMultiSelectEditor} field={plain} initial={["mystery"]} />);
    await userEvent.click(screen.getByRole("option", { name: "A" }));
    unmount();
    render(<Host editor={FilterMultiSelectEditor} field={colors} initial={["red"]} />);
    await userEvent.click(screen.getByRole("option", { name: /blue/i }));

    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("announces what an exclusive pick cleared inside a Filters root", async () => {
    render(
      <Filters
        fields={[colors]}
        defaultQuery={createFilterQuery([
          createFilterRule({
            id: "c",
            path: ["color"],
            operator: "has_any_of",
            value: ["red", "blue"],
          }),
        ])}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "2 selected" }));
    await userEvent.click(await screen.findByRole("option", { name: /no color/i }));

    expect(await screen.findByText("No color selected. 2 other selections cleared.")).toBeInTheDocument();
  });
});

describe("what an exclusive pick reports", () => {
  const rows = [
    { value: "a", label: "A" },
    { value: "none", label: "None", exclusive: true },
  ];
  const state = (): FilterOptionsState => ({
    items: rows,
    loading: false,
    error: false,
    hasMore: false,
    query: "",
    setQuery: () => {},
    loadMore: () => {},
    retry: () => {},
    // Only the exclusive row has a label on hand.
    resolve: (value) => rows.find((row) => row.value === value && row.exclusive),
  });
  const show = (value: string[]) =>
    render(
      <Filters fields={[]}>
        <FilterMultiSelectEditor
          field={{ id: "f", label: "F" }}
          operator={operator}
          value={value}
          onValueChange={() => {}}
          host="amend"
          autoFocusProps={{ ref: () => {}, autoFocus: false }}
          commit={() => {}}
          cancel={() => {}}
          back={() => {}}
          options={state()}
          labels={{
            ...DEFAULT_FILTER_LABELS,
            exclusiveAnnouncement: (label) => `announced ${label}`,
          }}
        />
        <Announcement />
      </Filters>,
    );

  const Announcement = () => <output>{useFilterState().announcement}</output>;

  it("says nothing when it cleared nothing", async () => {
    show([]);

    await userEvent.click(screen.getByRole("option", { name: /none/i }));

    expect(document.querySelector("output")).toBeEmptyDOMElement();
  });

  it("names the raw value when the arrival has no option", async () => {
    show(["none"]);

    await userEvent.click(screen.getByRole("option", { name: "A" }));

    expect(document.querySelector("output")).toHaveTextContent("announced a");
  });
});

const items: FilterListItem[] = [
  { value: "c", label: "Cherry" },
  { value: "a", label: "Apple" },
  { value: "b", label: "Banana" },
  { value: "z", label: "Zed", exclusive: true },
  { value: "n", label: "None", exclusive: true },
];

const labelsOf = () => screen.getAllByRole("option").map((row) => row.textContent);

const dividers = () => document.querySelectorAll('[data-slot="filter-menu-divider"]');

const Menu = ({ initial = [], ...props }: Partial<Parameters<typeof FilterMenu>[0]> & { initial?: string[] }) => {
  const [selected, setSelected] = useState<string[]>(initial);
  return (
    <FilterMenu
      items={items}
      multiple
      labels={DEFAULT_FILTER_LABELS}
      ariaLabel="Fruit"
      {...props}
      selected={selected}
      onSelectionChange={setSelected}
    />
  );
};

describe("filter menu", () => {
  it("pins the picks above a rule and keeps exclusive rows apart", async () => {
    render(<Menu pinSelected initial={["b"]} />);
    expect(labelsOf().at(0)).toContain("Banana");
    expect(dividers()).toHaveLength(2);

    await userEvent.click(screen.getByRole("option", { name: "Apple" }));
    expect(labelsOf().slice(0, 2)).toEqual(["Apple", "Banana"]);

    await userEvent.type(screen.getByRole("combobox"), "e");
    // A search drops the pin rule and keeps the exclusive one.
    expect(dividers()).toHaveLength(1);
  });

  it("sorts by label inside each group", () => {
    render(<Menu pinSelected sortSelected="label" initial={["c", "b"]} />);

    expect(labelsOf().map((label) => label?.split(",").at(0))).toEqual(["Banana", "Cherry", "Apple", "None", "Zed"]);
  });

  it("sorts the unpicked rows by label too", () => {
    render(<Menu pinSelected sortSelected="label" initial={["c"]} />);

    expect(
      labelsOf()
        .slice(0, 3)
        .map((label) => label?.split(",").at(0)),
    ).toEqual(["Cherry", "Apple", "Banana"]);
  });

  it("freezes the pinned group as it opened under snapshot order", async () => {
    render(<Menu pinSelected sortSelected="snapshot" initial={["b"]} />);

    await userEvent.click(screen.getByRole("option", { name: "Apple" }));

    expect(labelsOf().slice(0, 3)).toEqual(["Banana", "Cherry", "Apple"]);
  });

  it("omits the hint when its label is empty and draws no rule above the first row", () => {
    render(
      <Menu
        items={[{ value: "n", label: "None", exclusive: true }]}
        labels={{ ...DEFAULT_FILTER_LABELS, exclusiveHint: "" }}
        autoFocusProps={{ ref: () => {}, autoFocus: false }}
      />,
    );

    expect(screen.getByRole("option")).toHaveTextContent(/^None$/);
    expect(dividers()).toHaveLength(0);
  });

  it("offers retry after an error", async () => {
    const retry = vi.fn();
    const state: NonNullable<Parameters<typeof FilterMenu>[0]["state"]> = {
      loading: false,
      error: true,
      hasMore: false,
      loadMore: () => {},
      retry,
    };
    render(<Menu items={[]} state={state} />);

    expect(screen.getAllByText(/Could not load/).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByText("Retry"));
    expect(retry).toHaveBeenCalled();
  });

  it("offers the next page, disabled while it loads", async () => {
    const loadMore = vi.fn();
    const state = { loading: false, error: false, hasMore: true, loadMore, retry: () => {} };
    const { rerender } = render(<Menu state={state} />);
    await userEvent.click(screen.getByText("Load more"));
    expect(loadMore).toHaveBeenCalled();

    rerender(<Menu items={[]} state={{ ...state, loading: true }} />);
    expect(screen.getByText("Loading more...")).toBeInTheDocument();
    expect(screen.getAllByText("Loading...").length).toBeGreaterThan(0);
  });

  it("follows a controlled query and leaves filtering to the caller", async () => {
    const onQueryChange = vi.fn<(query: string) => void>();
    render(<Menu preFiltered query="zzz" onQueryChange={onQueryChange} searchPlaceholder="Pick" />);

    expect(screen.getAllByRole("option")).toHaveLength(items.length);
    await userEvent.type(screen.getByPlaceholderText("Pick"), "a");
    expect(onQueryChange).toHaveBeenCalledWith("zzza");
  });
});

/** Where the pointer-style highlight currently sits. */
const highlighted = () => document.querySelector("[data-highlighted]")?.textContent;

describe("filter menu pinning under the keyboard", () => {
  it("keeps the highlight on the row that moved", async () => {
    render(<Menu pinSelected />);
    await userEvent.type(screen.getByRole("combobox"), "{ArrowDown}{ArrowDown}");
    expect(highlighted()).toBe("Apple");

    await userEvent.keyboard("{Enter}");

    await waitFor(() => expect(labelsOf().at(0)).toBe("Apple"));
    await waitFor(() => expect(highlighted()).toBe("Apple"));
  });

  it("gives up when the menu closes before the retry fires", async () => {
    const { unmount } = render(<Menu pinSelected />);
    await userEvent.type(screen.getByRole("combobox"), "{ArrowDown}{ArrowDown}{Enter}");

    unmount();

    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  it("leaves the order alone when a pick does not move a row", async () => {
    render(<Menu pinSelected />);

    await userEvent.type(screen.getByRole("combobox"), "{ArrowDown}{Enter}");

    expect(labelsOf().at(0)).toBe("Cherry");
  });
});

const load = (result: FilterOption[] | FilterLoadResult) => vi.fn<NonNullable<FilterField["loadOptions"]>>(async () => result);

const ada = { value: "ada", label: "Ada" };
const bob = { value: "bob", label: "Bob" };

describe("useFilterOptions", () => {
  it("pages through a cursor and appends each page", async () => {
    const loadOptions = vi
      .fn<NonNullable<FilterField["loadOptions"]>>()
      .mockResolvedValueOnce({ items: [ada], nextCursor: "2" })
      .mockResolvedValueOnce({ items: [bob], hasMore: false });
    const field: FilterField = { id: "o", label: "O", loadOptions };
    const { result } = renderHook(() => useFilterOptions(field, true, 0));
    await waitFor(() => expect(result.current.hasMore).toBe(true));

    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.items).toEqual([ada, bob]));
    act(() => result.current.loadMore());

    expect(loadOptions).toHaveBeenCalledTimes(2);
    expect(result.current.resolve("bob")).toBe(bob);
    expect(result.current.resolve("eve")).toBeUndefined();
  });

  it("debounces a search and drops the answer of a superseded request", async () => {
    const answers: ((items: FilterOption[]) => void)[] = [];
    const field: FilterField = {
      id: "o",
      label: "O",
      loadOptions: () => new Promise<FilterOption[]>((resolve) => answers.push(resolve)),
    };
    const { result } = renderHook(() => useFilterOptions(field, true, 0));
    await waitFor(() => expect(answers).toHaveLength(1));

    act(() => result.current.setQuery("b"));
    await waitFor(() => expect(answers).toHaveLength(2));
    await act(async () => {
      answers.at(1)?.([bob]);
      answers.at(0)?.([ada]);
    });

    expect(result.current.items).toEqual([bob]);
    expect(result.current.query).toBe("b");
  });

  it.each([
    ["an abort", Object.assign(new Error("stop"), { name: "AbortError" }), false],
    ["a failure", new Error("offline"), true],
  ])("treats %s as error=%s", async (_name, reason, failed) => {
    const loadOptions = vi.fn<() => Promise<FilterOption[]>>().mockRejectedValue(reason);
    const field: FilterField = { id: "o", label: "O", loadOptions };
    const { result } = renderHook(() => useFilterOptions(field, true, 0));

    await waitFor(() => expect(loadOptions).toHaveBeenCalled());
    await act(async () => {});

    expect(result.current.error).toBe(failed);
  });

  it("ignores the failure of a superseded request", async () => {
    const rejects: ((reason: Error) => void)[] = [];
    const field: FilterField = {
      id: "o",
      label: "O",
      loadOptions: () => new Promise<FilterOption[]>((_, reject) => rejects.push(reject)),
    };
    const { result } = renderHook(() => useFilterOptions(field, true, 0));
    await waitFor(() => expect(rejects).toHaveLength(1));
    act(() => result.current.retry());

    await act(async () => rejects.at(0)?.(new Error("late")));

    expect(result.current.error).toBe(false);
  });

  it("does nothing to load or retry without a loader or a field", () => {
    const { result } = renderHook(() => useFilterOptions(undefined, true));

    act(() => {
      result.current.retry();
      result.current.loadMore();
    });

    expect(result.current.items).toEqual([]);
    expect(result.current.loading).toBe(false);
  });

  it("accepts a bare array and resolves declared options first", async () => {
    const loadOptions = load([bob]);
    const field: FilterField = { id: "o", label: "O", options: [ada], loadOptions };
    const { result } = renderHook(() => useFilterOptions(field, true, 0));

    await waitFor(() => expect(result.current.items).toEqual([bob]));

    expect(result.current.resolve("ada")).toBe(ada);
    expect(result.current.hasMore).toBe(false);
  });
});

describe("useFilterValueResolution", () => {
  it("does nothing outside a Filters root", () => {
    const resolveValues = vi.fn<(values: string[]) => FilterOption[]>(() => []);

    renderHook(() => useFilterValueResolution({ id: "o", label: "O", resolveValues }, ["x"]));

    expect(resolveValues).not.toHaveBeenCalled();
  });

  const show = (field: FilterField, value: DataValue) =>
    render(
      <Filters
        fields={[field]}
        query={createFilterQuery([createFilterRule({ id: "o", path: [field.id], operator: "is_any_of", value })])}
      />,
    );

  it("asks only for values that no declared option covers", async () => {
    const resolveValues = vi.fn(async () => [bob]);
    show({ id: "o", label: "O", type: "select", options: [ada], resolveValues }, ["ada", "bob"]);

    await waitFor(() => expect(screen.getByTitle("2 selected: Ada, Bob")).toBeInTheDocument());
    expect(resolveValues).toHaveBeenCalledWith(["bob"]);
  });

  it("asks nothing when every value is declared or there is none", () => {
    const resolveValues = vi.fn(async () => [bob]);
    show({ id: "o", label: "O", options: [ada], resolveValues }, ["ada"]).unmount();
    show({ id: "p", label: "P", resolveValues }, []);

    expect(resolveValues).not.toHaveBeenCalled();
  });

  it("frees a failed request so a later mount retries", async () => {
    const resolveValues = vi.fn<(values: string[]) => Promise<FilterOption[]>>().mockRejectedValue(new Error("offline"));
    const field: FilterField = { id: "o", label: "O", resolveValues };
    const Probe = ({ values }: { values: string[] }) => {
      useFilterValueResolution(field, values);
      return null;
    };
    const tree = (children: ReactNode) => <Filters fields={[field]}>{children}</Filters>;
    const { rerender } = render(tree(<Probe key="1" values={["x"]} />));
    await act(async () => {});

    rerender(tree(<Probe key="2" values={["x"]} />));
    await act(async () => {});

    expect(resolveValues).toHaveBeenCalledTimes(2);
  });
});

describe("resolveFilterEditor", () => {
  const own: FilterEditor = () => null;
  const named: FilterEditor = () => null;
  const editors = { ...DEFAULT_FILTER_EDITORS, named };
  const resolve = (field: Partial<FilterField>, arity?: FilterOperator["arity"]) =>
    resolveFilterEditor({ id: "f", label: "F", ...field }, { ...operator, arity }, editors);

  it("prefers the field editor, then arity, then type", () => {
    expect(resolve({ editor: own })).toBe(own);
    expect(resolve({ editor: "named" })).toBe(named);
    expect(resolve({ editor: "unknown" })).toBe(FilterTextEditor);
    expect(resolve({}, "none")).toBeUndefined();
    expect(resolve({}, "range")).toBe(FilterRangeEditor);
    expect(resolve({ options: [] }, "many")).toBe(FilterMultiSelectEditor);
    expect(resolve({ loadOptions: () => [] }, "many")).toBe(FilterMultiSelectEditor);
    expect(resolve({ type: "number" }, "many")).toBe(FilterNumberEditor);
    expect(resolve({ type: "boolean" })).toBe(FilterBooleanEditor);
    expect(resolveFilterEditor({ id: "f", label: "F" }, undefined, editors)).toBe(FilterTextEditor);
    expect(resolveFilterEditor({ id: "f", label: "F" }, undefined, { text: own })).toBe(own);
    expect(resolveFilterEditor({ id: "f", label: "F", type: "boolean" }, undefined, { text: own })).toBe(own);
  });
});
