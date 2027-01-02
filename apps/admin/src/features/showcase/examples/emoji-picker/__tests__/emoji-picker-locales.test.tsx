import type { EmojiPickerData } from "@repo/ui/lib/emoji-picker/data";
// @vitest-environment jsdom
// The localized emoji picker example (c-emoji-picker-8): each language counts results with its own plural rule
// and announces a pick in its own word order; the language switch, the kit's Select, lists each language under its
// own name and lang, switches on a pick, returns focus to itself, opens from the keyboard and passes an axe scan.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { EmojiPicker8Example, LOCALES } from "@/features/showcase/examples/emoji-picker/emoji-picker-8";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

const SAMPLE: EmojiPickerData = {
  locale: "de",
  categories: {},
  emojis: [
    {
      id: "1F600",
      emoji: "😀",
      label: "grinsendes Gesicht",
      tags: ["Gesicht"],
      shortcodes: ["grinning"],
      category: "smileys",
      version: 1,
    },
  ],
};

vi.mock(
  "@repo/ui/lib/emoji-picker/data",
  async (importOriginal: () => Promise<typeof import("@repo/ui/lib/emoji-picker/data")>) => ({
    ...(await importOriginal()),
    loadEmojiPickerData: (): Promise<EmojiPickerData> => Promise.resolve(SAMPLE),
  }),
);

afterEach((): void => {
  cleanup();
});

/** A language's result count, or undefined when that language keeps the picker's English default. */
function resultCount(locale: keyof typeof LOCALES, count: number): string | undefined {
  return LOCALES[locale].i18n?.functions?.formatResultCount?.(count);
}

/** A language's pick announcement, or undefined when that language keeps the picker's English default. */
function selected(locale: keyof typeof LOCALES, label: string): string | undefined {
  return LOCALES[locale].i18n?.functions?.formatSelected?.(label);
}

describe("the localized emoji picker's copy", () => {
  it("counts results with each language's plural rule", () => {
    expect([resultCount("de", 1), resultCount("de", 3)]).toEqual(["1 Emoji gefunden", "3 Emojis gefunden"]);
    expect([resultCount("fr", 1), resultCount("fr", 2)]).toEqual(["1 emoji trouvé", "2 emojis trouvés"]);
    expect(resultCount("ja", 4)).toBe("4件の絵文字");
    expect(resultCount("en", 4)).toBeUndefined();
  });

  it("announces a pick in each language's word order", () => {
    expect(selected("de", "Katze")).toBe("Katze ausgewählt");
    expect(selected("fr", "chat")).toBe("Sélection : chat");
    expect(selected("ja", "猫")).toBe("猫を選択しました");
  });
});

/** Presses `option` the way a mouse does: Base UI's select commits only a click that started on the item. */
function pick(option: HTMLElement): void {
  fireEvent.pointerDown(option, { pointerType: "mouse", button: 0, isPrimary: true });
  fireEvent.click(option);
}

describe("the localized emoji picker's language switch", () => {
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("lists each language under its own name and lang, switches to the pick, and returns focus to the select", async () => {
    render(<EmojiPicker8Example />, { wrapper: UiKitTestProviders });
    const german = screen.getByRole("combobox", { name: LOCALES.de.language });
    expect(german.textContent).toContain(LOCALES.de.name);

    fireEvent.click(german);
    const names = screen.getAllByRole("option").map((option: HTMLElement): string => `${option.lang}:${option.textContent}`);
    expect(names).toEqual(["en:English", "de:Deutsch", "fr:Français", "ja:日本語"]);

    pick(screen.getByRole("option", { name: LOCALES.fr.name }));
    const french = screen.getByRole("combobox", { name: LOCALES.fr.language });
    expect(french.textContent).toContain(LOCALES.fr.name);
    expect(screen.getByText(LOCALES.fr.title)).toBeTruthy();
    await waitFor((): void => {
      expect(document.activeElement).toBe(french);
    });
    expect(errors).not.toHaveBeenCalled();
  });

  it("opens from the keyboard and has no axe violations", async () => {
    const { container } = render(<EmojiPicker8Example />, { wrapper: UiKitTestProviders });
    const select = screen.getByRole("combobox", { name: LOCALES.de.language });

    select.focus();
    fireEvent.keyDown(select, { key: "ArrowDown" });
    expect(select.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(select, { key: "Escape" });
    await waitFor((): void => {
      expect(select.getAttribute("aria-expanded")).toBe("false");
    });

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
