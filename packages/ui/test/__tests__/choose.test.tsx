// The Select helpers open the kit's Select, list its options and pick one as a person does.
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";

import { choose, optionNames } from "../choose";

const ITEMS = [
  { value: "a", label: "Apple" },
  { value: "b", label: "Banana" },
];

/** A labelled Select that keeps its value. */
function Fruit(): React.JSX.Element {
  const [value, setValue] = React.useState<string | null>("a");
  return (
    <Select<string> value={value} onValueChange={setValue} items={ITEMS}>
      <SelectTrigger aria-label="Fruit">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ITEMS.map((item): React.JSX.Element => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

describe("choose and optionNames", (): void => {
  it("lists the options, then picks one", async (): Promise<void> => {
    const user = userEvent.setup();
    render(<Fruit />);
    const trigger = screen.getByRole("combobox", { name: "Fruit" });
    expect(await optionNames(user, trigger)).toEqual(["Apple", "Banana"]);
    expect(screen.queryByRole("listbox")).toBeNull();
    await choose(user, trigger, "Banana");
    expect(trigger).toHaveTextContent("Banana");
    // It returns once the list has gone, so what runs next (an axe scan, say) never meets a closing list.
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});
