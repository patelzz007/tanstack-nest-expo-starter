import type * as CardModule from "@repo/ui/components/card";
import type * as EmojiPickerModule from "@repo/ui/components/emoji-picker";
/*
 * A ref is null until something attaches it, and each example checks for that. The components
 * the refs are handed to are wrapped here to drop them, so each example runs with a null ref.
 */
import { Pattern as Chat } from "@repo/ui/components/examples/c-emoji-picker-2";
import { Pattern as PageIcon } from "@repo/ui/components/examples/c-emoji-picker-4";
import { Pattern as Thread } from "@repo/ui/components/examples/c-emoji-picker-5";
import { Pattern as Comments } from "@repo/ui/components/examples/c-emoji-picker-6";
import { Pattern as Kudos } from "@repo/ui/components/examples/c-emoji-picker-7";
import type * as InputGroupModule from "@repo/ui/components/input-group";
import type * as TextareaModule from "@repo/ui/components/textarea";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { createElement, type ComponentProps, type JSX } from "react";

/** The page icon's trigger renders nothing while this is set, leaving its slot empty. */
const trigger = vi.hoisted(() => ({ hidden: false }));

vi.mock("@repo/ui/components/card", async (importOriginal) => {
  const actual = await importOriginal<typeof CardModule>();
  return {
    ...actual,
    CardContent: (props: ComponentProps<typeof actual.CardContent>): JSX.Element =>
      createElement(actual.CardContent, { ...props, ref: undefined }),
  };
});

vi.mock("@repo/ui/components/input-group", async (importOriginal) => {
  const actual = await importOriginal<typeof InputGroupModule>();
  return {
    ...actual,
    InputGroupInput: (props: ComponentProps<typeof actual.InputGroupInput>): JSX.Element =>
      createElement(actual.InputGroupInput, { ...props, ref: undefined }),
  };
});

vi.mock("@repo/ui/components/textarea", async (importOriginal) => {
  const actual = await importOriginal<typeof TextareaModule>();
  return {
    ...actual,
    Textarea: (props: ComponentProps<typeof actual.Textarea>): JSX.Element =>
      createElement(actual.Textarea, { ...props, ref: undefined }),
  };
});

vi.mock("@repo/ui/components/emoji-picker", async (importOriginal) => {
  const actual = await importOriginal<typeof EmojiPickerModule>();
  return {
    ...actual,
    EmojiPickerTrigger: (props: ComponentProps<typeof actual.EmojiPickerTrigger>): JSX.Element | null =>
      trigger.hidden ? null : createElement(actual.EmojiPickerTrigger, props),
  };
});

interface Row {
  hexcode: string;
  emoji: string;
  label: string;
  group: number;
  order: number;
  version: number;
  tags?: string[];
  skins?: { emoji: string; tone: number; version: number }[];
}

const skins = (glyph: string): Row["skins"] => [1, 2, 3, 4, 5].map((tone) => ({ emoji: `${glyph}${tone}`, tone, version: 1 }));

const row = (hexcode: string, glyph: string, label: string, group: number): Row => ({
  hexcode,
  emoji: glyph,
  label,
  group,
  order: 0,
  version: 1,
});

const ROWS: Row[] = [
  row("1F602", "😂", "face with tears of joy", 0),
  { ...row("1F44D", "👍", "thumbs up", 1), skins: skins("👍") },
  { ...row("1F64F", "🙏", "folded hands", 1), skins: skins("🙏") },
  row("1F440", "👀", "eyes", 1),
  row("1F436", "🐶", "dog face", 3),
  row("1F34E", "🍎", "red apple", 4),
  row("1F525", "🔥", "fire", 5),
  row("1F692", "🚒", "fire engine", 5),
  row("1F680", "🚀", "rocket", 5),
  row("1F389", "🎉", "party popper", 6),
  row("1F3AF", "🎯", "bullseye", 6),
  row("1F4A1", "💡", "light bulb", 7),
  row("2764", "❤️", "red heart", 8),
].map((entry, order) => ({ ...entry, order }));

// The fire engine has no shortcode, so it is suggested under its name.
const SHORTCODES = { "1F525": ["fire", "flame"], "1F680": "rocket", "1F389": "tada" };

/** Every observer's callback by what it watches, so a test can report a resize. */
const observers = new Map<Element, () => void>();

class ReportingObserver {
  public constructor(private readonly report: () => void) {}
  public observe(target: Element): void {
    observers.set(target, this.report);
  }
  public unobserve(): void {}
  public disconnect(): void {}
}

vi.mock("@repo/ui/lib/emoji-picker/bundled-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@repo/ui/lib/emoji-picker/bundled-data")>()),
  loadBundledEmojiData: () => Promise.resolve(ROWS),
  loadBundledEmojiMessages: () => Promise.resolve({}),
  loadBundledEmojiShortcodes: () => Promise.resolve(SHORTCODES),
}));

beforeEach(() => {
  window.localStorage.clear();
  observers.clear();
  vi.stubGlobal("ResizeObserver", ReportingObserver);
});

afterEach(() => {
  vi.restoreAllMocks();
});

const button = (name: string | RegExp): HTMLElement => screen.getByRole("button", { name });

const closed = (): Promise<void> => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

/** Opens the picker behind a trigger and takes one emoji from it. */
async function pick(user: UserEvent, opener: string | RegExp, name: string): Promise<void> {
  await user.click(button(opener));
  // A recent pick is listed twice: under Frequently used and in its own group.
  const match = (await screen.findAllByRole("option", { name })).at(0);
  if (match) await user.click(match);
  await closed();
}

describe("emoji examples with nothing behind their refs", () => {
  beforeEach(() => {
    trigger.hidden = false;
  });

  it("sends chat messages but cannot insert or scroll", async () => {
    const user = userEvent.setup();
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(900);
    render(<Chat />);
    const field = screen.getByRole("textbox", { name: "Message #launch-crew" });

    await user.type(field, "hello");
    await pick(user, /emoji/i, "Party popper");
    expect(field).toHaveValue("hello");

    await user.type(field, "{Enter}");
    expect(screen.getByText("hello")).toBeInTheDocument();
    expect(screen.getByRole("log").scrollTop).toBe(0);
  });

  it("observes nothing when the page icon slot is empty", () => {
    trigger.hidden = true;

    render(<PageIcon />);

    expect(screen.getByRole("heading", { name: "Q4 planning" })).toBeInTheDocument();
    expect(observers.size).toBe(0);
  });

  it("leaves the reply draft alone when an emoji is picked", async () => {
    const user = userEvent.setup();
    render(<Thread />);
    const field = screen.getByRole("textbox", { name: "Reply to thread" });

    await user.type(field, "at");
    await pick(user, /Add emoji/, "Party popper");

    expect(field).toHaveValue("at");
  });

  it("leaves the comment alone when an emoji is picked", async () => {
    const user = userEvent.setup();
    render(<Comments />);
    const field = screen.getByRole("combobox", { name: "Add a comment" });
    const draft = field.getAttribute("value") ?? "";

    await pick(user, /Add emoji/, "Party popper");

    expect(field).toHaveValue(draft);
  });

  it("leaves the kudos note alone when an emoji is picked", async () => {
    const user = userEvent.setup();
    render(<Kudos />);
    const field = screen.getByRole("textbox", { name: "Kudos for Daniel Kim" });

    await user.type(field, "Thanks");
    await pick(user, /Add emoji/, "Party popper");

    expect(field).toHaveValue("Thanks");
  });
});
