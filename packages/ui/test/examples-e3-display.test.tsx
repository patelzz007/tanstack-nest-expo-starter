import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { nth, renderExample } from './examples-e3.fixtures';

const numbers = (count: number): number[] => Array.from({ length: count }, (_, index) => index + 1);

const count = (container: HTMLElement, selector: string): number =>
  container.querySelectorAll(selector).length;

afterEach(() => vi.restoreAllMocks());

// input-otp asks what is under its caret, which jsdom cannot say.
document.elementFromPoint = () => null;

describe('card examples', () => {
  it.each([
    [1, 'Default Card'],
    [2, 'Header with Border'],
    [3, 'footer has a border-t class'],
    [4, 'Header with Border'],
    [5, 'Need a help in Claim?'],
    [6, 'Need a help in Claim?'],
    [7, 'Simplifying your workflow from day one.'],
    [8, 'Image Scale Effect'],
    [9, 'Making your design process faster'],
    [10, 'nick@example.com'],
    [11, 'Default Card'],
    [12, 'Sign in'],
    [13, '3 days remaining in cycle'],
    [14, 'Deployment Successful'],
    [15, '$12.4k'],
    [16, 'Integration name'],
    [17, 'Recent Orders Overview'],
    [18, 'Documentation'],
  ])('c-card-%i shows its content', async (number, text) => {
    const { container } = await renderExample(`c-card-${number}`);

    expect(container).toHaveTextContent(text);
    expect(container.querySelector('[data-slot="card"]')).toBeInTheDocument();
  });

  it('c-card-12 reveals the password and hides it again', async () => {
    const user = userEvent.setup();
    await renderExample('c-card-12');
    const password = screen.getByPlaceholderText('Password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('c-card-12 keeps the reader on the page when the form is sent', async () => {
    await renderExample('c-card-12');
    const form = screen.getByPlaceholderText('Password').closest('form');
    if (!form) throw new Error('no form');

    // fireEvent reports false when a handler called preventDefault.
    expect(fireEvent.submit(form)).toBe(false);
  });

  it('c-card-13 opens up the rest of the usage and closes it', async () => {
    const user = userEvent.setup();
    const { container } = await renderExample('c-card-13');
    const toggle = nth(screen.getAllByRole('button'), -1);
    const content = (): string =>
      container.querySelector('[data-slot="card-content"]')?.className ?? '';
    expect(content()).toContain('max-h-48');

    await user.click(toggle);
    expect(content()).toContain('max-h-[500px]');

    await user.click(toggle);
    expect(content()).toContain('max-h-48');
  });

  it.each([
    [6, ['Manage members', 'Team preferences', 'Open dashboard']],
    [15, ['Settings', 'Add Alert', 'Pin to Dashboard', 'Share', 'Remove']],
    [16, ['Edit', 'Copy link']],
  ])('c-card-%i offers its actions', async (number, actions) => {
    const user = userEvent.setup();
    await renderExample(`c-card-${number}`);

    await user.click(screen.getByRole('button', { name: 'More options' }));

    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual(actions);
  });
});

describe('bubble examples', () => {
  it.each([
    [1, 'Lena Ortiz'],
    [2, 'Deploy 3.4.2 is queued behind two migrations.'],
    [3, 'Pager has been quiet since midnight.'],
    [4, 'The new empty state shipped behind the flag.'],
    [5, 'Why did checkout slow down last night?'],
    [6, 'Two invoices failed to send last night.'],
    [7, '3.4 is a reliability release.'],
  ])('c-bubble-%i shows its thread', async (number, text) => {
    const { container } = await renderExample(`c-bubble-${number}`);

    expect(container).toHaveTextContent(text);
    expect(count(container, '[data-slot="bubble"]')).toBeGreaterThan(0);
  });

  it('c-bubble-4 adds the reader to a reaction and takes them off again', async () => {
    const user = userEvent.setup();
    await renderExample('c-bubble-4');
    const react = screen.getByRole('button', { name: /party popper, 3 so far/ });

    await user.click(react);
    expect(react).toHaveAccessibleName('React with a party popper, 4 so far');
    expect(react).toHaveAttribute('aria-pressed', 'true');

    await user.click(react);
    expect(react).toHaveAccessibleName('React with a party popper, 3 so far');
  });

  it('c-bubble-5 unfolds the rest of the answer', async () => {
    const user = userEvent.setup();
    await renderExample('c-bubble-5');
    expect(screen.queryByText(/retried a batch/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show more' }));
    expect(screen.getByText(/retried a batch/)).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Show less' }));
    expect(screen.getByRole('button', { name: 'Show more' })).toBeInTheDocument();
  });

  it.each([
    ['Retry both invoices now', /Queued again/],
    ['Hold them until I check the addresses', /Held\. Neither invoice sends/],
  ])('c-bubble-6 answers "%s"', async (choice, reply) => {
    const user = userEvent.setup();
    await renderExample('c-bubble-6');
    expect(screen.getByRole('link', { name: 'Open the failed invoice log' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: choice }));

    expect(screen.getByText(reply)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check addresses' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});

describe('item examples', () => {
  it.each([
    [1, 3, 'Default Item'],
    [2, 2, 'Email Notifications'],
    [3, 2, 'Alex Johnson'],
    [4, 3, 'Password and two-factor auth'],
    [5, 3, 'Team Lead'],
    [6, 3, 'Quarterly Report.pdf'],
    [7, 5, 'Sign Out'],
    [8, 5, 'Archive'],
    [9, 3, 'sarah@example.com'],
    [10, 1, 'Website Redesign'],
    [11, 3, 'Connected'],
    [12, 3, 'v2.4.1'],
  ])('c-item-%i lists its %i items', async (number, items, text) => {
    const { container } = await renderExample(`c-item-${number}`);

    expect(count(container, '[data-slot="item"]')).toBe(items);
    expect(container).toHaveTextContent(text);
  });

  it('c-item-9 offers the actions on each member', async () => {
    const user = userEvent.setup();
    await renderExample('c-item-9');

    for (const trigger of screen.getAllByRole('button')) {
      await user.click(trigger);
      const menu = await screen.findByRole('menu');
      expect(
        within(menu)
          .getAllByRole('menuitem')
          .map((item) => item.textContent),
      ).toEqual(['Change Role', 'View Profile', 'Remove']);
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    }
  });
});

describe('skeleton examples', () => {
  it.each([
    [1, 3],
    [2, 3],
    [3, 5],
    [4, 5],
    [5, 15],
    [6, 9],
    [7, 14],
    [8, 6],
    [9, 18],
    [10, 12],
  ])('c-skeleton-%i holds the place with %i blocks', async (number, blocks) => {
    const { container } = await renderExample(`c-skeleton-${number}`);

    expect(count(container, '[data-slot="skeleton"]')).toBe(blocks);
    // A placeholder says nothing until the content arrives.
    expect(container.textContent).toBe('');
  });
});

describe('scroll area examples', () => {
  it('c-scroll-area-1 lists every release', async () => {
    await renderExample('c-scroll-area-1');

    expect(screen.getByText('v1.2.0-beta.30')).toBeInTheDocument();
    expect(screen.getByText('v1.2.0-beta.1')).toBeInTheDocument();
  });

  it.each([2, 4, 5])('c-scroll-area-%i lays out its pictures, each described', async (number) => {
    await renderExample(`c-scroll-area-${number}`);
    const pictures = screen.getAllByRole('img');

    expect(pictures).toHaveLength(10);
    for (const picture of pictures) expect(picture).toHaveAccessibleName();
  });

  it('c-scroll-area-3 compares the plans', async () => {
    await renderExample('c-scroll-area-3');

    expect(screen.getByRole('columnheader', { name: 'Analytics' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /^Starter \$9\/mo 10GB 1/ })).toBeInTheDocument();
  });
});

describe('field examples', () => {
  it.each(numbers(11))('c-field-%i has working controls', async (number) => {
    const user = userEvent.setup();
    const { container } = await renderExample(`c-field-${number}`);
    const enabled = (element: HTMLElement): boolean =>
      !element.hasAttribute('data-disabled') && !element.hasAttribute('disabled');
    const toggles = [
      ...screen.queryAllByRole('checkbox'),
      ...screen.queryAllByRole('switch'),
      ...screen.queryAllByRole('radio'),
    ].filter(enabled);
    const boxes = [
      ...container.querySelectorAll(
        'textarea, input:not([type=checkbox], [type=radio], [type=range], [aria-hidden])',
      ),
    ].filter((box) => !box.hasAttribute('disabled') && !box.hasAttribute('readonly'));

    const selects = screen.queryAllByRole('combobox').filter(enabled);

    expect(toggles.length + boxes.length + selects.length).toBeGreaterThan(0);
    for (const select of selects) {
      await user.click(select);
      const option = nth(await screen.findAllByRole('option'), -1);
      const label = option.textContent ?? '';
      await user.click(option);
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
      expect(select).toHaveTextContent(label);
    }
    for (const toggle of toggles) {
      const before = toggle.getAttribute('aria-checked');
      await user.click(toggle);
      const radio = toggle.getAttribute('role') === 'radio';
      expect(toggle).toHaveAttribute('aria-checked', radio ? 'true' : String(before !== 'true'));
    }
    for (const box of boxes) {
      await user.clear(box);
      await user.type(box, '7');
      expect(box).toHaveDisplayValue('7');
    }
  });

  it('c-field-5 shows the CPU share the slider is set to', async () => {
    const user = userEvent.setup();
    await renderExample('c-field-5');
    expect(screen.getByText('75%')).toBeInTheDocument();

    act(() => screen.getByRole('slider', { hidden: true }).focus());
    await user.keyboard('{ArrowRight}');

    expect(screen.getByText('80%')).toBeInTheDocument();
  });

  it('c-field-9 assigns another role', async () => {
    const user = userEvent.setup();
    await renderExample('c-field-9');
    const role = screen.getByRole('combobox', { name: 'Role' });

    await user.click(role);
    await user.click(await screen.findByRole('option', { name: 'Viewer' }));

    await waitFor(() => expect(role).toHaveTextContent('Viewer'));
  });

  it('c-field-11 ties each error to its field', async () => {
    await renderExample('c-field-11');

    const alerts = screen.getAllByRole('alert');

    expect(nth(alerts, 0)).toHaveTextContent('Please enter a valid email address.');
    expect(nth(alerts, 1)).toHaveTextContent('Must contain at least one number.');
  });
});

describe.each([
  ['c-scrollspy-1', 'section-1', 'section-3'],
  ['c-scrollspy-2', 'section-6', 'section-8'],
])('%s', (name, first, third) => {
  it('scrolls to the section whose button is clicked and marks it', async () => {
    const user = userEvent.setup();
    const scroll = vi.spyOn(Element.prototype, 'scrollTo');
    await renderExample(name);
    const anchor = (id: string): Element | null =>
      document.querySelector(`[data-scrollspy-anchor="${id}"]`);
    const section = screen.getByRole('button', { name: 'Section 3' });
    expect(anchor(third)).toBe(section);
    expect(anchor(first)).toBeInTheDocument();

    await user.click(section);

    expect(section).toHaveAttribute('data-active', 'true');
    expect(scroll).toHaveBeenCalled();
  });
});
