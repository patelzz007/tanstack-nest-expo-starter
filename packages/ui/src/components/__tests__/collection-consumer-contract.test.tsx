import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@repo/ui/components/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// What this repo keeps on top of the starter kit's Select and Combobox.
const frameworks = ["React", "Solid"];
const items = frameworks.map((framework) => ({ value: framework, label: framework }));
const liveRegion = (slot: string): string => document.querySelector(`[data-slot="${slot}-live-region"]`)?.textContent ?? "";

describe("Combobox", () => {
  it("filters rows drawn by a render function, and shows the empty state's own children", async () => {
    render(
      <Combobox items={frameworks}>
        <ComboboxInput aria-label="Framework" />
        <ComboboxContent>
          <ComboboxEmpty>Nothing like that.</ComboboxEmpty>
          <ComboboxList>
            {(item: string) => (
              <ComboboxItem key={item} value={item}>
                {item}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>,
    );

    await userEvent.type(screen.getByRole("combobox", { name: "Framework" }), "Sol");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Solid"]);

    await userEvent.type(screen.getByRole("combobox", { name: "Framework" }), "zzz");
    expect(screen.getByText("Nothing like that.")).toBeInTheDocument();
  });

  it("leaves a labelled trigger to its label, and names an unlabelled one", () => {
    render(
      <Combobox items={frameworks}>
        <label htmlFor="pick">Framework</label>
        <ComboboxTrigger id="pick">React</ComboboxTrigger>
        <ComboboxTrigger />
      </Combobox>,
    );

    expect(screen.getByRole("combobox", { name: "Framework" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Open options" })).toBeInTheDocument();
  });

  it("neither opens nor announces a change the caller cancels", async () => {
    render(
      <Combobox items={frameworks} multiple onValueChange={(_value, details) => details.cancel()}>
        <ComboboxInput aria-label="Framework" />
        <ComboboxContent>
          <ComboboxList>
            {(item: string) => (
              <ComboboxItem key={item} value={item}>
                {item}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>,
    );

    await userEvent.click(screen.getByRole("combobox", { name: "Framework" }));
    await userEvent.click(await screen.findByRole("option", { name: "React" }));

    expect(liveRegion("combobox")).toBe("0 selected");
  });

  it("stays closed when the caller cancels the opening", async () => {
    render(
      <Combobox items={frameworks} onOpenChange={(_open, details) => details.cancel()}>
        <ComboboxInput aria-label="Framework" />
        <ComboboxContent>
          <ComboboxList>
            {(item: string) => (
              <ComboboxItem key={item} value={item}>
                {item}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>,
    );

    await userEvent.click(screen.getByRole("combobox", { name: "Framework" }));

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});

describe("Select", () => {
  const Picker = (props: { onOpenCancel?: boolean }) => (
    <Select
      items={items}
      onValueChange={(_value, details) => details.cancel()}
      onOpenChange={(_open, details) => (props.onOpenCancel ? details.cancel() : undefined)}
    >
      <SelectTrigger aria-label="Framework">
        <SelectValue placeholder="Pick">{(value: string | null) => value ?? "Pick"}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="React">React</SelectItem>
      </SelectContent>
    </Select>
  );

  it("renders the value through a function, and does not announce a cancelled pick", async () => {
    render(<Picker />);
    expect(screen.getByRole("combobox")).toHaveTextContent("Pick");

    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(await screen.findByRole("option", { name: "React" }));

    expect(liveRegion("select")).toBe("");
  });

  it("stays closed when the caller cancels the opening", async () => {
    render(<Picker onOpenCancel />);

    await userEvent.click(screen.getByRole("combobox"));

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("announces an object value by its own label, even when it is not the listed object", async () => {
    const option = { value: "r", label: "React" };
    render(
      <Select items={[{ value: option, label: option.label }]}>
        <SelectTrigger aria-label="Framework">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={{ ...option }}>React</SelectItem>
        </SelectContent>
      </Select>,
    );

    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(await screen.findByRole("option", { name: "React" }));

    expect(liveRegion("select")).toBe("Selected React");
  });
});
