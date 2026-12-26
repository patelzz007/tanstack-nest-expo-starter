import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderExample } from './examples-e3.fixtures';

// The tree and two-level steppers have their own tests below.
const custom = new Set([12, 18, 20, 21, 43, 44]);
const numbers = Array.from({ length: 44 }, (_, index) => index + 1).filter(
  (number) => !custom.has(number),
);

function triggers(): HTMLElement[] {
  return [...document.querySelectorAll('[data-slot="stepper-trigger"]')].flatMap((node) =>
    node instanceof HTMLElement ? [node] : [],
  );
}

/** The position of the step marked current, or -1 once every step is complete. */
function current(): number {
  return triggers().findIndex((node) => node.getAttribute('aria-current') === 'step');
}

describe('stepper examples', () => {
  it.each(numbers)('c-stepper-%i moves between its steps', async (number) => {
    const user = userEvent.setup();
    await renderExample(`c-stepper-${number}`);

    const enabled = triggers().filter((node) => !node.hasAttribute('disabled'));
    const target = enabled.find((node) => node.getAttribute('aria-current') !== 'step');
    if (target) {
      await user.click(target);
      expect(target).toHaveAttribute('aria-current', 'step');
    }
    // Without a second step to press there is nothing to move to.
    expect(triggers().length).toBeGreaterThan(target ? 1 : 0);

    const previous = screen.queryByRole('button', { name: /^(previous|back)$/i });
    const next = screen.queryByRole('button', { name: /^(next|continue)$/i });
    if (!previous || !next) return;

    // Back to the first step, where Previous disables itself.
    while (!previous.hasAttribute('disabled')) {
      const before = current();
      await user.click(previous);
      expect(current()).not.toBe(before);
    }
    expect(current()).toBe(0);

    // Forward until Next runs out.
    let presses = 0;
    while (!next.hasAttribute('disabled') && presses < 30) {
      const before = current();
      await user.click(next);
      presses += 1;
      expect(current()).not.toBe(before);
    }
    expect(next).toBeDisabled();

    // All the way back again, so Previous is what reaches the first step.
    while (!previous.hasAttribute('disabled')) await user.click(previous);
    expect(current()).toBe(0);
    // From c-stepper-15 on, focus moves to the button that is still usable.
    if (number >= 15) expect(next).toHaveFocus();
  });
});

function button(name: string): HTMLElement {
  return screen.getByRole('button', { name });
}

/** Presses `name` until it disables itself, returning how many presses that took. */
async function exhaust(user: ReturnType<typeof userEvent.setup>, name: string): Promise<number> {
  let presses = 0;
  while (!button(name).hasAttribute('disabled') && presses < 40) {
    await user.click(button(name));
    presses += 1;
  }

  return presses;
}

describe('c-stepper-12', () => {
  it('counts forward with Next and back with Back', async () => {
    const user = userEvent.setup();
    await renderExample('c-stepper-12');

    await user.click(button('Next'));
    expect(screen.getByText(/content$/)).toHaveTextContent('Step 2 content');

    await user.click(button('Back'));
    expect(screen.getByText(/content$/)).toHaveTextContent('Step 1 content');

    const presses = await exhaust(user, 'Next');
    expect(screen.getByText(/content$/)).toHaveTextContent(`Step ${presses + 1} content`);
  });
});

/** The tree row of one purchase order check, by the order it sits under. */
function row(name: RegExp): HTMLElement {
  return screen.getAllByRole('treeitem', { name })[0] ?? screen.getByRole('treeitem', { name });
}

describe('c-stepper-20', () => {
  it('walks every check of every order and hands focus on at both ends', async () => {
    const user = userEvent.setup();
    await renderExample('c-stepper-20');
    expect(screen.getByText(/Step 1 of 3/)).toBeInTheDocument();
    expect(button('Previous')).toBeDisabled();

    await user.click(button('Next'));
    expect(screen.getByText(/Step 2 of 3/)).toBeInTheDocument();
    expect(screen.getByText('2 issues to resolve before payment.')).toBeInTheDocument();

    await user.click(button('Previous'));
    expect(screen.getByText('1 issue to resolve before payment.')).toBeInTheDocument();
    expect(button('Next')).toHaveFocus();

    await exhaust(user, 'Next');
    expect(screen.getByText('Waiting to run.')).toBeInTheDocument();
    expect(button('Previous')).toHaveFocus();
    expect(screen.getByRole('treeitem', { current: 'step' })).toBeVisible();
  });

  it('activates a check from its row and ignores the plain links', async () => {
    const user = userEvent.setup();
    await renderExample('c-stepper-20');
    const second = row(/^3-way line match/);

    await user.click(second);
    expect(screen.getByText(/Step 2 of 3/)).toBeInTheDocument();

    await user.click(row(/^More/));
    await user.click(row(/^Schedule payment/));
    expect(screen.getByText(/Step 2 of 3/)).toBeInTheDocument();

    const first = row(/^Document validation/);
    act(() => first.focus());
    await user.keyboard('{Enter}');
    expect(screen.getByText(/Step 1 of 3/)).toBeInTheDocument();

    const third = row(/^Approve payment/);
    act(() => third.focus());
    await user.keyboard(' ');
    expect(screen.getByText(/Step 3 of 3/)).toBeInTheDocument();
    await user.keyboard('a');
    expect(screen.getByText(/Step 3 of 3/)).toBeInTheDocument();
  });

  it('shows a passed check once one is chosen', async () => {
    const user = userEvent.setup();
    await renderExample('c-stepper-20');
    for (let press = 0; press < 3; press += 1) await user.click(button('Next'));

    expect(screen.getByText('Passed with no issues.')).toBeInTheDocument();
  });

  it('opens the actions of the active check by keyboard and by context menu only', async () => {
    const user = userEvent.setup();
    await renderExample('c-stepper-20');
    const active = screen.getByRole('treeitem', { current: 'step' });

    fireEvent.contextMenu(row(/^3-way line match/));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    fireEvent.contextMenu(active);
    const menu = await screen.findByRole('menu');
    await waitFor(() => expect(menu.contains(document.activeElement)).toBe(true));
    await user.click(screen.getByRole('menuitem', { name: 'Re-run step' }));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    await waitFor(() => expect(active).toHaveFocus());

    fireEvent.keyDown(active, { key: 'F10', shiftKey: true });
    const reopened = await screen.findByRole('menu');
    await waitFor(() => expect(reopened.contains(document.activeElement)).toBe(true));
    // A key pressed inside the menu is not the row's to handle.
    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Add comment' }), { key: 'F10' });
    expect(screen.getByRole('treeitem', { current: 'step' })).toBe(active);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });
});

describe('c-stepper-21', () => {
  it('walks to the end of the review, finishes it and steps back', async () => {
    const user = userEvent.setup();
    await renderExample('c-stepper-21');
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Suspicious Activity');

    await user.click(button('Previous'));
    await user.click(button('Previous'));
    await user.click(button('Previous'));
    await user.click(button('Previous'));
    expect(status).toHaveTextContent('Device Discovery');
    expect(button('Previous')).toBeDisabled();
    expect(button('Next')).toHaveFocus();

    await exhaust(user, 'Next');
    expect(status).toHaveTextContent('Review complete');
    expect(button('Previous')).toHaveFocus();
    expect(screen.queryByRole('treeitem', { current: 'step' })).toBeInTheDocument();

    await user.click(button('Previous'));
    expect(status).toHaveTextContent('Restore Tests');
  });

  it('moves to a check that is clicked, but not to a folder', async () => {
    const user = userEvent.setup();
    await renderExample('c-stepper-21');
    const status = screen.getByRole('status');

    await user.click(screen.getByRole('treeitem', { name: /^Identity & Access/ }));
    expect(status).toHaveTextContent('Suspicious Activity');

    await user.click(screen.getByRole('treeitem', { name: /^Malware Events/ }));
    expect(status).toHaveTextContent('Malware Events');
  });
});

describe('c-stepper-18', () => {
  it('moves with Previous and Next and marks the run complete', async () => {
    const user = userEvent.setup();
    await renderExample('c-stepper-18');

    await exhaust(user, 'Previous');
    expect(button('Next')).toHaveFocus();
    expect(current()).toBe(0);

    await exhaust(user, 'Next');
    expect(screen.getByText('Run complete')).toBeInTheDocument();
    expect(button('Previous')).toHaveFocus();
  });
});

/** How each two-level example words the task it is showing. */
function panelText(name: string, phase: string, task: number, total: number): string {
  if (name === 'c-stepper-43') return `${phase}, task ${task} of ${total}`;

  return `Task ${task} of ${total}${phase}`;
}

function expectTask(name: string, phase: string, task: number, total: number): void {
  const wanted = panelText(name, phase, task, total);
  const panel = document.querySelector('[data-slot="stepper-panel"]');
  const shown = [...(panel?.querySelectorAll('p') ?? [])].map((line) => line.textContent);
  expect(name === 'c-stepper-43' ? shown[0] : `${shown[0]}${shown[2]}`).toBe(wanted);
}

describe.each(['c-stepper-43', 'c-stepper-44'])('%s', (name) => {
  it('walks every task of every phase in order and back again', async () => {
    const user = userEvent.setup();
    await renderExample(name);
    expectTask(name, 'Implementation', 3, 5);

    await exhaust(user, 'Previous');
    expectTask(name, 'Resolution Planning', 1, 3);
    expect(button('Next')).toHaveFocus();

    await exhaust(user, 'Next');
    expect(screen.getByText('Ticket resolved')).toBeInTheDocument();
    expect(button('Previous')).toHaveFocus();

    await user.click(button('Previous'));
    expectTask(name, 'Final Summary', 3, 3);
  });

  it('jumps to a task or a phase that is pressed', async () => {
    const user = userEvent.setup();
    await renderExample(name);

    await user.click(screen.getByRole('button', { name: /Review Ticket|Resolution Planning/ }));
    expectTask(name, 'Resolution Planning', 1, 3);
  });
});

describe.each(['c-stepper-43', 'c-stepper-44'])('%s phase headers', (name) => {
  it('keeps the task when the current phase is pressed again', async () => {
    const user = userEvent.setup();
    await renderExample(name);
    const phase = screen.getByRole('button', { name: /Implementation/ });

    await user.click(phase);

    expectTask(name, 'Implementation', 3, 5);
    if (name === 'c-stepper-43') {
      // Pressing the current phase folds it, and pressing again unfolds it.
      expect(phase).toHaveAttribute('aria-expanded', 'false');
      phase.focus();
      await user.keyboard(' ');
      expect(phase).toHaveAttribute('aria-expanded', 'true');
      await user.keyboard('a');
      expect(phase).toHaveAttribute('aria-expanded', 'true');
    }
  });
});

/** Gives every element a box; `outside` says which ones stick out of their row. */
function boxes(outside: (element: Element) => boolean): void {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return outside(this) ? new DOMRect(150, 0, 100, 20) : new DOMRect(0, 0, 100, 20);
  });
}

describe.each([29, 30, 31, 32, 33, 34, 35, 38])('c-stepper-%i row', (number) => {
  const resized: Array<() => void> = [];

  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        public constructor(callback: () => void) {
          resized.push(callback);
        }
        public observe(): void {}
        public unobserve(): void {}
        public disconnect(): void {}
      },
    );
  });

  afterEach(() => {
    resized.length = 0;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('scrolls only as far as needed to show the step that is current or focused', async () => {
    await renderExample(`c-stepper-${number}`);
    const trigger = triggers().at(-1);
    const row = trigger?.closest('.overflow-x-auto');
    if (!trigger || !row) throw new Error('no scrolling row');

    boxes((element) => element.matches('[data-slot="stepper-trigger"]'));
    fireEvent.focusIn(trigger);
    expect(row.scrollLeft).toBe(150);

    act(() => resized.forEach((callback) => callback()));
    expect(row.scrollLeft).toBe(300);

    // Nothing to reveal: the row itself, plain text in it, or a step already in view.
    fireEvent.focusIn(row);
    const text = document.createTextNode('');
    row.append(text);
    fireEvent(text, new FocusEvent('focusin', { bubbles: true }));
    boxes(() => false);
    fireEvent.focusIn(trigger);
    expect(row.scrollLeft).toBe(300);
    text.remove();
  });
});
