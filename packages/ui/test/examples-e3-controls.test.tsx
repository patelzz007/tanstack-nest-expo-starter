import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { nth, renderExample } from './examples-e3.fixtures';

const numbers = (count: number): number[] => Array.from({ length: count }, (_, index) => index + 1);

const inactive = (element: Element): boolean =>
  element.hasAttribute('disabled') ||
  element.hasAttribute('data-disabled') ||
  element.getAttribute('aria-disabled') === 'true' ||
  element.getAttribute('aria-readonly') === 'true' ||
  element.hasAttribute('readonly');

// input-otp asks what is under its caret, which jsdom cannot say.
document.elementFromPoint = () => null;

const TYPED: Record<string, string> = {
  number: '42',
  range: '',
  file: '',
  date: '2026-03-11',
  time: '10:30',
  email: 'a@b.co',
  url: 'https://example.com',
};

describe('input examples', () => {
  it.each(numbers(31))('c-input-%i takes what is typed, unless it is locked', async (number) => {
    const user = userEvent.setup();
    const { container } = await renderExample(`c-input-${number}`);
    const input = container.querySelector('input');
    if (!input) throw new Error('no input');

    if (input.type === 'file') {
      const file = new File(['x'], 'report.txt', { type: 'text/plain' });
      await user.upload(input, file);
      expect(nth([...(input.files ?? [])], 0)).toBe(file);

      return;
    }
    if (input.type === 'range' || input.type === 'color') {
      const next = input.type === 'range' ? '80' : '#ff0000';
      const locked = inactive(input);
      fireEvent.change(input, { target: { value: next } });
      if (!locked) expect(input).toHaveValue(next);

      return;
    }

    const before = input.value;
    const typed = TYPED[input.type] ?? 'ab';
    await user.type(input, typed);

    if (inactive(input)) expect(input).toHaveValue(before === '' ? '' : before);
    else expect(input.value).not.toBe(before);
  });
});

describe('switch examples', () => {
  it.each(numbers(14))('c-switch-%i flips each switch that is enabled', async (number) => {
    const user = userEvent.setup();
    await renderExample(`c-switch-${number}`);
    const switches = screen.getAllByRole('switch');

    for (const toggle of switches) {
      const before = toggle.getAttribute('aria-checked');
      await user.click(toggle);
      if (inactive(toggle)) expect(toggle).toHaveAttribute('aria-checked', String(before));
      else expect(toggle).not.toHaveAttribute('aria-checked', String(before));
    }
  });
});

describe('toggle examples', () => {
  it.each(numbers(14))('c-toggle-%i presses and releases', async (number) => {
    const user = userEvent.setup();
    const { container } = await renderExample(`c-toggle-${number}`);
    const toggles = [...container.querySelectorAll('[aria-pressed]')];
    expect(toggles.length).toBeGreaterThan(0);

    for (const toggle of toggles) {
      const before = toggle.getAttribute('aria-pressed');
      const shown = toggle.innerHTML;
      await user.click(toggle);
      if (inactive(toggle)) {
        expect(toggle).toHaveAttribute('aria-pressed', String(before));
        continue;
      }
      expect(toggle).not.toHaveAttribute('aria-pressed', String(before));
      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-pressed', String(before));
      expect(toggle.innerHTML.length).toBeGreaterThanOrEqual(Math.min(shown.length, 1));
    }
  });

  it.each([
    ['Like', '12', '13'],
    ['Retweet', '5', '6'],
    ['Share', '3', '4'],
    ['Bookmark', '8', '9'],
  ])('c-toggle-11 counts a %s', async (name, before, after) => {
    const user = userEvent.setup();
    await renderExample('c-toggle-11');
    const toggle = screen.getByRole('button', { name });
    expect(toggle).toHaveTextContent(before);

    await user.click(toggle);

    expect(toggle).toHaveTextContent(after);
  });
});

describe('input OTP examples', () => {
  it.each(numbers(6))('c-input-otp-%i fills its slots', async (number) => {
    const user = userEvent.setup();
    const { container } = await renderExample(`c-input-otp-${number}`);
    const input = container.querySelector('input');
    if (!input) throw new Error('no input');

    await user.type(input, '12');

    if (inactive(input)) expect(input.value).not.toContain('12');
    else expect(input.value).toContain('12');
  });
});

describe('alert dialog examples', () => {
  it.each(numbers(14).filter((number) => number !== 6))('c-alert-dialog-%i opens, cancels and confirms', async (number) => {
    const user = userEvent.setup();
    await renderExample(`c-alert-dialog-${number}`);
    const opener = nth(screen.getAllByRole('button'), 0);
    const gone = (): Promise<void> =>
      waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());

    for (const position of [0, -1]) {
      await user.click(opener);
      const dialog = await screen.findByRole('alertdialog');
      expect(within(dialog).getByRole('heading')).toBeVisible();
      const footer = dialog.querySelector('[data-slot="alert-dialog-footer"]') ?? dialog;
      const buttons = [...footer.querySelectorAll('button')];
      await user.click(nth(buttons, position));
      await gone();
    }
  });
});

describe('c-alert-dialog-6', () => {
  it('raises an alert from inside a dialog', async () => {
    const user = userEvent.setup();
    await renderExample('c-alert-dialog-6');
    await user.click(screen.getByRole('button', { name: 'Open Dialog' }));
    const inner = (): Promise<HTMLElement> =>
      screen.findByRole('button', { name: 'Open Alert Dialog' });
    const gone = (): Promise<void> =>
      waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());

    for (const position of [0, -1]) {
      await user.click(await inner());
      const alert = await screen.findByRole('alertdialog');
      await user.click(nth([...alert.querySelectorAll('button')], position));
      await gone();
    }
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('popover examples', () => {
  it.each(numbers(11))('c-popover-%i opens and dismisses', async (number) => {
    const user = userEvent.setup();
    await renderExample(`c-popover-${number}`);

    for (const opener of screen.getAllByRole('button')) {
      await user.click(opener);
      const popup = await screen.findByRole('dialog');
      expect(popup).not.toBeEmptyDOMElement();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    }
  });

  it('c-popover-10 moves its volume', async () => {
    const user = userEvent.setup();
    await renderExample('c-popover-10');
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    const slider = await screen.findByRole('slider', { hidden: true });
    expect(screen.getByText('75%')).toBeInTheDocument();

    act(() => slider.focus());
    await user.keyboard('{ArrowRight}');

    expect(screen.getByText('76%')).toBeInTheDocument();
  });

  it('c-popover-11 walks its tour from end to end', async () => {
    const user = userEvent.setup();
    await renderExample('c-popover-11');
    await user.click(screen.getByRole('button', { name: /Feature Tour/ }));
    const next = await screen.findByRole('button', { name: 'Next step' });
    const previous = screen.getByRole('button', { name: 'Previous step' });
    expect(previous).toBeDisabled();

    for (const title of ['Create a Project', 'Connect Integrations', 'Set Up Notifications']) {
      await user.click(next);
      expect(screen.getByText(title)).toBeInTheDocument();
    }
    expect(next).toBeDisabled();
    await user.click(previous);

    expect(screen.getByText('3 of 4')).toBeInTheDocument();
  });
});

describe('c-popover-9', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('keeps its clock running while it is open, in the reader zone', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date(2026, 2, 11, 12, 0, 0));
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const view = await renderExample('c-popover-9');
    await user.click(screen.getByRole('button', { name: /hours ago/ }));
    const popup = await screen.findByRole('dialog');
    expect(popup).toHaveTextContent('10:00:00 AM');

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(popup).toHaveTextContent('10:00:02 AM');
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('calls a zone with no name Local', async () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      locale: 'en-US',
      calendar: 'gregory',
      numberingSystem: 'latn',
      timeZone: '',
    });
    const user = userEvent.setup();
    await renderExample('c-popover-9');

    await user.click(screen.getByRole('button', { name: /hours ago/ }));

    expect(await screen.findByRole('dialog')).toHaveTextContent('Local');
  });
});

describe('inputs with their own behaviour', () => {
  const field = (): HTMLInputElement => {
    const input = document.querySelector('input');
    if (!input) throw new Error('no input');

    return input;
  };

  it('c-input-6 counts the characters', async () => {
    const user = userEvent.setup();
    await renderExample('c-input-6');
    expect(screen.getByText('0/50')).toBeInTheDocument();

    await user.type(field(), 'hello');

    expect(screen.getByText('5/50')).toBeInTheDocument();
  });

  it('c-input-19 reveals the password and hides it again', async () => {
    const user = userEvent.setup();
    await renderExample('c-input-19');
    expect(field()).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(field()).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(field()).toHaveAttribute('type', 'password');
  });

  it('c-input-22 grades the password as it is typed', async () => {
    const user = userEvent.setup();
    await renderExample('c-input-22');
    expect(screen.getByText(/^Use 8\+ characters/)).toBeInTheDocument();

    await user.type(field(), 'a');
    expect(screen.getByText(/^Weak password/)).toBeInTheDocument();
    await user.type(field(), 'bcdefg1');
    expect(screen.getByText(/^Almost there/)).toBeInTheDocument();
    await user.type(field(), '!');
    expect(screen.getByText(/^Strong password/)).toBeInTheDocument();
  });

  it('c-input-23 fills its meter one requirement at a time', async () => {
    const user = userEvent.setup();
    await renderExample('c-input-23');
    const meter = screen.getByRole('progressbar', { name: 'Password strength' });
    const fill = (): string => nth([...meter.children], 0).className;
    expect(screen.getByText('Enter a password')).toBeInTheDocument();

    const steps: Array<[string, string, string]> = [
      ['a', 'Weak security', 'bg-red-500'],
      ['A', 'Weak security', 'bg-orange-500'],
      ['1', 'Medium security', 'bg-amber-500'],
      ['!', 'Medium security', 'bg-green-500'],
      ['xxxx', 'Strong security', 'bg-emerald-500'],
    ];
    for (const [typed, verdict, colour] of steps) {
      await user.type(field(), typed);
      expect(screen.getByText(verdict)).toBeInTheDocument();
      expect(fill()).toContain(colour);
    }
    expect(meter).toHaveAttribute('aria-valuenow', '5');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(field()).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(field()).toHaveAttribute('type', 'password');
  });

  it('c-input-24 stops pulsing while focused', async () => {
    await renderExample('c-input-24');
    const backdrop = (): string => field().previousElementSibling?.className ?? '';
    expect(backdrop()).toContain('animate-pulse');

    act(() => field().focus());
    expect(backdrop()).toContain('opacity-0');

    act(() => field().blur());
    expect(backdrop()).toContain('animate-pulse');
  });

  it('c-input-29 shows the level the slider is set to', async () => {
    await renderExample('c-input-29');
    expect(screen.getByText('50')).toBeInTheDocument();

    fireEvent.change(field(), { target: { value: '80' } });

    expect(screen.getByText('80')).toBeInTheDocument();
  });
});
