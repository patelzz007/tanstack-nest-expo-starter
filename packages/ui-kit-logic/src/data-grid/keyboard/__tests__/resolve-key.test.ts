import { describe, expect, it } from "vite-plus/test";

import { gridPlatformFromName, staticGridPlatform, type GridPlatform } from "../grid-platform";
import type { GridKeyBinding, GridKeyCommand } from "../key-map";
import { resolveGridKey, type GridKeyInput } from "../resolve-key";

const PLATFORMS: readonly GridPlatform[] = ["mac", "other"];

interface Press {
  readonly shift?: boolean;
  readonly ctrl?: boolean;
  readonly meta?: boolean;
  readonly alt?: boolean;
  readonly code?: string;
}

/** A key press as data. */
function press(key: string, modifiers: Press = {}): GridKeyInput {
  return {
    key,
    code: modifiers.code,
    shiftKey: modifiers.shift ?? false,
    ctrlKey: modifiers.ctrl ?? false,
    metaKey: modifiers.meta ?? false,
    altKey: modifiers.alt ?? false,
  };
}

/** The command a press resolves to on a platform. */
function on(platform: GridPlatform, key: string, modifiers: Press = {}): GridKeyCommand | null {
  return resolveGridKey(press(key, modifiers), { platform });
}

describe("the platform", () => {
  it("reads Apple's platforms as mac and everything else as other", () => {
    expect(["MacIntel", "macOS", "iPad", "iPhone", "iPod touch"].map(gridPlatformFromName)).toEqual([
      "mac",
      "mac",
      "mac",
      "mac",
      "mac",
    ]);
    expect(["Win32", "Windows", "Linux x86_64", "Android", ""].map(gridPlatformFromName)).toEqual([
      "other",
      "other",
      "other",
      "other",
      "other",
    ]);
    expect(staticGridPlatform("mac").platform()).toBe("mac");
  });
});

describe("keys that need no modifier, on both platforms", () => {
  for (const platform of PLATFORMS) {
    it(`moves, extends, pages, advances, edits and clears (${platform})`, () => {
      expect(on(platform, "ArrowUp")).toEqual({ type: "move", motion: { unit: "cell", direction: "up" }, extend: false });
      expect(on(platform, "ArrowRight", { shift: true })).toEqual({
        type: "move",
        motion: { unit: "cell", direction: "right" },
        extend: true,
      });
      expect(on(platform, "Home")).toEqual({ type: "move", motion: { unit: "row-start" }, extend: false });
      expect(on(platform, "End", { shift: true })).toEqual({ type: "move", motion: { unit: "row-end" }, extend: true });
      expect(on(platform, "PageDown")).toEqual({ type: "page", direction: "down", extend: false });
      expect(on(platform, "PageUp", { shift: true })).toEqual({ type: "page", direction: "up", extend: true });
      expect(on(platform, "Tab")).toEqual({ type: "advance", direction: "next-column" });
      expect(on(platform, "Tab", { shift: true })).toEqual({ type: "advance", direction: "previous-column" });
      expect(on(platform, "Enter")).toEqual({ type: "advance", direction: "next-row" });
      expect(on(platform, "Enter", { shift: true })).toEqual({ type: "advance", direction: "previous-row" });
      expect(on(platform, "F2")).toEqual({ type: "edit" });
      expect(on(platform, "Escape")).toEqual({ type: "cancel" });
      expect(on(platform, "Delete")).toEqual({ type: "clear" });
      expect(on(platform, "Backspace")).toEqual({ type: "clear" });
      expect(on(platform, " ", { shift: true })).toEqual({ type: "select-rows" });
    });

    it(`types a character to start editing, and leaves other keys alone (${platform})`, () => {
      expect(on(platform, "q")).toEqual({ type: "type", text: "q" });
      expect(on(platform, "Q", { shift: true })).toEqual({ type: "type", text: "Q" });
      expect(on(platform, " ")).toEqual({ type: "type", text: " " });
      expect(on(platform, "😀")).toEqual({ type: "type", text: "😀" });
      expect(on(platform, "F5")).toBeNull();
      expect(on(platform, "Shift", { shift: true })).toBeNull();
    });
  }
});

describe("Windows and Linux shortcuts (Ctrl)", () => {
  it("uses Ctrl for every shortcut", () => {
    expect(on("other", "ArrowDown", { ctrl: true })).toEqual({
      type: "move",
      motion: { unit: "data-edge", direction: "down" },
      extend: false,
    });
    expect(on("other", "ArrowLeft", { ctrl: true, shift: true })).toEqual({
      type: "move",
      motion: { unit: "data-edge", direction: "left" },
      extend: true,
    });
    expect(on("other", "Home", { ctrl: true })).toEqual({ type: "move", motion: { unit: "sheet-start" }, extend: false });
    expect(on("other", "End", { ctrl: true, shift: true })).toEqual({
      type: "move",
      motion: { unit: "sheet-end" },
      extend: true,
    });
    expect(on("other", "a", { ctrl: true })).toEqual({ type: "select-all" });
    expect(on("other", "c", { ctrl: true })).toEqual({ type: "copy" });
    expect(on("other", "x", { ctrl: true })).toEqual({ type: "cut" });
    expect(on("other", "v", { ctrl: true })).toEqual({ type: "paste" });
    expect(on("other", "z", { ctrl: true })).toEqual({ type: "undo" });
    expect(on("other", "y", { ctrl: true })).toEqual({ type: "redo" });
    expect(on("other", "Z", { ctrl: true, shift: true })).toEqual({ type: "redo" });
    expect(on("other", "d", { ctrl: true })).toEqual({ type: "fill", direction: "down" });
    expect(on("other", "r", { ctrl: true })).toEqual({ type: "fill", direction: "right" });
    expect(on("other", " ", { ctrl: true })).toEqual({ type: "select-columns" });
    expect(on("other", "Enter", { ctrl: true })).toEqual({ type: "commit-all" });
  });

  it("ignores the Windows key and Alt alone, and lets AltGr type", () => {
    expect(on("other", "c", { meta: true })).toBeNull();
    expect(on("other", "c", { alt: true })).toBeNull();
    expect(on("other", "@", { ctrl: true, alt: true })).toEqual({ type: "type", text: "@" });
    expect(on("other", "q", { ctrl: true })).toBeNull();
  });

  it("finds a shortcut by its physical key on a keyboard whose letters are not Latin", () => {
    expect(on("other", "я", { ctrl: true, code: "KeyZ" })).toEqual({ type: "undo" });
    expect(on("other", "я", { ctrl: true, code: "KeyQ" })).toBeNull();
  });
});

describe("macOS shortcuts (Cmd)", () => {
  it("uses Cmd for every shortcut", () => {
    expect(on("mac", "ArrowUp", { meta: true })).toEqual({
      type: "move",
      motion: { unit: "data-edge", direction: "up" },
      extend: false,
    });
    expect(on("mac", "Home", { meta: true })).toEqual({ type: "move", motion: { unit: "sheet-start" }, extend: false });
    expect(on("mac", "a", { meta: true })).toEqual({ type: "select-all" });
    expect(on("mac", "c", { meta: true })).toEqual({ type: "copy" });
    expect(on("mac", "z", { meta: true })).toEqual({ type: "undo" });
    expect(on("mac", "z", { meta: true, shift: true })).toEqual({ type: "redo" });
    expect(on("mac", "y", { meta: true })).toEqual({ type: "redo" });
    expect(on("mac", "d", { meta: true })).toEqual({ type: "fill", direction: "down" });
    expect(on("mac", " ", { meta: true })).toEqual({ type: "select-columns" });
    expect(on("mac", "Enter", { meta: true })).toEqual({ type: "commit-all" });
    expect(on("mac", "Enter", { ctrl: true })).toBeNull();
  });

  it("does not take Ctrl for Cmd, and lets Option type", () => {
    expect(on("mac", "c", { ctrl: true })).toBeNull();
    expect(on("mac", "ArrowUp", { ctrl: true })).toBeNull();
    expect(on("mac", "å", { alt: true })).toEqual({ type: "type", text: "å" });
    expect(on("mac", "q", { meta: true })).toBeNull();
  });
});

describe("right to left", () => {
  it("swaps the left and right arrows and keeps the rest", () => {
    const rtl = (key: string, modifiers: Press = {}): GridKeyCommand | null =>
      resolveGridKey(press(key, modifiers), { platform: "other", direction: "rtl" });
    expect(rtl("ArrowLeft")).toEqual({ type: "move", motion: { unit: "cell", direction: "right" }, extend: false });
    expect(rtl("ArrowRight", { ctrl: true })).toEqual({
      type: "move",
      motion: { unit: "data-edge", direction: "left" },
      extend: false,
    });
    expect(rtl("ArrowUp")).toEqual({ type: "move", motion: { unit: "cell", direction: "up" }, extend: false });
    expect(rtl("Home")).toEqual({ type: "move", motion: { unit: "row-start" }, extend: false });
    expect(rtl("c", { ctrl: true })).toEqual({ type: "copy" });
  });
});

describe("another map", () => {
  it("resolves against the bindings it is given", () => {
    const bindings: readonly GridKeyBinding[] = [
      { key: "k", modifier: true, shift: false, command: { type: "copy" }, action: "Copy" },
    ];
    expect(resolveGridKey(press("k", { ctrl: true }), { platform: "other", bindings })).toEqual({ type: "copy" });
    expect(resolveGridKey(press("c", { ctrl: true }), { platform: "other", bindings })).toBeNull();
  });
});
