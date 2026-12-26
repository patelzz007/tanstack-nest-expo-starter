import { Pattern as Checkbox16 } from "@repo/ui/components/examples/c-checkbox-16";
import { Pattern as Dialog1 } from "@repo/ui/components/examples/c-dialog-1";
import { Pattern as Dialog5 } from "@repo/ui/components/examples/c-dialog-5";
import { Pattern as InputGroup11 } from "@repo/ui/components/examples/c-input-group-11";
import { Pattern as InputGroup12 } from "@repo/ui/components/examples/c-input-group-12";
import { Pattern as InputGroup17 } from "@repo/ui/components/examples/c-input-group-17";
import { Pattern as InputGroup18 } from "@repo/ui/components/examples/c-input-group-18";
import { Pattern as InputGroup19 } from "@repo/ui/components/examples/c-input-group-19";
import { Pattern as InputGroup21 } from "@repo/ui/components/examples/c-input-group-21";
import { Pattern as InputGroup29 } from "@repo/ui/components/examples/c-input-group-29";
import { Pattern as InputGroup32 } from "@repo/ui/components/examples/c-input-group-32";
import { Pattern as InputGroup33 } from "@repo/ui/components/examples/c-input-group-33";
import { Pattern as InputGroup35 } from "@repo/ui/components/examples/c-input-group-35";
import { Pattern as InputGroup36 } from "@repo/ui/components/examples/c-input-group-36";
import { Pattern as InputGroup37 } from "@repo/ui/components/examples/c-input-group-37";
import { Pattern as InputGroup38 } from "@repo/ui/components/examples/c-input-group-38";
import { Pattern as InputGroup39 } from "@repo/ui/components/examples/c-input-group-39";
import { Pattern as InputGroup40 } from "@repo/ui/components/examples/c-input-group-40";
import { Pattern as Resizable10 } from "@repo/ui/components/examples/c-resizable-10";
import { Pattern as Sidebar1 } from "@repo/ui/components/examples/c-sidebar-1";
import { Pattern as Sidebar3 } from "@repo/ui/components/examples/c-sidebar-3";
import { Pattern as Sidebar5 } from "@repo/ui/components/examples/c-sidebar-5";
import { Pattern as Slider5 } from "@repo/ui/components/examples/c-slider-5";
import { Pattern as Slider7 } from "@repo/ui/components/examples/c-slider-7";
import { Pattern as Slider8 } from "@repo/ui/components/examples/c-slider-8";
import { Pattern as Slider11 } from "@repo/ui/components/examples/c-slider-11";
import { Pattern as Slider12 } from "@repo/ui/components/examples/c-slider-12";
import { TooltipProvider } from "@repo/ui/components/tooltip";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import type { JSX } from "react";

function show(Example: () => JSX.Element): HTMLElement {
  return render(
    <TooltipProvider>
      <Example />
    </TooltipProvider>,
  ).container;
}

function button(name: string | RegExp): HTMLElement {
  return screen.getByRole("button", { name });
}

/** Opens a menu from its trigger and picks one entry. */
async function pick(user: UserEvent, trigger: HTMLElement, entry: string): Promise<void> {
  await user.click(trigger);
  await user.click(await screen.findByRole("menuitem", { name: entry }));
  await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
}

afterEach(() => {
  vi.useRealTimers();
});

describe("permission tree", () => {
  it("cascades a group to its leaves and marks a partial group", async () => {
    const user = userEvent.setup();
    show(Checkbox16);
    const boxes = screen.getAllByRole("checkbox");
    const states = (): (string | null)[] => boxes.map((box) => box.getAttribute("aria-checked"));
    const root = boxes.slice(0, 1);

    for (const box of root) {
      await user.click(box);
    }
    const all = states();
    expect(new Set(all).size).toBe(1);
    for (const box of root) {
      await user.click(box);
    }
    expect(states()).not.toEqual(all);
    for (const box of boxes.slice(-1)) {
      await user.click(box);
    }

    expect(states()).toContain("mixed");
  });
});

const profileDialogs: [string, () => JSX.Element, RegExp][] = [
  ["basic", Dialog1, /basic dialog/i],
  ["custom close", Dialog5, /custom close button/i],
];

describe("profile dialogs", () => {
  it.each(profileDialogs)("saves the %s form into the next opening", async (_, Example, name) => {
    const user = userEvent.setup();
    show(Example);
    await user.click(button(name));
    const field = within(await screen.findByRole("dialog")).getByLabelText("Name");
    await user.clear(field);
    await user.type(field, "Ada");

    await user.click(button("Save changes"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await user.click(button(name));

    expect(within(await screen.findByRole("dialog")).getByLabelText("Name")).toHaveValue("Ada");
  });
});

const copyFields: [string, () => JSX.Element][] = [
  ["share link", InputGroup11],
  ["component name", InputGroup21],
];

describe("copy buttons", () => {
  it.each(copyFields)("announces that the %s was copied", async (_, Example) => {
    const user = userEvent.setup();
    const { toast } = await import("sonner");
    const success = vi.spyOn(toast, "success");
    show(Example);

    await user.click(button("Copy"));

    expect(success).toHaveBeenLastCalledWith("Copied to clipboard");
    success.mockRestore();
  });
});

const menus: [string, () => JSX.Element, string | RegExp, string[]][] = [
  ["dialling code", InputGroup12, /\+1/, ["+44 (UK)", "+61 (AU)", "+1 (US)"]],
  ["assistant model", InputGroup18, /GPT-4o/, ["GPT-4", "Claude 3.5", "GPT-4o"]],
  ["agent model", InputGroup19, /GPT-4o/, ["Claude 3.5 Sonnet", "GPT-4o"]],
  ["category", InputGroup29, /Category/, ["Electronics", "Clothing", "Home"]],
  ["role", InputGroup32, /Admin/, ["Member", "Viewer"]],
  ["visibility", InputGroup33, /Personal/, ["Team", "Public", "Personal"]],
  ["HTTP method", InputGroup36, /HTTP method/, ["POST", "DELETE"]],
  ["region", InputGroup38, "Select region", ["Europe", "APAC"]],
  ["link visibility", InputGroup40, "Select visibility", ["Public", "Team"]],
];

describe("menu choices", () => {
  it.each(menus)("shows the chosen %s on the trigger", async (_, Example, name, entries) => {
    const user = userEvent.setup();
    show(Example);
    const trigger = button(name);

    for (const entry of entries) {
      await pick(user, trigger, entry);
      expect(trigger).toHaveTextContent(entry.replace(/ \(\w+\)$/, ""));
    }
  });
});

describe("input group state", () => {
  it("counts the typed characters", async () => {
    const user = userEvent.setup();
    show(InputGroup17);

    await user.type(screen.getByPlaceholderText("Description..."), "hello");

    expect(screen.getByText("5/140 characters")).toBeInTheDocument();
  });

  it("reveals and hides the password", async () => {
    const user = userEvent.setup();
    show(InputGroup35);
    const password = screen.getByPlaceholderText("Enter password");

    await user.click(button("Show password"));
    expect(password).toHaveAttribute("type", "text");
    await user.click(button("Hide password"));

    expect(password).toHaveAttribute("type", "password");
  });

  const searches: [string, () => JSX.Element, string][] = [
    ["orders", InputGroup37, "Search orders..."],
    ["companies", InputGroup38, "Search companies..."],
    ["contacts", InputGroup39, "Search contacts..."],
  ];

  it.each(searches)("clears the %s search", async (_, Example, placeholder) => {
    const user = userEvent.setup();
    show(Example);
    const search = screen.getByPlaceholderText(placeholder);
    await user.type(search, "acme");

    await user.click(button("Clear search"));

    expect(search).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument();
  });

  const filters: [string, () => JSX.Element, string, RegExp, RegExp][] = [
    ["order", InputGroup37, "Filter order status", /Pending/, /Shipped/],
    ["contact", InputGroup39, "Filter contacts", /Active/, /Lead/],
  ];

  it.each(filters)("counts the %s statuses", async (_, Example, name, first, second) => {
    const user = userEvent.setup();
    show(Example);
    const trigger = button(name);
    await user.click(trigger);
    const one = await screen.findByRole("checkbox", { name: first });
    const two = screen.getByRole("checkbox", { name: second });

    await user.click(one);
    await user.click(two);
    expect(trigger).toHaveTextContent("2");
    await user.click(one);

    expect(trigger).toHaveTextContent("1");
    expect(two).toBeChecked();
    await user.click(two);
    expect(trigger).not.toHaveTextContent(/\d/);
  });
});

describe("controlled split", () => {
  it("reports the panel sizes after a keyboard resize", async () => {
    const user = userEvent.setup();
    // jsdom lays nothing out, so the group is given a width to divide.
    const width = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(1000);
    const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(100);
    show(Resizable10);
    const handle = screen.getByRole("separator");
    expect(screen.getByText("30%")).toBeInTheDocument();

    handle.focus();
    await user.keyboard("{End}");

    expect(screen.queryByText("30%")).not.toBeInTheDocument();
    width.mockRestore();
    height.mockRestore();
  });
});

describe("workspace switcher", () => {
  it("moves the sidebar to the chosen workspace", async () => {
    const user = userEvent.setup();
    show(Sidebar1);
    const trigger = button(/ReUI Labs/);

    await user.click(trigger);
    await user.click(await screen.findByRole("menuitem", { name: /Acme Robotics/ }));

    await waitFor(() => expect(trigger).toHaveTextContent("Acme Robotics"));
  });
});

describe("documentation sidebar", () => {
  it("opens and closes sections and page trees", async () => {
    const user = userEvent.setup();
    const container = show(Sidebar3);
    const toggles = (): HTMLElement[] => screen.getAllByRole("button", { expanded: false });
    for (const toggle of toggles()) {
      await user.click(toggle);
    }
    for (const toggle of screen.queryAllByRole("button", { expanded: false })) {
      await user.click(toggle);
    }
    expect(screen.queryAllByRole("button", { expanded: false })).toHaveLength(0);

    for (const toggle of screen.getAllByRole("button", { expanded: true }).toReversed()) {
      await user.click(toggle);
    }
    expect(screen.queryAllByRole("button", { expanded: true })).toHaveLength(0);
    expect(container).not.toHaveTextContent("CSS variables");
  });

  it("filters pages, keeping the children of a matching parent", async () => {
    const user = userEvent.setup();
    const container = show(Sidebar3);
    const search = screen.getByLabelText("Search the documentation");

    await user.type(search, "provider props");
    expect(container).toHaveTextContent("Open state");
    await user.clear(search);
    await user.type(search, "widths");
    expect(container).toHaveTextContent("Provider props");
    expect(container).not.toHaveTextContent("Open state");
    await user.clear(search);
    await user.type(search, "zzz");

    expect(screen.getByText(/No pages match/)).toHaveTextContent("No pages match zzz.");
  });
});

describe("project sidebar", () => {
  it("filters projects and clears the filter", async () => {
    const user = userEvent.setup();
    show(Sidebar5);
    const filter = screen.getByRole("textbox", { name: "Filter projects" });

    await user.type(filter, "zzz{Enter}");
    expect(screen.getByText(/No projects match/)).toHaveTextContent("No projects match zzz.");
    await user.click(button("Clear filter"));

    expect(filter).toHaveValue("");
    expect(screen.getByText("Edge cache")).toBeInTheDocument();
  });

  it("shows skeletons until the latest refresh finishes", () => {
    vi.useFakeTimers();
    show(Sidebar5);
    const wait = (ms: number): void => {
      act(() => {
        vi.advanceTimersByTime(ms);
      });
    };

    fireEvent.click(button("Refresh projects"));
    wait(500);
    fireEvent.click(button("Refresh projects"));
    wait(500);
    expect(screen.queryByText("Edge cache")).not.toBeInTheDocument();
    wait(400);

    expect(screen.getByText("Edge cache")).toBeInTheDocument();
  });

  it("cancels a pending refresh when it unmounts", () => {
    vi.useFakeTimers();
    const { unmount } = render(
      <TooltipProvider>
        <Sidebar5 />
      </TooltipProvider>,
    );
    fireEvent.click(button("Refresh projects"));
    const pending = vi.getTimerCount();

    unmount();

    expect(vi.getTimerCount()).toBeLessThan(pending);
  });
});

/** Moves the first thumb to the end of its track. */
function toEnd(): void {
  for (const thumb of screen.getAllByRole("slider", { hidden: true }).slice(0, 1)) {
    act(() => {
      thumb.focus();
    });
    fireEvent.keyDown(thumb, { key: "End" });
  }
}

const sliders: [string, () => JSX.Element, string, string][] = [
  ["range", Slider5, "0.3 – 0.7", "0.7 – 0.7"],
  ["volume", Slider11, "50%", "100%"],
  ["rating", Slider12, "😐", "😍"],
];

describe("sliders", () => {
  it.each(sliders)("shows the new %s value", (_, Example, before, after) => {
    const container = show(Example);
    expect(container).toHaveTextContent(before);

    toEnd();

    expect(container).toHaveTextContent(after);
  });

  it("keeps the opacity field and thumb together", () => {
    show(Slider7);
    const field = screen.getByRole("spinbutton");

    toEnd();
    expect(field).toHaveValue(100);
    fireEvent.change(field, { target: { value: "20" } });
    expect(screen.getByRole("slider", { hidden: true })).toHaveAttribute("aria-valuenow", "20");
    fireEvent.change(field, { target: { value: "400" } });

    expect(field).toHaveValue(20);
  });

  it("names the colour temperature it lands on", () => {
    const container = show(Slider8);
    const thumb = screen.getByRole("slider", { hidden: true });
    const press = (key: string, times: number): void => {
      for (let count = 0; count < times; count += 1) fireEvent.keyDown(thumb, { key });
    };
    act(() => {
      thumb.focus();
    });

    press("End", 1);
    expect(container).toHaveTextContent("6500K · Cool");
    press("Home", 1);
    expect(container).toHaveTextContent("2700K · Warm");
    press("ArrowRight", 18);
    expect(container).toHaveTextContent("4500K · Neutral");
    press("ArrowRight", 10);
    expect(container).toHaveTextContent("5500K · Daylight");
  });
});
