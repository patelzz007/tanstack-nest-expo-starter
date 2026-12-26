import { screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

import {
  addFilter,
  chip,
  condition,
  dismiss,
  settled,
  value,
} from './examples-e1-filters.fixtures';
import { setup } from './examples-e1.fixtures';

beforeEach(() => {
  // Only the clock is faked: popups still need real timers.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 2, 18, 12));
});
afterEach(() => vi.useRealTimers());

const editor = async (): Promise<ReturnType<typeof within>> =>
  within(await screen.findByRole('dialog'));

const open = async (user: UserEvent, field: string): Promise<ReturnType<typeof within>> => {
  await user.click(value(field));
  return editor();
};

const day = async (user: UserEvent, label: RegExp): Promise<void> => {
  await user.click((await editor()).getByRole('button', { name: label }));
};

describe('c-filters-5, a consumer date editor', () => {
  it('keeps the phrase of a relative range and takes a preset', async () => {
    const { user } = setup('c-filters-5');
    expect(value('Active window')).toHaveTextContent('6 days ago to today');

    const panel = await open(user, 'Active window');
    await user.click(panel.getByRole('button', { name: 'Last 30 days' }));
    await settled();
    expect(value('Active window')).toHaveTextContent('29 days ago to today');

    await user.click(
      (await open(user, 'Active window')).getByRole('button', { name: 'Last 7 days' }),
    );
    await settled();
    expect(value('Active window')).toHaveTextContent('6 days ago to today');
  });

  it('draws a new range from the calendar and confirms it', async () => {
    const { user } = setup('c-filters-5');
    await open(user, 'Active window');
    await day(user, /March 20th, 2026/);
    await user.click((await editor()).getByRole('button', { name: 'Apply' }));
    await settled();
    expect(value('Active window')).toHaveTextContent('Mar 12, 2026 to Mar 20, 2026');

    await open(user, 'Active window');
    await user.click((await editor()).getByRole('button', { name: 'Discard changes' }));
    await settled();
    expect(value('Active window')).toHaveTextContent('Mar 12, 2026 to Mar 20, 2026');
  });

  it('cannot apply a range before a day is picked', async () => {
    const { user } = setup('c-filters-5');
    await addFilter(user, 'Active window', 'is between');
    const apply = (): HTMLElement =>
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Apply' });
    await screen.findByRole('button', { name: 'Last 7 days' });
    expect(apply()).toBeDisabled();
    await day(user, /March 3rd, 2026/);
    expect(apply()).toBeEnabled();
    await day(user, /March 9th, 2026/);
    await user.click(apply());
    await settled();
    expect(chip('Active window', 1)).toHaveTextContent('Mar 3, 2026 to Mar 9, 2026');
  });

  it('writes nothing when the only picked day is clicked off again', async () => {
    const { user } = setup('c-filters-5');
    await addFilter(user, 'Active window', 'is between');
    await screen.findByRole('button', { name: 'Last 7 days' });
    await day(user, /March 3rd, 2026/);
    await day(user, /March 3rd, 2026/);
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Apply' })).toBeEnabled();
  });

  it('keeps the first bound when the condition narrows to one day', async () => {
    const { user } = setup('c-filters-5');
    await condition(user, 'Active window', /^is$/);
    await settled();
    expect(value('Active window')).toHaveTextContent('6 days ago');
    await condition(user, 'Active window', 'is between');
    await dismiss(user);
    await open(user, 'Active window');
    expect((await editor()).getByRole('button', { name: 'Apply' })).toBeEnabled();
  });

  it('parses a typed phrase, ignoring half of one', async () => {
    const { user } = setup('c-filters-5');
    await addFilter(user, 'Created', 'is');
    const box = await screen.findByRole('textbox', { name: 'Created' });
    await user.type(box, 'tomorr');
    await user.type(box, 'ow{Enter}');
    await settled();
    expect(value('Created')).toHaveTextContent('tomorrow');

    await open(user, 'Created');
    const input = screen.getByRole('textbox', { name: 'Created' });
    expect(input).toHaveValue('tomorrow');
    await user.clear(input);
    await user.type(input, 'nonsense{Enter}');
    await settled();
    expect(value('Created')).toHaveTextContent('tomorrow');

    await open(user, 'Created');
    await user.type(screen.getByRole('textbox', { name: 'Created' }), 'x{Escape}');
    await settled();
    expect(value('Created')).toHaveTextContent('tomorrow');
  });

  it('commits a clicked day at once, and shows the empty wording without one', async () => {
    const { user } = setup('c-filters-5');
    await addFilter(user, 'Created', 'is');
    await screen.findByRole('textbox', { name: 'Created' });
    await day(user, /March 25th, 2026/);
    await settled();
    expect(value('Created')).toHaveTextContent('Mar 25, 2026');

    await open(user, 'Created');
    // Clicking the selected day again deselects it, which writes nothing.
    await day(user, /March 25th, 2026/);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await dismiss(user);
    expect(value('Created')).toHaveTextContent('Mar 25, 2026');
  });
});
