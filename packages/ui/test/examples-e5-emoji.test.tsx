import { Pattern as Chat } from "@repo/ui/components/examples/c-emoji-picker-2";
import { Pattern as Reactions } from "@repo/ui/components/examples/c-emoji-picker-3";
import { Pattern as PageIcon } from "@repo/ui/components/examples/c-emoji-picker-4";
import { Pattern as Thread } from "@repo/ui/components/examples/c-emoji-picker-5";
import { Pattern as Comments } from "@repo/ui/components/examples/c-emoji-picker-6";
import { Pattern as Kudos } from "@repo/ui/components/examples/c-emoji-picker-7";
import { Pattern as Localized } from "@repo/ui/components/examples/c-emoji-picker-8";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";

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

/** A grid cell of the open picker, once its data has loaded. */
const cell = (name: string | RegExp): Promise<HTMLElement> => screen.findByRole("option", { name });

const closed = (): Promise<void> => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

/** Opens the picker behind a trigger and takes one emoji from it. */
async function pick(user: UserEvent, trigger: string | RegExp, name: string): Promise<void> {
  await user.click(button(trigger));
  // A recent pick is listed twice: under Frequently used and in its own group.
  const match = (await screen.findAllByRole("option", { name })).at(0);
  if (match) await user.click(match);
  await closed();
}

function textField(name: string | RegExp): HTMLInputElement {
  const element = screen.getByRole<HTMLElement>("textbox", { name });
  if (!(element instanceof HTMLInputElement)) throw new Error("expected an input");
  return element;
}

describe("page icon example", () => {
  it("picks a random icon, removes it and adds another", async () => {
    const user = userEvent.setup();
    vi.spyOn(Math, "random").mockReturnValue(0);
    render(<PageIcon />);

    await user.click(button(/Page icon/));
    await waitFor(() => expect(button("Random")).toBeEnabled());
    await user.click(button("Random"));
    await closed();
    expect(button(/Page icon/)).toHaveTextContent("🐶");

    await user.click(button(/Page icon/));
    await user.click(button("Remove"));
    await closed();
    expect(button("Add icon")).toHaveFocus();

    await pick(user, "Add icon", "Bullseye");
    expect(button(/Page icon/)).toHaveTextContent("🎯");
  });

  it("pulls the trigger back by the glyph inset, in either direction", () => {
    const { container } = render(<PageIcon />);
    const trigger = button(/Page icon/);
    const slot = trigger.parentElement;
    const resize = observers.get(trigger);
    expect(resize).toBeDefined();

    const rect = (left: number, right: number): DOMRect => new DOMRect(left, 0, right - left, 10);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return this === trigger ? rect(0, 72) : rect(6, 64);
    });

    act(() => resize?.());
    expect(slot?.style.marginInlineStart).toBe("-6px");

    vi.spyOn(window, "getComputedStyle").mockReturnValue(
      Object.assign(document.createElement("div").style, { direction: "rtl" }),
    );
    act(() => resize?.());
    expect(slot?.style.marginInlineStart).toBe("-8px");

    // With nothing drawn yet there is nothing to measure.
    trigger.replaceChildren();
    act(() => resize?.());
    expect(slot?.style.marginInlineStart).toBe("-8px");
    expect(container).toBeInTheDocument();
  });
});

describe("message reactions example", () => {
  const pill = (name: RegExp): HTMLElement => screen.getByRole("button", { name });

  it("adds, takes back and removes reactions", async () => {
    const user = userEvent.setup();
    render(<Reactions />);
    const announcement = (): HTMLElement => screen.getByRole("status", { hidden: false });

    await user.click(pill(/^party popper, 3 reactions/));
    expect(pill(/^party popper, 2 reactions/)).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Removed your party popper reaction")).toBe(announcement());

    await user.click(pill(/^party popper/));
    expect(screen.getByText("You reacted with party popper")).toBeInTheDocument();

    await user.click(button("Add reaction"));
    const quick = await screen.findByRole("group", { name: "Quick reactions" });
    const fire = within(quick).getByRole("button", { name: /heart/ });
    await waitFor(() => expect(fire).toBeEnabled());
    await user.click(fire);
    await closed();
    const heart = pill(/^red heart, 1 reaction$/);
    expect(heart).toHaveAccessibleDescription("You reacted with red heart");

    // The last reaction on a pill takes the pill with it, and focus moves on.
    await user.click(heart);
    expect(screen.queryByRole("button", { name: /^red heart/ })).not.toBeInTheDocument();
    expect(button("Add reaction")).toHaveFocus();
  });

  it("names a toned pick with its skin tone", async () => {
    window.localStorage.setItem("emoji-picker-skin-tone", "1");
    const user = userEvent.setup();
    render(<Reactions />);
    await user.click(button("Add reaction"));

    await user.click(await cell(/Thumbs up/));
    await closed();

    expect(screen.getByRole("button", { name: /^thumbs up, [a-z-]+ skin tone, 1 reaction$/ })).toBeInTheDocument();
  });
});

describe("team chat example", () => {
  it("inserts emoji at the caret and sends messages", async () => {
    const user = userEvent.setup();
    render(<Chat />);
    const field = textField("Message #launch-crew");
    const log = screen.getByRole("log");

    await user.click(button("Send message"));
    await user.type(field, "Ship{Enter}");
    expect(within(log).getByText("Ship")).toBeInTheDocument();
    expect(field).toHaveValue("");

    // A follow-up joins the group that is already yours.
    await user.type(field, "it");
    await pick(user, /Add emoji/, "Rocket");
    expect(field).toHaveValue("it🚀");
    await user.click(button("Send message"));
    expect(within(log).getByText("it🚀")).toBeInTheDocument();

    fireEvent.change(field, { target: { value: "kept" } });
    fireEvent.keyDown(field, { key: "Enter", isComposing: true });
    fireEvent.keyDown(field, { key: "a" });
    expect(field).toHaveValue("kept");
  });
});

describe("release thread example", () => {
  it("counts the replies and pads an inserted shortcode", async () => {
    const user = userEvent.setup();
    render(<Thread />);
    const field = textField("Reply to thread");
    expect(screen.getByText("3 replies")).toBeInTheDocument();

    await user.click(button("Send reply"));
    await user.type(field, "at");
    await pick(user, /Add emoji/, "Ship it");
    expect(field).toHaveValue("at :shipit: ");

    // Between words already spaced, nothing more is added.
    field.setSelectionRange(2, 2);
    await pick(user, /Add emoji/, "Hotfix");
    expect(field).toHaveValue("at :hotfix: :shipit: ");

    // A space already before the caret is not doubled, and one is added after.
    fireEvent.change(field, { target: { value: "a b" } });
    field.setSelectionRange(2, 2);
    await pick(user, /Add emoji/, "Ship it");
    expect(field).toHaveValue("a :shipit: b");

    await user.type(field, "{Enter}");
    expect(screen.getByText("4 replies")).toBeInTheDocument();
    expect(within(screen.getByRole("log")).getByAltText("Ship it")).toBeInTheDocument();

    fireEvent.change(field, { target: { value: "later" } });
    fireEvent.keyDown(field, { key: "Enter", isComposing: true });
    await user.click(button("Send reply"));
    expect(screen.getByText("5 replies")).toBeInTheDocument();
  });
});

describe("comment box example", () => {
  const field = (): HTMLInputElement => {
    const element = screen.getByRole<HTMLElement>("combobox", { name: "Add a comment" });
    if (!(element instanceof HTMLInputElement)) throw new Error("expected an input");
    return element;
  };
  const suggestions = (): Promise<HTMLElement> => screen.findByRole("listbox", { name: "Emoji suggestions" });
  const selected = (): HTMLElement => screen.getByRole("option", { selected: true });
  const write = (value: string): void => {
    fireEvent.change(field(), { target: { value } });
  };

  it("suggests shortcodes and takes one from the keyboard", async () => {
    render(<Comments />);
    fireEvent.focus(field());
    await suggestions();
    expect(screen.getByText("2 emoji suggestions")).toBeInTheDocument();
    expect(screen.getByText(":fire_engine:")).toBeInTheDocument();
    write("So much cleaner now :tad");
    expect(screen.getByText("1 emoji suggestion")).toBeInTheDocument();
    write("So much cleaner now :fir");
    const first = selected();

    fireEvent.keyDown(field(), { key: "ArrowDown" });
    expect(selected()).not.toBe(first);
    fireEvent.keyDown(field(), { key: "ArrowUp" });
    expect(selected()).toBe(first);
    fireEvent.keyDown(field(), { key: "x" });
    fireEvent.keyDown(field(), { key: "Tab", shiftKey: true });
    fireEvent.keyDown(field(), { key: "Enter", isComposing: true });
    fireEvent.keyDown(field(), { key: "Tab" });

    expect(field()).toHaveValue("So much cleaner now 🔥 ");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("hides on Escape and blur, and takes a clicked suggestion", async () => {
    const user = userEvent.setup();
    render(<Comments />);
    fireEvent.focus(field());
    await suggestions();

    fireEvent.keyDown(field(), { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    write("So much cleaner now :fir");
    expect(screen.getByText(":fire:")).toBeInTheDocument();
    fireEvent.blur(field());
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    fireEvent.focus(field());

    const engine = screen.getByRole("option", { name: /fire engine/i });
    await user.hover(engine);
    expect(engine).toHaveAttribute("aria-selected", "true");
    await user.click(engine);
    expect(field()).toHaveValue("So much cleaner now 🚒 ");
  });

  it("keeps one space after a pick in the middle of the text", async () => {
    render(<Comments />);
    await screen.findByRole("listbox");
    fireEvent.change(field(), { target: { value: "a :fi done", selectionStart: 5 } });
    field().setSelectionRange(5, 5);
    fireEvent.select(field());

    fireEvent.keyDown(field(), { key: "Enter" });

    expect(field()).toHaveValue("a 🔥 done");
  });

  it("converts a finished shortcode and posts the comment", async () => {
    const user = userEvent.setup();
    render(<Comments />);
    await screen.findByRole("listbox");

    write("nice :nothing:");
    expect(field()).toHaveValue("nice :nothing:");
    write("nice :rocket:");
    expect(field()).toHaveValue("nice 🚀");

    write("nice :fire");
    fireEvent.keyDown(field(), { key: "Enter", ctrlKey: true });
    const log = screen.getByRole("log");
    expect(within(log).getByText("nice :fire")).toBeInTheDocument();

    write("again");
    fireEvent.keyDown(field(), { key: "Enter", metaKey: true });
    expect(within(log).getByText("again")).toBeInTheDocument();
    fireEvent.keyDown(field(), { key: "Enter" });

    // An empty post sends the writer back to the field.
    await user.click(button("Post comment"));
    expect(field()).toHaveFocus();
  });

  it("adds a picked emoji where the caret is", async () => {
    const user = userEvent.setup();
    render(<Comments />);
    await screen.findByRole("listbox");
    write("done");

    await pick(user, /Add emoji/, "Rocket");

    expect(field()).toHaveValue("done🚀");
  });
});

describe("kudos example", () => {
  const note = (): HTMLTextAreaElement => {
    const element = screen.getByRole<HTMLElement>("textbox", { name: "Kudos for Daniel Kim" });
    if (!(element instanceof HTMLTextAreaElement)) throw new Error("expected a textarea");
    return element;
  };

  it("spaces emoji off the words around them, sends and undoes", async () => {
    const user = userEvent.setup();
    render(<Kudos />);
    expect(button("Send kudos")).toBeDisabled();

    await user.type(note(), "Great.work");
    note().setSelectionRange(6, 6);
    await pick(user, /Add emoji/, "Party popper");
    expect(note()).toHaveValue("Great. 🎉 work");

    note().setSelectionRange(0, 0);
    await pick(user, /Add emoji/, "Bullseye");
    expect(note()).toHaveValue("🎯 Great. 🎉 work");

    note().setSelectionRange(note().value.length, note().value.length);
    await pick(user, /Add emoji/, "Bullseye");
    expect(note()).toHaveValue("🎯 Great. 🎉 work 🎯");

    await user.click(button("Send kudos"));
    await waitFor(() => expect(screen.getByText("Posted in #platform")).toHaveFocus());

    await user.click(button("Undo"));
    await waitFor(() => expect(note()).toHaveFocus());
    expect(note()).toHaveValue("🎯 Great. 🎉 work 🎯");
  });
});

describe("a field that reports no selection", () => {
  const selections: ("selectionStart" | "selectionEnd")[] = ["selectionStart", "selectionEnd"];
  const noSelection = (): void => {
    for (const property of selections) {
      vi.spyOn(HTMLInputElement.prototype, property, "get").mockReturnValue(null);
    }
  };

  it("appends to the team chat draft", async () => {
    const user = userEvent.setup();
    render(<Chat />);
    const field = textField("Message #launch-crew");
    fireEvent.change(field, { target: { value: "go" } });
    noSelection();

    await pick(user, /Add emoji/, "Rocket");

    expect(field).toHaveValue("go🚀");
  });

  it("appends to the thread reply", async () => {
    const user = userEvent.setup();
    render(<Thread />);
    const field = textField("Reply to thread");
    fireEvent.change(field, { target: { value: "go" } });
    noSelection();

    await pick(user, /Add emoji/, "Ship it");

    expect(field).toHaveValue("go :shipit: ");
  });

  it("appends to the comment and reads shortcodes to its end", async () => {
    const user = userEvent.setup();
    render(<Comments />);
    await screen.findByRole("listbox");
    const field = screen.getByRole("combobox", { name: "Add a comment" });
    noSelection();

    fireEvent.change(field, { target: { value: "go :rocket:" } });
    expect(field).toHaveValue("go 🚀");
    await pick(user, /Add emoji/, "Rocket");
    expect(field).toHaveValue("go 🚀🚀");

    // With no selection to read, the caret counts as the start of the field.
    fireEvent.change(field, { target: { value: ":fire" } });
    fireEvent.focusIn(field);
    fireEvent.keyUp(field, { key: "a" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});

describe("localized status example", () => {
  it("switches language and clears the search", async () => {
    const user = userEvent.setup();
    render(<Localized />);
    await user.type(screen.getByRole("combobox", { name: "Emoji suchen" }), "x");
    await waitFor(() => expect(screen.getByText("Keine Emojis gefunden")).toBeInTheDocument());

    await user.selectOptions(screen.getByRole("combobox", { name: "Sprache" }), "fr");
    expect(screen.getByRole("combobox", { name: "Rechercher un emoji" })).toHaveValue("");
    await user.type(screen.getByRole("combobox", { name: "Rechercher un emoji" }), "fire");
    await waitFor(() => expect(screen.getByText("2 emojis trouvés")).toBeInTheDocument());
    await user.clear(screen.getByRole("combobox", { name: "Rechercher un emoji" }));
    await user.type(screen.getByRole("combobox", { name: "Rechercher un emoji" }), "rocket");
    await waitFor(() => expect(screen.getByText("1 emoji trouvé")).toBeInTheDocument());
    await user.click(await cell("Rocket"));
    expect(screen.getByText("Sélection : rocket", { exact: false })).toBeInTheDocument();

    await user.selectOptions(screen.getByRole("combobox", { name: "Langue" }), "de");
    const german = screen.getByRole("combobox", { name: "Emoji suchen" });
    await user.type(german, "fire");
    await waitFor(() => expect(screen.getByText("2 Emojis gefunden")).toBeInTheDocument());
    await user.clear(german);
    await user.type(german, "rocket");
    await waitFor(() => expect(screen.getByText("1 Emoji gefunden")).toBeInTheDocument());
    await user.click(await cell("Rocket"));
    expect(screen.getByText("rocket ausgewählt", { exact: false })).toBeInTheDocument();

    await user.selectOptions(screen.getByRole("combobox", { name: "Sprache" }), "ja");
    const japanese = screen.getByRole("combobox", { name: "絵文字を検索" });
    await user.type(japanese, "fire");
    await waitFor(() => expect(screen.getByText("2件の絵文字")).toBeInTheDocument());
    await user.clear(japanese);
    await user.click(await cell("Rocket"));
    expect(screen.getByText("rocketを選択しました", { exact: false })).toBeInTheDocument();

    await user.selectOptions(screen.getByRole("combobox", { name: "言語" }), "en");
    expect(screen.getByText("Status emoji")).toBeInTheDocument();
  });
});
