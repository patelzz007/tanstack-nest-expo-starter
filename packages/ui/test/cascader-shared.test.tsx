import { Cascader } from "@repo/ui/components/cascader/cascader";
import { useCascaderActions, useCascaderRender } from "@repo/ui/components/cascader/cascader-context";
import type { CascaderChangeDetails, CascaderLoadContext, CascaderNode } from "@repo/ui/components/cascader/cascader-types";
import { act, render } from "@testing-library/react";

interface Person {
  readonly role: string;
}

const ADA: CascaderNode<Person> = { value: "ada", label: "Ada", data: { role: "admin" } };
const BOB: CascaderNode<Person> = { value: "bob", label: "Bob" };
const PEOPLE = [ADA, BOB];

/** Hands the test the shared hooks' values, which cannot name `Person`. */
const sharedApi = (): {
  Probe: () => null;
  actions: () => ReturnType<typeof useCascaderActions>;
  renderProps: () => ReturnType<typeof useCascaderRender>;
} => {
  const seen: {
    actions?: ReturnType<typeof useCascaderActions>;
    renderProps?: ReturnType<typeof useCascaderRender>;
  } = {};
  return {
    Probe: (): null => {
      seen.actions = useCascaderActions();
      seen.renderProps = useCascaderRender();
      return null;
    },
    actions: () => {
      if (!seen.actions) throw new Error("not rendered");
      return seen.actions;
    },
    renderProps: () => {
      if (!seen.renderProps) throw new Error("not rendered");
      return seen.renderProps;
    },
  };
};

const commitAndReport = (node: CascaderNode): CascaderNode<Person> | null | undefined => {
  const api = sharedApi();
  const onValueChange = vi.fn<(value: string, details: CascaderChangeDetails<Person>) => void>();
  render(
    <Cascader items={PEOPLE} onValueChange={onValueChange}>
      <api.Probe />
    </Cascader>,
  );
  act(() => api.actions().commit(node));
  const [, details] = onValueChange.mock.lastCall ?? [];
  return details?.node;
};

describe("a node handed to the shared cascader hooks", () => {
  it("is passed on as it is when the cascader holds it", () => {
    expect(commitAndReport(ADA)).toBe(ADA);
  });

  it("takes its data from the cascader, never from outside", () => {
    const outside = { value: "ada", label: "Renamed", data: { role: "forged" } };
    expect(commitAndReport(outside)).toEqual({ value: "ada", label: "Renamed", data: { role: "admin" } });
  });

  it("carries no data when the cascader holds none for it, children included", () => {
    const outside = {
      value: "eve",
      label: "Eve",
      data: { role: "forged" },
      children: [{ value: "ada", label: "Child", data: { role: "forged" } }],
    };
    expect(commitAndReport(outside)).toStrictEqual({
      value: "eve",
      label: "Eve",
      children: [{ value: "ada", label: "Child", data: { role: "admin" } }],
    });
  });

  it("reaches `selectable` with the cascader's data", () => {
    const api = sharedApi();
    const selectable = vi.fn<(node: CascaderNode<Person>) => boolean>((node) => node.data?.role === "admin");
    render(
      <Cascader items={PEOPLE} selectable={selectable}>
        <api.Probe />
      </Cascader>,
    );
    expect(api.actions().isSelectable(ADA)).toBe(true);
    expect(selectable).toHaveBeenLastCalledWith(ADA);
    expect(api.actions().isSelectable({ value: "bob", label: "Bob", data: { role: "admin" } })).toBe(false);
  });

  it("reaches the shared render props with the cascader's data, path included", () => {
    const api = sharedApi();
    const renderItem = vi.fn((node: CascaderNode<Person>) => node.data?.role);
    render(
      <Cascader items={PEOPLE} renderItem={renderItem}>
        <api.Probe />
      </Cascader>,
    );
    const outside = { value: "ada", label: "Ada", data: { role: "forged" } };
    const state = { branch: false, selected: false, disabled: false, depth: 0, count: 0, path: [outside] };
    expect(api.renderProps().renderItem?.(outside, state)).toBe("admin");
    expect(renderItem.mock.calls.at(-1)).toEqual([ADA, { ...state, path: [ADA] }]);
    expect(api.renderProps().renderLabel).toBeUndefined();
  });
});

describe("unmounting a cascader with requests in flight", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("aborts the level, search and resolve requests", async () => {
    const signals = new Map<string, AbortSignal>();
    const pending = (kind: string, context: { signal: AbortSignal }): Promise<CascaderNode[]> => {
      signals.set(kind, context.signal);
      return new Promise<CascaderNode[]>(() => {});
    };
    const { unmount } = render(
      <Cascader
        inline
        items={[]}
        defaultValue="deep"
        defaultInputValue="d"
        searchDebounce={0}
        getChildren={(_node, context: CascaderLoadContext) => pending("level", context)}
        onSearch={(_query, context) => pending("search", context)}
        resolveValue={(_value, context) => pending("resolve", context)}
      />,
    );
    await act(async () => vi.advanceTimersByTimeAsync(10));
    expect([...signals.keys()].toSorted()).toEqual(["level", "resolve", "search"]);
    expect([...signals.values()].map((signal) => signal.aborted)).toEqual([false, false, false]);

    unmount();
    expect([...signals.values()].map((signal) => signal.aborted)).toEqual([true, true, true]);
  });
});
