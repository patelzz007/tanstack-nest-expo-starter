// @vitest-environment jsdom
// The emoji picker examples' own handlers: the chat sends nothing for an empty draft and groups my consecutive
// messages (c-emoji-picker-2), the page icon can be replaced at random or removed (c-emoji-picker-4), and the kudos
// note's Send moves focus to the confirmation while Undo brings the draft back with the caret at its end
// (c-emoji-picker-7).
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { EmojiPicker2Example } from "@/features/showcase/examples/emoji-picker/emoji-picker-2";
import { EmojiPicker4Example } from "@/features/showcase/examples/emoji-picker/emoji-picker-4";
import { EmojiPicker7Example } from "@/features/showcase/examples/emoji-picker/emoji-picker-7";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

const NOTE = "Thanks for the review";
const BUTTON_BOX = DOMRect.fromRect({ x: 0, y: 0, width: 100, height: 32 });
const GLYPH_BOX = DOMRect.fromRect({ x: 10, y: 4, width: 70, height: 24 });
/** The trigger names the stored emoji itself until the emoji data has loaded, and by its label from then on. */
const STORED_ICON = /^Page icon: (?:🎯|Bullseye)$/u;

/** A writing direction and the inline-start pull it should produce. */
interface DirectionCase {
  readonly direction: "ltr" | "rtl";
  readonly pull: string;
}

beforeEach((): void => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame"] });
});

afterEach((): void => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function nextFrame(): void {
  act((): void => {
    vi.runAllTimers();
  });
}

function noteField(): HTMLTextAreaElement {
  const field = screen.getByRole("textbox", { name: "Kudos for Daniel Kim" });
  if (!(field instanceof HTMLTextAreaElement)) {
    throw new Error("the note is a textarea");
  }
  return field;
}

/** The page icon's trigger while it still shows the stored emoji. */
function storedIconTrigger(): HTMLElement {
  const [trigger] = screen.getAllByRole("button", { name: STORED_ICON });
  if (trigger === undefined) {
    throw new Error("the page has a stored icon");
  }
  return trigger;
}

describe("EmojiPicker7Example", () => {
  installJsdomUiShims();

  it("focuses the confirmation after Send, and Undo restores the draft with the caret at its end", () => {
    render(<EmojiPicker7Example />, { wrapper: UiKitTestProviders });
    fireEvent.change(noteField(), { target: { value: NOTE } });

    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: "Send kudos" }));
    });
    nextFrame();
    expect(document.activeElement?.textContent).toContain("Posted in #platform");

    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    });
    nextFrame();
    const field = noteField();
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe(NOTE);
    expect(field.selectionStart).toBe(NOTE.length);
  });
});

describe("EmojiPicker2Example", () => {
  installJsdomUiShims();

  it("sends nothing for an empty draft, and runs two of my messages together in one group", () => {
    render(<EmojiPicker2Example />, { wrapper: UiKitTestProviders });
    const log = screen.getByRole("log", { name: "Messages in #launch-crew" });
    const send = screen.getByRole("button", { name: "Send message" });
    const before = log.textContent;

    act((): void => {
      fireEvent.click(send);
    });
    expect(log.textContent).toBe(before);

    const field = screen.getByRole("textbox", { name: "Message #launch-crew" });
    for (const message of ["Ship it", "Tomorrow morning"]) {
      fireEvent.change(field, { target: { value: message } });
      act((): void => {
        fireEvent.click(send);
      });
    }
    // One new group headed "Just now", holding both lines.
    expect(screen.getAllByText("Just now")).toHaveLength(1);
    expect(screen.getByText("Ship it")).toBeTruthy();
    expect(screen.getByText("Tomorrow morning")).toBeTruthy();
  });
});

describe("EmojiPicker4Example", () => {
  installJsdomUiShims();

  // Random stays disabled until the emoji data has loaded, so this waits for it. The generic test that presses every
  // control does not, and whether it reaches the handler depends on how fast the data arrives.
  it("swaps the page icon for a random emoji once the emoji have loaded", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    render(<EmojiPicker4Example />, { wrapper: UiKitTestProviders });
    const trigger = storedIconTrigger();
    act((): void => {
      fireEvent.click(trigger);
    });
    const random = screen.getByRole("button", { name: "Random" });
    await waitFor((): void => {
      expect(random.hasAttribute("disabled")).toBe(false);
    });

    act((): void => {
      fireEvent.click(random);
    });

    expect(screen.queryByRole("button", { name: STORED_ICON })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add icon" })).toBeNull();
  });

  it("removes the page icon, leaving the Add icon button and the plain document glyph", () => {
    render(<EmojiPicker4Example />, { wrapper: UiKitTestProviders });
    const trigger = storedIconTrigger();
    act((): void => {
      fireEvent.click(trigger);
    });
    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    });
    expect(screen.getByRole("button", { name: "Add icon" })).toBeTruthy();
  });

  it.each<DirectionCase>([
    { direction: "ltr", pull: "-10px" },
    { direction: "rtl", pull: "-20px" },
  ])("pulls the trigger so its glyph, not its box, sits on the title's $direction edge", ({ direction, pull }) => {
    // The button box spans 0–100px and the glyph inside it 10–80px: 10px of padding at the start, 20px at the end.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function measure(this: Element): DOMRect {
      return this.matches("svg, [data-slot=emoji-picker-value]") ? GLYPH_BOX : BUTTON_BOX;
    });
    render(
      <div style={{ direction }}>
        <EmojiPicker4Example />
      </div>,
      { wrapper: UiKitTestProviders },
    );
    const trigger = storedIconTrigger();

    expect(trigger.parentElement?.style.marginInlineStart).toBe(pull);
  });
});
