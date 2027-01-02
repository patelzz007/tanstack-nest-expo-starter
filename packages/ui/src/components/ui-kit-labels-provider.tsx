"use client";

import { loadUiKitLanguagePack, readyUiKitLanguagePack, type UiKitLanguage } from "@repo/ui/lib/labels/language-packs";
import type { UiKitLabelFamily, UiKitLabels, UiKitLabelsOverride } from "@repo/ui/lib/labels/ui-kit-labels";
import * as React from "react";

const UiKitLabelsContext = React.createContext<UiKitLabels | null>(null);

export interface UiKitLabelsProviderProps {
  /** A complete label set — a shipped pack, or one extended with product wording. Keep it a module constant. */
  readonly labels: UiKitLabels;
  readonly children: React.ReactNode;
}

/** Supplies every component below it with its copy (see `UiKitLabels`). Mount once, at the app root. */
export function UiKitLabelsProvider({ labels, children }: UiKitLabelsProviderProps): React.JSX.Element {
  return <UiKitLabelsContext.Provider value={labels}>{children}</UiKitLabelsContext.Provider>;
}

export interface UiKitLanguageProviderProps {
  /** A shipped language pack by name — serializable, so a Server Component layout can choose it. */
  readonly language: UiKitLanguage;
  /**
   * How the app switches language: set its preference and re-render. Optional: without it there is
   * nothing for a language menu to call, so a surface can be fixed to one language.
   */
  readonly onLanguageChange?: ((language: UiKitLanguage) => void) | undefined;
  readonly children: React.ReactNode;
}

/** The language on screen and, when the app allows it, how to change it. */
export interface UiKitLanguageState {
  readonly language: UiKitLanguage;
  readonly chooseLanguage: ((language: UiKitLanguage) => void) | null;
}

const UiKitLanguageContext = React.createContext<UiKitLanguageState | null>(null);

/** A language's labels: at once when its pack is loaded, otherwise once it has (the caller suspends until then). */
function useLanguagePackLabels(language: UiKitLanguage): UiKitLabels {
  const ready = readyUiKitLanguagePack(language);
  if (ready !== undefined) {
    return ready;
  }
  return React.use(loadUiKitLanguagePack(language));
}

/**
 * `UiKitLabelsProvider` with a shipped language pack, and the language for `useUiKitLanguage`. English, and
 * any pack already loaded, is at hand; another pack is loaded on demand and waited for once (`React.use`):
 * on the server that wait ends before the HTML is sent, so the first paint is already in the reader's language.
 */
export function UiKitLanguageProvider({ language, onLanguageChange, children }: UiKitLanguageProviderProps): React.JSX.Element {
  const state = React.useMemo(
    (): UiKitLanguageState => ({ language, chooseLanguage: onLanguageChange ?? null }),
    [language, onLanguageChange],
  );
  const labels = useLanguagePackLabels(language);
  return (
    <UiKitLanguageContext.Provider value={state}>
      <UiKitLabelsProvider labels={labels}>{children}</UiKitLabelsProvider>
    </UiKitLanguageContext.Provider>
  );
}

/** The language on screen and how to change it; `null` outside a `UiKitLanguageProvider` (a bare labels provider). */
export function useUiKitLanguage(): UiKitLanguageState | null {
  return React.useContext(UiKitLanguageContext);
}

/**
 * The nearest `UiKitLabelsProvider`'s copy of one family, or `null` when there is none. For a component that builds
 * its copy outside React (the data grid's features take their English words as options) and lays the language on
 * screen over it when it renders.
 */
export function useUiKitLabelFamily<Family extends UiKitLabelFamily>(family: Family): UiKitLabels[Family] | null {
  return React.useContext(UiKitLabelsContext)?.[family] ?? null;
}

/**
 * A component family's copy: the component's English `defaults`, the nearest `UiKitLabelsProvider`'s strings
 * laid over them, then the component's own `labels` prop (if any). A provider is optional: without one the
 * component reads in English.
 */
export function useUiKitLabels<Family extends UiKitLabelFamily>(
  family: Family,
  defaults: UiKitLabels[Family],
  override?: UiKitLabelsOverride<Family>,
): UiKitLabels[Family] {
  const labels = React.useContext(UiKitLabelsContext);
  return React.useMemo(
    (): UiKitLabels[Family] => ({ ...defaults, ...labels?.[family], ...override }),
    [defaults, family, labels, override],
  );
}
