import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { nth, renderExample } from './examples-e3.fixtures';

type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  // A Wednesday. Only Date is faked, so timers stay real.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 7, 10));
});

afterEach(() => vi.useRealTimers());

const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });

const option = (column: string, label: string): HTMLElement =>
  within(screen.getByRole('listbox', { name: column })).getByRole('option', { name: label });

const says = (text: string | RegExp): HTMLElement => screen.getByText(text);

async function pick(user: User, hour: string, minute: string): Promise<void> {
  await user.click(option('Hour', hour));
  await user.click(option('Minute', minute));
}

/** Opens the popover of the trigger with this name and waits for its columns. */
async function open(user: User, name: string | RegExp): Promise<void> {
  await user.click(button(name));
  await screen.findByRole('listbox', { name: 'Hour' });
}

async function dismiss(user: User): Promise<void> {
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
}

describe('time picker examples', () => {
  it('c-time-picker-1 reports the meeting time, and that it was cleared', async () => {
    const user = userEvent.setup();
    await renderExample('c-time-picker-1');
    expect(says('Meeting at 14:30')).toBeInTheDocument();

    await pick(user, '09', '15');
    expect(says('Meeting at 09:15')).toBeInTheDocument();

    await user.click(button('Clear'));
    expect(says('No meeting time set')).toBeInTheDocument();
  });

  it('c-time-picker-2 takes a pick from its popover', async () => {
    const user = userEvent.setup();
    await renderExample('c-time-picker-2');
    const trigger = nth(screen.getAllByRole('button'), 0);
    const before = trigger.textContent;

    await user.click(trigger);
    await screen.findByRole('listbox', { name: 'Hour' });
    await user.click(
      nth(within(screen.getByRole('listbox', { name: 'Hour' })).getAllByRole('option'), 3),
    );
    await dismiss(user);

    expect(trigger.textContent).not.toBe(before);
  });

  it('c-time-picker-3 takes typed text and a picked slot', async () => {
    const user = userEvent.setup();
    await renderExample('c-time-picker-3');
    expect(says('No pickup time yet')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Pickup time' }), '930{Enter}');

    expect(says('Pickup at 09:30')).toBeInTheDocument();
  });

  it.each([4, 5, 6])('c-time-picker-%i lets an hour be picked', async (number) => {
    const user = userEvent.setup();
    const { container } = await renderExample(`c-time-picker-${number}`);
    const trigger = container.querySelector('button');
    if (!trigger) throw new Error('no trigger');
    await user.click(trigger);
    const hours = await screen.findByRole('listbox', { name: /hour/i });
    const choice = nth(
      within(hours)
        .getAllByRole('option')
        .filter((item) => item.getAttribute('aria-disabled') !== 'true'),
      -1,
    );

    await user.click(choice);

    expect(choice).toHaveAttribute('aria-selected', 'true');
  });

  it('c-time-picker-7 refuses lunch and booked slots', async () => {
    const user = userEvent.setup();
    await renderExample('c-time-picker-7');

    await open(user, /Appointment/);

    expect(option('Hour', '12')).toHaveAttribute('aria-disabled', 'true');
    await user.click(option('Hour', '10'));
    expect(option('Minute', '00')).toHaveAttribute('aria-disabled', 'true');
    expect(option('Minute', '30')).not.toHaveAttribute('aria-disabled');
  });

  it('c-time-picker-8 moves the end with the start and words the duration', async () => {
    const user = userEvent.setup();
    await renderExample('c-time-picker-8');
    expect(says('Duration: 1 h')).toBeInTheDocument();

    await open(user, /^Start/);
    await pick(user, '10', '00');
    await dismiss(user);
    expect(button(/^End/)).toHaveTextContent('11:00');

    await open(user, /^End/);
    await user.click(option('Minute', '30'));
    await dismiss(user);
    expect(says('Duration: 1 h 30 min')).toBeInTheDocument();

    await open(user, /^End/);
    await user.click(option('Hour', '10'));
    await dismiss(user);
    expect(says('Duration: 30 min')).toBeInTheDocument();
  });

  it('c-time-picker-8 copes with either end being cleared', async () => {
    const user = userEvent.setup();
    await renderExample('c-time-picker-8');
    const clear = async (name: RegExp): Promise<void> => {
      await open(user, name);
      await user.click(button('Clear'));
      await dismiss(user);
    };

    await clear(/^Start/);
    expect(says('Pick a start and an end time')).toBeInTheDocument();
    // With no old start to shift from, an end that is still later stays put.
    await open(user, /^Start/);
    await user.click(option('Hour', '08'));
    await dismiss(user);
    expect(button(/^End/)).toHaveTextContent('10:00');

    await clear(/^End/);
    await open(user, /^Start/);
    await user.click(option('Hour', '11'));
    await dismiss(user);
    expect(says('Pick a start and an end time')).toBeInTheDocument();
  });

  it('c-time-picker-9 confirms a venue time', async () => {
    const user = userEvent.setup();
    await renderExample('c-time-picker-9');
    const trigger = button(/Doors open/);
    expect(trigger).toHaveTextContent('19:30');

    await user.click(trigger);
    await screen.findByRole('listbox', { name: 'Hour' });
    await user.click(option('Hour', '20'));
    await user.click(button('OK'));

    expect(trigger).toHaveTextContent('20:30');
  });

  it('c-time-picker-10 applies a shift start only on OK', async () => {
    const user = userEvent.setup();
    await renderExample('c-time-picker-10');
    expect(says('Shift starts at 08:00')).toBeInTheDocument();

    await open(user, /Shift start/);
    await user.click(option('Hour', '09'));
    expect(says('Shift starts at 08:00')).toBeInTheDocument();
    await user.click(button('OK'));
    expect(says('Shift starts at 09:00')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());

    await open(user, /Shift start/);
    await user.click(button('Clear'));
    await user.click(button('OK'));
    expect(says('No shift start set')).toBeInTheDocument();
  });

  it.each([
    ['Deutsch', 'Stunde', '09', 'Löschen'],
    ['中文', '时', '09', '清除'],
    ['العربية', 'الساعة', '٠٩', 'مسح'],
  ])('c-time-picker-11 keeps one stored value in %s', async (tab, column, hour, clear) => {
    const user = userEvent.setup();
    await renderExample('c-time-picker-11');
    expect(says('Stored as 14:30 in every language')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: tab }));

    await user.click(option(column, hour));
    expect(says(/^Stored as (09|21):30 in every language$/)).toBeInTheDocument();

    await user.click(button(clear));
    expect(says('No time stored')).toBeInTheDocument();
  });

  it('c-time-picker-12 requires a delivery time before booking it', async () => {
    const user = userEvent.setup();
    await renderExample('c-time-picker-12');

    await user.click(button('Submit'));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a delivery time to continue.');

    await open(user, /Delivery time/);
    await user.click(option('Hour', '09'));
    await dismiss(user);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(button('Submit'));
    expect(screen.getByRole('status')).toHaveTextContent('Delivery booked for 09:00');

    await open(user, /Delivery time/);
    await user.click(button('Clear'));
    await dismiss(user);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.click(button('Reset'));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('c-time-picker-13 schedules the chosen day and time, until either changes', async () => {
    const user = userEvent.setup();
    await renderExample('c-time-picker-13');
    // The calendar announces its month in a status of its own.
    const summary = (): string => nth(screen.getAllByRole('status'), -1).textContent ?? '';
    expect(summary()).toContain('Wed, Oct 14 at 09:00');

    await user.click(button('Schedule'));
    const scheduled = summary();
    await user.click(option('Hour', '11'));

    expect(summary()).toContain('at 11:00');
    expect(summary()).not.toBe(scheduled);
    await user.click(button(/October 20th/));
    expect(summary()).toContain('Oct 20');
  });
});
