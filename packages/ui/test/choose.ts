// Drives the kit's Base UI `Select` as a person does: open the trigger, then pick an option by its name. The open list
// is portalled to the document, so the option is found on the whole screen, not inside the trigger's container.
import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

/** Opens the Select `trigger` and picks the option named `option`. */
export async function choose(user: UserEvent, trigger: HTMLElement, option: string | RegExp): Promise<void> {
  await user.click(trigger);
  await user.click(await screen.findByRole("option", { name: option }));
}

/** Opens the Select `trigger` and returns the names of its options, in order, then closes it with Escape. */
export async function optionNames(user: UserEvent, trigger: HTMLElement): Promise<readonly string[]> {
  await user.click(trigger);
  const names = (await screen.findAllByRole("option")).map((option: HTMLElement): string => option.textContent);
  await user.keyboard("{Escape}");
  return names;
}
