// @vitest-environment jsdom
// The hydration-safe loading rule: the server and the first client render use the defaults (or the consumer's
// initial preferences), and what the store holds is applied after mount, in one update, without a mismatch.
import {
  createMemoryGridWarnings,
  createDefaultGridPreferences,
  createMemoryGridPreferencesStore,
  serializeGridPreferences,
  type GridPreferences,
  type GridPreferencesStore,
} from "@repo/ui-kit-logic";
import { act, renderHook, waitFor } from "@testing-library/react";
import * as React from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";

import { useGridPreferences, type GridPreferencesState, type UseGridPreferencesOptions } from "../use-grid-preferences";

const USERS = { gridId: "users" };
const COLUMNS = ["name", "email"];
const COMPACT: GridPreferences = { ...createDefaultGridPreferences(USERS), density: "compact" };

/** A store holding `preferences` under the `users` key. */
function storeWith(preferences: GridPreferences): GridPreferencesStore {
  return createMemoryGridPreferencesStore([["users", serializeGridPreferences(preferences)]]);
}

/** A store whose reads wait until `release` is called. */
function slowStore(text: string): { store: GridPreferencesStore; release: () => void } {
  let release = (): void => undefined;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  const base = createMemoryGridPreferencesStore([["users", text]]);
  return {
    store: { ...base, get: async (key: string): Promise<string | null> => ready.then(() => base.get(key)) },
    release: (): void => release(),
  };
}

/** Renders the density and the status, as a grid's toolbar would. */
function Probe(props: {
  readonly store: GridPreferencesStore;
  readonly initialPreferences?: GridPreferences;
}): React.JSX.Element {
  const { preferences, status } = useGridPreferences({
    scope: USERS,
    columnIds: COLUMNS,
    store: props.store,
    initialPreferences: props.initialPreferences,
    warnings: createMemoryGridWarnings(),
  });
  return <span>{`${preferences.density ?? "grid-default"} ${status}`}</span>;
}

/** The hook rendered with options built from `overrides`. */
function renderPreferences(overrides: Partial<UseGridPreferencesOptions>): { result: { current: GridPreferencesState } } {
  return renderHook(() =>
    useGridPreferences({
      scope: USERS,
      columnIds: COLUMNS,
      store: createMemoryGridPreferencesStore(),
      warnings: createMemoryGridWarnings(),
      ...overrides,
    }),
  );
}

let root: Root | undefined;

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = undefined;
  document.body.innerHTML = "";
});

describe("useGridPreferences and hydration", () => {
  it("renders the defaults on the server, whatever the store holds", () => {
    expect(renderToString(<Probe store={storeWith(COMPACT)} />)).toBe("<span>grid-default initial</span>");
  });

  it("hydrates the server markup without a mismatch, then applies the stored preferences", async () => {
    const store = storeWith(COMPACT);
    const container = document.createElement("div");
    container.innerHTML = renderToString(<Probe store={store} />);
    document.body.append(container);
    const recoverableError = vi.fn();
    const consoleError = vi.spyOn(console, "error");

    act(() => {
      root = hydrateRoot(container, <Probe store={store} />, { onRecoverableError: recoverableError });
    });
    await waitFor(() => expect(container.textContent).toBe("compact loaded"));

    expect(recoverableError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("uses the consumer's initial preferences on the server and the first client render", async () => {
    const spacious: GridPreferences = { ...COMPACT, density: "spacious" };
    const container = document.createElement("div");
    container.innerHTML = renderToString(<Probe store={createMemoryGridPreferencesStore()} initialPreferences={spacious} />);
    document.body.append(container);
    const recoverableError = vi.fn();

    expect(container.textContent).toBe("spacious initial");
    act(() => {
      root = hydrateRoot(container, <Probe store={createMemoryGridPreferencesStore()} initialPreferences={spacious} />, {
        onRecoverableError: recoverableError,
      });
    });
    await waitFor(() => expect(container.textContent).toBe("spacious loaded"));
    expect(recoverableError).not.toHaveBeenCalled();
  });
});

describe("useGridPreferences", () => {
  it("reconciles the preferences with the current columns", async () => {
    const saved: GridPreferences = { ...COMPACT, columns: { ...COMPACT.columns, order: ["email", "gone", "name"] } };
    const warnings = createMemoryGridWarnings();
    const { result } = renderPreferences({ store: storeWith(saved), warnings });

    expect(result.current.preferences.columns.order).toEqual(COLUMNS);
    await waitFor(() => expect(result.current.status).toBe("loaded"));
    expect(result.current.preferences.columns.order).toEqual(["email", "name"]);
    expect(warnings.list().map((warning) => warning.code)).toEqual(["unknown-saved-column"]);
  });

  it("keeps the defaults when nothing is saved", async () => {
    const { result } = renderPreferences({});

    await waitFor(() => expect(result.current.status).toBe("loaded"));
    expect(result.current.preferences.density).toBeNull();
  });

  it("saves each change, so the next visit loads it", async () => {
    const store = createMemoryGridPreferencesStore();
    const { result } = renderPreferences({ store });
    await waitFor(() => expect(result.current.status).toBe("loaded"));

    act(() => {
      result.current.update((current) => ({ ...current, density: "compact" }));
    });
    act(() => {
      result.current.update((current) => ({ ...current, pageSize: 50 }));
    });

    expect(result.current.preferences).toMatchObject({ density: "compact", pageSize: 50 });
    await waitFor(async () =>
      expect(JSON.parse((await store.get("users")) ?? "{}")).toMatchObject({ density: "compact", pageSize: 50 }),
    );
  });

  it("never lets a load that resolves late overwrite a change made before it", async () => {
    const { store, release } = slowStore(serializeGridPreferences(COMPACT));
    const { result } = renderPreferences({ store });

    act(() => {
      result.current.update((current) => ({ ...current, density: "spacious" }));
    });
    release();

    await waitFor(() => expect(result.current.status).toBe("loaded"));
    expect(result.current.preferences.density).toBe("spacious");
  });

  it("resets to the defaults and forgets what was saved", async () => {
    const store = storeWith(COMPACT);
    const { result } = renderPreferences({ store });
    await waitFor(() => expect(result.current.preferences.density).toBe("compact"));

    act(() => {
      result.current.reset();
    });

    expect(result.current.preferences.density).toBeNull();
    await waitFor(async () => expect(await store.get("users")).toBeNull());
  });

  it("applies nothing after it unmounts", async () => {
    const { store, release } = slowStore(serializeGridPreferences(COMPACT));
    const consoleError = vi.spyOn(console, "error");
    const { unmount } = renderHook(() => useGridPreferences({ scope: USERS, columnIds: COLUMNS, store }));

    unmount();
    release();
    await act(async () => {
      await Promise.resolve();
    });

    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("keeps the same preferences across renders with an equal list of columns", async () => {
    const { result, rerender } = renderHook(
      ({ columnIds }: { readonly columnIds: readonly string[] }) =>
        useGridPreferences({
          scope: USERS,
          columnIds,
          store: createMemoryGridPreferencesStore(),
          warnings: createMemoryGridWarnings(),
        }),
      { initialProps: { columnIds: ["name", "email"] } },
    );
    await waitFor(() => expect(result.current.status).toBe("loaded"));
    const first = result.current.preferences;

    rerender({ columnIds: ["name", "email"] });
    expect(result.current.preferences).toBe(first);

    rerender({ columnIds: ["name", "email", "role"] });
    expect(result.current.preferences.columns.order).toEqual(["name", "email", "role"]);
  });

  it("throws for duplicate column ids", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation((): void => undefined);

    expect(() => renderPreferences({ columnIds: ["name", "name"] })).toThrow("Two columns have the id");
    consoleError.mockRestore();
  });
});
