import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/** The chip filtering on one attribute. */
export function chip(field: string, at = 0): HTMLElement {
  const menu = screen.getAllByRole('button', { name: `${field} filter options` }).at(at);
  const found = menu?.closest('[data-slot="filter-chip"]');
  if (!(found instanceof HTMLElement)) throw new Error(`no chip for ${field}`);
  return found;
}

/** A chip's segment button: 0 is the operator, -2 the value, -1 the menu. */
export function segment(field: string, index: number): HTMLElement {
  const found = within(chip(field)).getAllByRole('button').at(index);
  if (!found) throw new Error(`no segment ${index} on ${field}`);
  return found;
}

export const value = (field: string): HTMLElement => segment(field, -2);

export const option = (name: string | RegExp): Promise<HTMLElement> =>
  screen.findByRole('option', { name });

/** Waits for every popup, which all hang off the body, to be gone. */
export const settled = (): Promise<void> =>
  waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

export const dismiss = async (user: UserEvent): Promise<void> => {
  await user.keyboard('{Escape}');
  await settled();
};

/** Ticks or unticks options in a chip's value menu, then closes it. */
export async function toggle(
  user: UserEvent,
  field: string,
  ...names: (string | RegExp)[]
): Promise<void> {
  await user.click(value(field));
  for (const name of names) await user.click(await option(name));
  await dismiss(user);
}

/** Changes a chip's condition. */
export async function condition(
  user: UserEvent,
  field: string,
  name: string | RegExp,
): Promise<void> {
  await user.click(segment(field, 0));
  await user.click(await option(name));
}

/** Picks an item from a chip's own menu. */
export async function chipAction(user: UserEvent, field: string, name: string): Promise<void> {
  await user.click(segment(field, -1));
  await user.click(await screen.findByRole('menuitem', { name }));
  await settled();
}

/** Walks the add flow down to the value step: attribute, then condition. */
export async function addFilter(
  user: UserEvent,
  ...steps: (string | RegExp)[]
): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Add filter' }));
  for (const step of steps) await user.click(await option(step));
}
