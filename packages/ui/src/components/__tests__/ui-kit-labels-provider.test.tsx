import {
  UiKitLabelsProvider,
  UiKitLanguageProvider,
  useUiKitLabelFamily,
  useUiKitLabels,
  useUiKitLanguage,
} from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { UI_KIT_LABELS_EN } from "@repo/ui/lib/labels/en";
import { loadUiKitLanguagePack, UI_KIT_LANGUAGES } from "@repo/ui/lib/labels/language-packs";
import type { DialogLabels, UiKitLabels } from "@repo/ui/lib/labels/ui-kit-labels";
import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import * as React from "react";

const DEFAULTS: DialogLabels = { close: "Close" };
const CUSTOM: UiKitLabels = { ...UI_KIT_LABELS_EN, dialog: { close: "Schließen" } };
const OVERRIDE: DialogLabels = { close: "Fermer" };

function CloseLabel({ override }: { readonly override?: DialogLabels }): React.JSX.Element {
  const labels = useUiKitLabels("dialog", DEFAULTS, override);
  return <span>{labels.close}</span>;
}

function LanguageName(): React.JSX.Element {
  const state = useUiKitLanguage();
  return (
    <button type="button" onClick={(): void => state?.chooseLanguage?.("ms")}>
      {state === null ? "no language" : `${state.language}:${state.chooseLanguage === null ? "fixed" : "switchable"}`}
    </button>
  );
}

function suspended(language: "ms" | "ta" | "en"): React.JSX.Element {
  return (
    <React.Suspense fallback={<span>loading</span>}>
      <UiKitLanguageProvider language={language}>
        <CloseLabel />
      </UiKitLanguageProvider>
    </React.Suspense>
  );
}

describe("useUiKitLabels", () => {
  it("reads in the component's English defaults without a provider", (): void => {
    render(<CloseLabel />);

    expect(screen.getByText("Close")).toBeInTheDocument();
  });

  it("reads its family from the nearest provider", (): void => {
    render(
      <UiKitLabelsProvider labels={CUSTOM}>
        <CloseLabel />
      </UiKitLabelsProvider>,
    );

    expect(screen.getByText("Schließen")).toBeInTheDocument();
  });

  it("lays the component's own labels over the provider's", (): void => {
    render(
      <UiKitLabelsProvider labels={CUSTOM}>
        <CloseLabel override={OVERRIDE} />
      </UiKitLabelsProvider>,
    );

    expect(screen.getByText("Fermer")).toBeInTheDocument();
  });

  it("returns the same object while nothing changed", (): void => {
    const { result, rerender } = renderHook((): DialogLabels => useUiKitLabels("dialog", DEFAULTS));
    const first = result.current;
    rerender();

    expect(result.current).toBe(first);
  });
});

describe("UiKitLanguageProvider", () => {
  it("shows the fallback while a pack loads, then that language", async (): Promise<void> => {
    render(suspended("ta"));
    expect(screen.getByText("loading")).toBeInTheDocument();
    cleanup();

    await act(async (): Promise<void> => {
      render(suspended("ms"));
      await loadUiKitLanguagePack("ms");
    });
    expect(screen.getByText(UI_KIT_LANGUAGE_PACKS.ms.dialog.close)).toBeInTheDocument();
  });

  it("shows English without waiting", (): void => {
    render(suspended("en"));

    expect(screen.queryByText("loading")).toBeNull();
    expect(screen.getByText("Close")).toBeInTheDocument();
  });

  it("tells a language menu the language and how to change it", (): void => {
    const onLanguageChange = vi.fn();
    render(
      <UiKitLanguageProvider language="en" onLanguageChange={onLanguageChange}>
        <LanguageName />
      </UiKitLanguageProvider>,
    );

    act((): void => screen.getByRole("button", { name: "en:switchable" }).click());

    expect(onLanguageChange).toHaveBeenCalledWith("ms");
  });

  it("is fixed without a change handler and absent outside a language provider", (): void => {
    render(
      <>
        <UiKitLanguageProvider language="en">
          <LanguageName />
        </UiKitLanguageProvider>
        <LanguageName />
      </>,
    );

    expect(screen.getByRole("button", { name: "en:fixed" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "no language" })).toBeInTheDocument();
  });

  it("loads each pack once, with that language's words", async (): Promise<void> => {
    for (const language of UI_KIT_LANGUAGES) {
      expect(loadUiKitLanguagePack(language)).toBe(loadUiKitLanguagePack(language));
      const loaded = await loadUiKitLanguagePack(language);
      expect(loaded.dialog.close).toBe(UI_KIT_LANGUAGE_PACKS[language].dialog.close);
      expect(loaded.cascader.itemCount(3)).toBe(UI_KIT_LANGUAGE_PACKS[language].cascader.itemCount(3));
    }
  });
});

describe("useUiKitLabelFamily", () => {
  it("is null without a provider, so a component keeps the words it was built with", (): void => {
    const { result } = renderHook(() => useUiKitLabelFamily("dataGrid"));
    expect(result.current).toBeNull();
  });

  it("is the nearest provider's family, as the pack binds it", (): void => {
    const wrapper = ({ children }: { readonly children: React.ReactNode }): React.JSX.Element => (
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>{children}</UiKitLabelsProvider>
    );
    const { result } = renderHook(() => useUiKitLabelFamily("dataGrid"), { wrapper });
    expect(result.current).toBe(UI_KIT_LANGUAGE_PACKS.ms.dataGrid);
  });
});
