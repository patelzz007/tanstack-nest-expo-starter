import { act, screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

import { setup } from './examples-e1.fixtures';

const part = (container: Element, slot: string): Element => {
  const found = container.querySelector(`[data-slot="${slot}"]`);
  if (!found) throw new Error(`no ${slot}`);
  return found;
};

const menuClosed = (): Promise<void> =>
  waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

const item = (name: string | RegExp, role = 'menuitem'): Promise<HTMLElement> =>
  screen.findByRole(role, { name });

const openDropdown = async (user: UserEvent, container: Element): Promise<void> => {
  await user.click(part(container, 'dropdown-menu-trigger'));
  await screen.findByRole('menu');
};

describe('dropdown menu examples', () => {
  it.each([
    ['c-dropdown-menu-1', 'Support'],
    ['c-dropdown-menu-3', 'Log out'],
    ['c-dropdown-menu-4', /Log out/],
    ['c-dropdown-menu-9', 'Invite Members'],
    ['c-dropdown-menu-11', 'View all notifications'],
    ['c-dropdown-menu-13', 'Print'],
    ['c-dropdown-menu-15', 'New Invoice'],
    ['c-dropdown-menu-16', 'Remove'],
    ['c-dropdown-menu-18', /./],
  ])('%s opens its items', async (name, expected) => {
    const { user, container } = setup(name);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await openDropdown(user, container);
    expect(screen.getAllByRole('menuitem', { name: expected }).length).toBeGreaterThan(0);
    await user.keyboard('{Escape}');
    await menuClosed();
  });

  it('c-dropdown-menu-17 offers three actions', async () => {
    const { user, container } = setup('c-dropdown-menu-17');
    await openDropdown(user, container);
    expect(screen.getAllByRole('menuitem')).toHaveLength(3);
  });

  it('c-dropdown-menu-15 opens the account menu too', async () => {
    const { user, container } = setup('c-dropdown-menu-15');
    const [, account] = container.querySelectorAll('[data-slot="dropdown-menu-trigger"]');
    if (!account) throw new Error('no account trigger');
    await user.click(account);
    expect(await item('Sign out')).toBeInTheDocument();
  });

  it('c-dropdown-menu-1 keeps the disabled item disabled', async () => {
    const { user, container } = setup('c-dropdown-menu-1');
    await openDropdown(user, container);
    expect(await item('API')).toHaveAttribute('aria-disabled', 'true');
    await user.click(await item('Profile'));
    await menuClosed();
  });

  it('c-dropdown-menu-2 opens one menu per side', async () => {
    const { user } = setup('c-dropdown-menu-2');
    for (const label of ['Inline start', 'Left', 'Top', 'Bottom', 'Right', 'Inline end']) {
      await user.click(screen.getByRole('button', { name: label }));
      expect(await item('Billing')).toBeInTheDocument();
      await user.keyboard('{Escape}');
      await menuClosed();
    }
  });

  it.each([
    ['c-dropdown-menu-5', 'Invite users', 'Message'],
    ['c-dropdown-menu-12', 'Move to', 'Archive'],
  ])('%s opens the %s submenu', async (name, sub, child) => {
    const { user, container } = setup(name);
    await openDropdown(user, container);
    await user.click(await item(sub));
    expect(await item(child)).toBeInTheDocument();
  });

  it('c-dropdown-menu-6 ticks and unticks panels', async () => {
    const { user, container } = setup('c-dropdown-menu-6');
    const toggle = async (name: string, checked: boolean): Promise<void> => {
      await openDropdown(user, container);
      await user.click(await item(name, 'menuitemcheckbox'));
      await user.keyboard('{Escape}');
      await menuClosed();
      await openDropdown(user, container);
      expect(await item(name, 'menuitemcheckbox')).toHaveAttribute('aria-checked', `${checked}`);
      await user.keyboard('{Escape}');
      await menuClosed();
    };
    await toggle('Status Bar', false);
    await toggle('Panel', true);
    await openDropdown(user, container);
    expect(await item('Activity Bar', 'menuitemcheckbox')).toHaveAttribute('aria-disabled', 'true');
  });

  it('c-dropdown-menu-7 moves the panel position', async () => {
    const { user, container } = setup('c-dropdown-menu-7');
    await openDropdown(user, container);
    await user.click(await item('Top', 'menuitemradio'));
    expect(await item('Top', 'menuitemradio')).toHaveAttribute('aria-checked', 'true');
    expect(await item('Bottom', 'menuitemradio')).toHaveAttribute('aria-checked', 'false');
  });

  it('c-dropdown-menu-8 changes the theme and the email switch', async () => {
    const { user, container } = setup('c-dropdown-menu-8');
    await openDropdown(user, container);
    const email = await item('Email Notifications', 'menuitemcheckbox');
    await user.click(email);
    expect(email).toHaveAttribute('aria-checked', 'false');
    await user.click(await item('Theme'));
    (await item('Dark', 'menuitemradio')).focus();
    await user.keyboard('{Enter}');
    await waitFor(async () =>
      expect(await item('Dark', 'menuitemradio')).toHaveAttribute('aria-checked', 'true'),
    );
    expect(await item('Light', 'menuitemradio')).toHaveAttribute('aria-checked', 'false');
  });

  it('c-dropdown-menu-8 lists recent projects', async () => {
    const { user, container } = setup('c-dropdown-menu-8');
    await openDropdown(user, container);
    await user.click(await item('Open Recent'));
    expect(await item('Project Beta')).toBeInTheDocument();
  });

  it('c-dropdown-menu-10 switches the workspace', async () => {
    const { user, container } = setup('c-dropdown-menu-10');
    const trigger = part(container, 'dropdown-menu-trigger');
    expect(trigger).toHaveTextContent('Claude');
    await openDropdown(user, container);
    await user.click(await item(/Alex Wong/));
    await menuClosed();
    expect(trigger).toHaveTextContent('Alex Wong');
    await openDropdown(user, container);
    await user.click(await item(/Anthropic/));
    await menuClosed();
    expect(trigger).toHaveTextContent('Anthropic');
  });

  it('c-dropdown-menu-14 stays open for the counters and changes status and theme', async () => {
    const { user, container } = setup('c-dropdown-menu-14');
    await openDropdown(user, container);
    await user.click(await item(/Your Companies/));
    await user.click(await item(/Your Numbers/));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    const tabs = within(screen.getByRole('menu')).getAllByRole('tab');
    const [light, dark] = tabs;
    if (!light || !dark) throw new Error('no theme tabs');
    await user.click(dark);
    expect(dark).toHaveAttribute('aria-selected', 'true');
    expect(light).toHaveAttribute('aria-selected', 'false');

    const status = await item('Available');
    act(() => status.focus());
    await user.keyboard('{ArrowRight}');
    const busy = await item('Busy');
    act(() => busy.focus());
    await user.keyboard('{Enter}');
    await menuClosed();
    await openDropdown(user, container);
    // The submenu trigger now reads as the chosen status.
    expect(await item('Busy')).toHaveAttribute('aria-haspopup', 'menu');
  });
});

const rightClick = async (user: UserEvent, target: Element): Promise<void> => {
  await user.pointer({ keys: '[MouseRight]', target });
  await screen.findByRole('menu');
};

const openContext = (user: UserEvent, container: Element): Promise<void> =>
  rightClick(user, part(container, 'context-menu-trigger'));

describe('context menu examples', () => {
  it.each([
    ['c-context-menu-1', 'Reload'],
    ['c-context-menu-2', /Paste/],
    ['c-context-menu-3', /Save As/],
    ['c-context-menu-4', /Copy/],
    ['c-context-menu-5', /New File/],
    ['c-context-menu-8', 'Archive'],
  ])('%s opens on right click', async (name, expected) => {
    const { user, container } = setup(name);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await openContext(user, container);
    expect(await item(expected)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await menuClosed();
  });

  it('c-context-menu-4 opens the tools submenu', async () => {
    const { user, container } = setup('c-context-menu-4');
    await openContext(user, container);
    await user.click(await item('More Tools'));
    expect(await item('Developer Tools')).toBeInTheDocument();
  });

  it('c-context-menu-6 toggles a checkbox item', async () => {
    const { user, container } = setup('c-context-menu-6');
    await openContext(user, container);
    const urls = await item('Show Full URLs', 'menuitemcheckbox');
    expect(urls).toHaveAttribute('aria-checked', 'false');
    await user.click(urls);
    expect(urls).toHaveAttribute('aria-checked', 'true');
  });

  it('c-context-menu-7 picks a person and a theme', async () => {
    const { user, container } = setup('c-context-menu-7');
    await openContext(user, container);
    const colm = await item('Colm Tuite', 'menuitemradio');
    const dark = await item('Dark', 'menuitemradio');
    await user.click(colm);
    await user.click(dark);
    expect(colm).toHaveAttribute('aria-checked', 'true');
    expect(dark).toHaveAttribute('aria-checked', 'true');
    expect(await item('Pedro Duarte', 'menuitemradio')).toHaveAttribute('aria-checked', 'false');
  });

  it('c-context-menu-9 opens a menu on every side', async () => {
    const { user, container } = setup('c-context-menu-9');
    const triggers = container.querySelectorAll('[data-slot="context-menu-trigger"]');
    expect([...triggers].map((node) => node.textContent)).toEqual([
      'inline start',
      'left',
      'top',
      'bottom',
      'right',
      'inline end',
    ]);
    for (const trigger of triggers) {
      await rightClick(user, trigger);
      expect(await item('Forward')).toBeInTheDocument();
      await user.keyboard('{Escape}');
      await menuClosed();
    }
  });

  it('c-context-menu-10 works inside a dialog', async () => {
    const { user } = setup('c-context-menu-10');
    await user.click(screen.getByRole('button', { name: 'Open Dialog' }));
    await screen.findByRole('dialog');
    await rightClick(user, screen.getByText('Right click here'));
    await user.click(await item('More Options'));
    expect(await item('Name Window...')).toBeInTheDocument();
  });
});

const tip = async (text: string | RegExp): Promise<void> => {
  expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
};

describe('tooltip examples', () => {
  it.each([
    ['c-tooltip-1', /./],
    ['c-tooltip-3', 'Additional information and help context.'],
    ['c-tooltip-4', /Save Changes/],
    ['c-tooltip-5', '3 new'],
    ['c-tooltip-6', 'Degraded'],
    ['c-tooltip-7', 'Domain ownership has been confirmed.'],
    ['c-tooltip-9', 'This action cannot be undone'],
    ['c-tooltip-10', /Upgrade to Pro/],
    ['c-tooltip-11', 'Admin'],
    ['c-tooltip-12', 'You need admin access to delete projects'],
    ['c-tooltip-13', 'Online now'],
    ['c-tooltip-14', 'Verified'],
    ['c-tooltip-15', 'High Priority'],
    ['c-tooltip-16', /View all/],
  ])('%s explains itself on hover', async (name, expected) => {
    const { user, container } = setup(name);
    expect(document.querySelector('[data-slot="tooltip-content"]')).not.toBeInTheDocument();
    await user.hover(part(container, 'tooltip-trigger'));
    await waitFor(() =>
      expect(document.querySelector('[data-slot="tooltip-content"]')).toHaveTextContent(expected),
    );
  });

  it('c-tooltip-2 names every side', async () => {
    const { user, container } = setup('c-tooltip-2');
    const triggers = container.querySelectorAll('[data-slot="tooltip-trigger"]');
    expect([...triggers].map((node) => node.textContent)).toEqual([
      'Inline start',
      'Left',
      'Top',
      'Bottom',
      'Right',
      'Inline end',
    ]);
    for (const trigger of triggers) {
      await user.hover(trigger);
      await waitFor(() =>
        expect(document.querySelector('[data-slot="tooltip-content"]')).toBeInTheDocument(),
      );
      await user.unhover(trigger);
    }
  });

  it('c-tooltip-8 names every toolbar button', async () => {
    const { user } = setup('c-tooltip-8');
    for (const name of ['Bold', 'Italic', 'Underline', 'Image']) {
      await user.hover(screen.getByRole('button', { name }));
      await tip(name === 'Image' ? 'Insert Image' : name);
      await user.unhover(screen.getByRole('button', { name }));
    }
  });
});

describe('navigation menu examples', () => {
  it.each([
    ['c-navigation-menu-1', 'Getting started', /How to install dependencies/],
    ['c-navigation-menu-2', 'Components', /./],
    ['c-navigation-menu-3', 'Status', /Backlog/],
    ['c-navigation-menu-4', 'Industries', /./],
  ])('%s opens the %s panel', async (name, trigger, expected) => {
    const { user } = setup(name);
    const button = screen.getByRole('button', { name: new RegExp(trigger) });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await user.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-expanded', 'true'));
    expect((await screen.findAllByRole('link', { name: expected })).length).toBeGreaterThan(0);
  });
});
