import { Pattern as Basic } from "@repo/ui/components/examples/c-autocomplete-1";
import { Pattern as Disabled } from "@repo/ui/components/examples/c-autocomplete-2";
import { Pattern as AutoHighlight } from "@repo/ui/components/examples/c-autocomplete-3";
import { Pattern as Labelled } from "@repo/ui/components/examples/c-autocomplete-4";
import { Pattern as Clearable } from "@repo/ui/components/examples/c-autocomplete-5";
import { Pattern as Triggered } from "@repo/ui/components/examples/c-autocomplete-6";
import { Pattern as Filtered } from "@repo/ui/components/examples/c-autocomplete-7";
import { Pattern as GroupedUsers } from "@repo/ui/components/examples/c-autocomplete-8";
import { Pattern as DeveloperSearch } from "@repo/ui/components/examples/c-autocomplete-9";
import { Pattern as Small } from "@repo/ui/components/examples/c-autocomplete-10";
import { Pattern as Large } from "@repo/ui/components/examples/c-autocomplete-11";
import { Pattern as FeatureForm } from "@repo/ui/components/examples/c-autocomplete-12";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentType } from "react";
import { toast } from "sonner";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const input = (): HTMLElement => screen.getByRole("combobox");

/** Types a query, takes the named suggestion and returns the field. */
async function pick(query: string, option: string | RegExp): Promise<HTMLElement> {
  const user = userEvent.setup();
  const field = input();
  await user.type(field, query);
  await user.click(await screen.findByRole("option", { name: option }));
  return field;
}

describe("autocomplete examples", () => {
  const plain: [name: string, Example: ComponentType][] = [
    ["basic", Basic],
    ["auto highlight", AutoHighlight],
    ["labelled", Labelled],
    ["small", Small],
    ["large", Large],
    ["clearable", Clearable],
    ["triggered", Triggered],
    ["filtered", Filtered],
  ];

  it.each(plain)("completes the %s field from a suggestion", async (_name, Example) => {
    render(<Example />);

    const field = await pick("internal", /^internal$/i);

    await waitFor(() => expect(field).toHaveDisplayValue(/^internal$/i));
  });

  it("ignores typing when disabled", async () => {
    render(<Disabled />);

    await userEvent.type(input(), "feat");

    expect(input()).toBeDisabled();
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  it("searches names and positions across the groups", async () => {
    render(<GroupedUsers />);

    const field = await pick("devops", /Sarah Johnson/);

    await waitFor(() => expect(field).toHaveValue("Sarah Johnson"));
  });

  it("lists every group on open and says when nobody matches", async () => {
    const user = userEvent.setup();
    render(<GroupedUsers />);

    await user.click(input());
    await user.keyboard("{ArrowDown}");
    expect(await screen.findByText("Support Team")).toBeInTheDocument();

    await user.type(input(), "zzzz");
    expect(await screen.findByText("No matching users found.")).toBeInTheDocument();
  });

  it("validates the feature form and submits a real choice", async () => {
    const success = vi.spyOn(toast, "success");
    const user = userEvent.setup();
    render(<FeatureForm />);
    const submit = screen.getByRole("button", { name: "Submit" });

    await user.click(submit);
    expect(await screen.findByText("Please select an item.")).toBeInTheDocument();

    await user.type(input(), "nonsense");
    await user.keyboard("{Escape}");
    await user.click(submit);
    expect(await screen.findByText("Please select a valid item.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(input()).toHaveValue(""));

    await pick("internal", "internal");
    await user.click(submit);

    await waitFor(() => expect(success).toHaveBeenCalledWith("Form submitted", expect.anything()));
    await waitFor(() => expect(input()).toHaveValue(""));
  });
});

describe("developer search example", () => {
  // Base UI opens the popup for typed input, which carries an `inputType`.
  const type = (value: string): void => {
    fireEvent.focus(input());
    fireEvent.input(input(), { target: { value }, inputType: "insertText" });
  };
  const wait = (ms: number): Promise<void> =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  const status = (): HTMLElement => screen.getByRole("status");

  beforeEach(() => {
    vi.useFakeTimers();
    // A fixed delay of 600ms after the 300ms debounce, and no random network failure.
    vi.spyOn(Math, "random").mockReturnValue(0.5);
  });

  it("reports progress, then the matches, and fills the field from one", async () => {
    render(<DeveloperSearch />);

    type("terraform");
    expect(status()).toHaveTextContent("Searching developers...");
    await wait(1000);
    expect(status()).toHaveTextContent(/\d+ developers found/);

    fireEvent.click(screen.getByRole("option", { name: /James Wilson/ }));
    await wait(1000);
    expect(input()).toHaveValue("James Wilson");

    const reopen = async (): Promise<void> => {
      fireEvent.keyDown(input(), { key: "ArrowDown" });
      await wait(0);
    };
    await reopen();
    expect(status()).toHaveTextContent("1 developer found");

    // Taking the name the field already holds starts no new search.
    fireEvent.click(screen.getByRole("option", { name: /James Wilson/ }));
    await wait(0);
    await reopen();
    expect(status()).toHaveTextContent("1 developer found");

    fireEvent.click(screen.getByLabelText("Clear"));
    await wait(0);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("says when nothing matches or the request fails", async () => {
    render(<DeveloperSearch />);

    type("qqqq");
    await wait(1000);
    expect(status()).toHaveTextContent('No developers found for "qqqq"');

    type("error");
    await wait(1000);
    expect(status()).toHaveTextContent("Failed to fetch developers. Please try again.");
  });

  it.each(["react", "error"])("drops the answer to the outdated query %s", async (stale) => {
    render(<DeveloperSearch />);

    type(stale);
    await wait(400);
    type("qqqq");
    // The first request answers now, after the query has moved on.
    await wait(500);
    expect(status()).toHaveTextContent("Searching developers...");

    await wait(600);
    expect(status()).toHaveTextContent('No developers found for "qqqq"');
  });
});
