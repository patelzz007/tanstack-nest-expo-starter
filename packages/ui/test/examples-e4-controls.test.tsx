import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderExample } from './examples-e4.fixtures';

const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });
const items = async (role: 'menuitem' | 'option'): Promise<(string | null)[]> =>
  (await screen.findAllByRole(role)).map((node) => node.textContent);

describe('button group examples that only lay buttons out', () => {
  it.each([
    [1, ['Button', 'Another Button']],
    [2, ['Button']],
    [3, ['Draft', 'Edit', 'Upload']],
    [6, ['Flip horizontal', 'Flip vertical', 'Rotate clockwise']],
    [9, ['Send']],
    [10, ['Previous', '1', '2', '3', 'Next']],
    [11, ['Previous page', '1', '2', '3', 'Next page']],
    [12, ['Align left', 'Align center', 'Align right', 'Align justify']],
    [13, ['Add', 'Subtract']],
    [14, ['Search', 'Copy', 'Share', 'Trash']],
    [23, ['Files', 'Folder', 'Trash']],
    [24, ['Grid view', 'List view', 'Table view']],
    [29, ['Follow']],
    [30, ['Following 2.4k']],
    [31, ['Share']],
    [35, ['Previous page', '1', '2', '3', '4', '5', 'Next page']],
    [36, ['List view', 'Grid view', 'Table view']],
    [38, ['Skip back', 'Play', 'Skip forward']],
    [40, ['Dashboard', 'Analytics', 'Settings', 'Help']],
    [56, ['Q4-Product-Roadmap.pdf(2.4 MB)', 'Download attachment']],
  ])('c-button-group-%i names its buttons %j', (index, names) => {
    renderExample(`c-button-group-${index}`);
    for (const name of names) expect(button(name)).toBeEnabled();
    expect(screen.getAllByRole('button')).toHaveLength(names.length);
  });
});

describe('button group examples with a part that cannot be pressed', () => {
  it('c-button-group-8 shows the count as text beside the like button', () => {
    renderExample('c-button-group-8');
    expect(button('Like')).toBeEnabled();
    expect(button('1.2K').tagName).toBe('SPAN');
  });

  it('c-button-group-22 disables the folder action', () => {
    renderExample('c-button-group-22');
    expect(button('Files')).toBeEnabled();
    expect(button('Folder')).toBeDisabled();
    expect(button('Trash')).toBeEnabled();
  });
});

describe('menus', () => {
  it.each([
    ['c-avatar-35', /Liam Thompson/, ['Profile', 'Settings', 'Teams', 'Invite', 'Log out']],
    [
      'c-button-group-4',
      'More options',
      ['Production', 'Staging', 'Development'],
    ],
    [
      'c-button-group-5',
      'More options',
      ['Manage members', 'Team preferences', 'Open dashboard'],
    ],
    ['c-button-group-7', 'main', ['main', 'develop', 'feature/auth']],
    [
      'c-button-group-15',
      'Toggle dropdown',
      ['Watch', 'Fork', 'Add to list', 'Share', 'Notifications', 'Report'],
    ],
    ['c-button-group-16', 'Filter', ['All Records', 'Recent', 'Archived']],
    [
      'c-button-group-17',
      'More options',
      [
        'Mute Conversation',
        'Mark as Read',
        'Report Conversation',
        'Block User',
        'Share Conversation',
        'Copy Link',
        'Delete Conversation',
      ],
    ],
    ['c-button-group-18', 'More options', ['Commit & Push', 'Commit & Sync', 'Amend Last Commit']],
    ['c-button-group-19', 'Filter', ['All Records', 'Recent', 'Archived']],
    ['c-button-group-20', 'Search', ['All Records', 'Recent', 'Archived']],
    ['c-button-group-21', 'Filter', ['New File', 'New Folder', 'New Workspace']],
    ['c-button-group-32', 'Sort', ['Newest', 'Oldest', 'Recently Updated']],
    ['c-button-group-32', 'Add New...', ['Project', 'Domain', 'Team']],
    ['c-button-group-34', 'More options', ['Filter by Group', 'Sort by Name', 'Export Data']],
    ['c-button-group-39', 'More options', ['Save and publish', 'Save as draft', 'Save and exit']],
    [
      'c-button-group-47',
      'More approval options',
      ['Approve with Conditions', 'Request Changes', 'Reject'],
    ],
    ['c-button-group-48', 'More export options', ['Export Excel', 'Export JSON', 'Export PDF']],
    ['c-button-group-50', 'More options', ['Copy link', 'Share', 'Export', 'Settings']],
    ['c-button-group-51', 'More options', ['New Customer', 'New Order', 'New Invoice']],
    ['c-button-group-52', 'More options', ['Edit dashboard', 'Export CSV', 'Export PNG']],
    ['c-button-group-53', 'More publish options', ['Schedule for later', 'Save as draft']],
    ['c-button-group-53', 'More actions', ['Duplicate', 'View history', 'Archive', 'Delete']],
    [
      'c-button-group-55',
      'More payout actions',
      ['Schedule for Friday', 'Change destination', 'Export receipt', 'Cancel payout'],
    ],
  ])('%s opens the menu behind %s', async (name, trigger, entries) => {
    const user = userEvent.setup();
    renderExample(name);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: trigger }).at(-1) ?? document.body);

    expect(await items('menuitem')).toEqual(entries);
  });
});

/** Opens the menu behind `trigger` and picks `entry`. */
async function pick(trigger: string, entry: string): Promise<void> {
  const user = userEvent.setup();
  await user.click(button(trigger));
  await user.click(await screen.findByRole('menuitem', { name: entry }));
  await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
}

describe('button group examples with state', () => {
  it('c-button-group-25 highlights the chosen rating only', async () => {
    renderExample('c-button-group-25');
    await userEvent.click(button('7'));
    expect(button('7')).toHaveClass('bg-primary');
    expect(button('6')).not.toHaveClass('bg-primary');
  });

  it('c-button-group-26 starts on Michael and switches member', async () => {
    renderExample('c-button-group-26');
    const trigger = screen.getByRole('combobox', { name: 'Team member' });
    expect(trigger).toHaveTextContent('Michael Rodriguez');

    await userEvent.click(trigger);
    await userEvent.click(await screen.findByRole('option', { name: /Sarah Chen/ }));

    await waitFor(() => expect(trigger).toHaveTextContent('Sarah Chen'));
  });

  it('c-button-group-27 starts on Completed and switches status', async () => {
    renderExample('c-button-group-27');
    const trigger = screen.getByRole('combobox', { name: 'Status' });
    expect(trigger).toHaveTextContent('Completed');

    await userEvent.click(trigger);
    await userEvent.click(await screen.findByRole('option', { name: 'Rejected' }));

    await waitFor(() => expect(trigger).toHaveTextContent('Rejected'));
  });

  it('c-button-group-28 steps the volume, mutes at zero and toggles mute', async () => {
    renderExample('c-button-group-28');
    const level = (): HTMLElement => screen.getAllByRole('button').at(1) ?? document.body;

    await userEvent.click(button('Increase Volume'));
    expect(level()).toHaveTextContent('55%');

    await userEvent.click(level());
    expect(level()).toHaveTextContent('Muted');
    await userEvent.click(level());
    expect(level()).toHaveTextContent('55%');

    for (let step = 0; step < 11; step += 1) await userEvent.click(button('Decrease Volume'));
    expect(level()).toHaveTextContent('Muted');
    await userEvent.click(button('Increase Volume'));
    expect(level()).toHaveTextContent('5%');
  });

  it.each([
    [32, 'Grid view', 'List view'],
    [48, 'List view', 'Grid view'],
  ])('c-button-group-%i moves the highlight between %s and %s', async (index, first, second) => {
    renderExample(`c-button-group-${index}`);
    const resting = button(first).className;

    await userEvent.click(button(first));
    expect(button(first).className).not.toBe(resting);

    await userEvent.click(button(second));
    expect(button(first).className).toBe(resting);
  });

  it('c-button-group-33 changes the environment and the time range', async () => {
    renderExample('c-button-group-33');
    const environment = screen.getByRole('combobox', { name: 'Environment' });
    const range = screen.getByRole('combobox', { name: 'Time range' });
    expect(environment).toHaveTextContent('Development');
    expect(range).toHaveTextContent('Last 12 hours');

    await userEvent.click(environment);
    await userEvent.click(await screen.findByRole('option', { name: 'Production' }));
    await waitFor(() => expect(environment).toHaveTextContent('Production'));
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());

    await userEvent.click(range);
    await userEvent.click(await screen.findByRole('option', { name: 'Last 30 days' }));
    await waitFor(() => expect(range).toHaveTextContent('Last 30 days'));
  });

  it('c-button-group-37 zooms in steps of ten and stops at both ends', async () => {
    renderExample('c-button-group-37');
    await userEvent.click(button('Zoom in'));
    expect(document.body).toHaveTextContent('110%');
    await userEvent.click(button('Zoom out'));
    await userEvent.click(button('Zoom out'));
    expect(document.body).toHaveTextContent('90%');
  });

  it.each([
    [34, 'Paths', 'Routes'],
    [41, /Claude/, /Gemini/],
    [42, 'Market', 'Stop-Limit'],
    [45, 'Dev', 'Staging'],
    [46, '1H', '1W'],
    [49, 'Dashboard', 'Help'],
    [57, 'Review', 'Auto'],
  ])('c-button-group-%i moves the selection from %s to %s', async (index, from, to) => {
    renderExample(`c-button-group-${index}`);
    const selected = button(from).className;
    const idle = button(to).className;
    expect(selected).not.toBe(idle);

    await userEvent.click(button(to));

    expect(button(to).className.split(' ')).toContain('bg-muted');
    expect(button(from).className.split(' ')).not.toContain('bg-muted');
  });

  it('c-button-group-43 selects a stance and clears it on the second press', async () => {
    renderExample('c-button-group-43');
    const idle = button('Buy').className;

    await userEvent.click(button('Buy'));
    expect(button('Buy').className).not.toBe(idle);
    await userEvent.click(button('Buy'));
    expect(button('Buy').className).toBe(idle);
  });

  it('c-button-group-44 walks the pipeline stages and stops at the ends', async () => {
    renderExample('c-button-group-44');
    await userEvent.click(button('Next stage'));
    expect(button('Negotiation')).toBeInTheDocument();
    await userEvent.click(button('Previous stage'));
    expect(button('Proposal')).toBeInTheDocument();

    await pick('Proposal', 'Lead');
    expect(button('Previous stage')).toBeDisabled();

    await pick('Lead', 'Closed Won');
    expect(button('Next stage')).toBeDisabled();
  });

  it('c-button-group-45 flags the live environment only', async () => {
    renderExample('c-button-group-45');
    expect(screen.queryByText('Live')).not.toBeInTheDocument();

    await userEvent.click(button('Production'));
    expect(screen.getByText('Live')).toBeInTheDocument();

    await userEvent.click(button('Staging'));
    expect(screen.queryByText('Live')).not.toBeInTheDocument();
  });

  it('c-button-group-54 keeps each picker on the value chosen', async () => {
    renderExample('c-button-group-54');
    await pick('Select API service', 'Stripe API');
    await pick('Select environment', 'Staging');
    await pick('Select API version', 'beta');

    expect(button('Select API service')).toHaveTextContent('Stripe API');
    expect(button('Select environment')).toHaveTextContent('Staging');
    expect(button('Select API version')).toHaveTextContent('beta');
  });

  it('c-button-group-57 changes the credit cap', async () => {
    renderExample('c-button-group-57');
    expect(button('Select credit cap')).toHaveTextContent('10k credits');
    await pick('Select credit cap', 'Unlimited');
    expect(button('Select credit cap')).toHaveTextContent('Unlimited');
  });
});

describe('number field examples', () => {
  it.each([1, 2, 3, 4, 5])('c-number-field-%i steps its value up and down', async (index) => {
    renderExample(`c-number-field-${index}`);
    const input = screen.getByRole('textbox');
    expect(input).toHaveValue('5');

    await userEvent.click(button('Increase'));
    expect(input).toHaveValue('6');
    await userEvent.click(button('Decrease'));
    await userEvent.click(button('Decrease'));
    expect(input).toHaveValue('4');
  });

  it('c-number-field-6 rejects an amount under ten and accepts one over it', async () => {
    renderExample('c-number-field-6');
    const input = screen.getByRole('textbox');

    await userEvent.click(button('Submit'));
    expect(await screen.findByText('Amount must be at least 10.')).toBeInTheDocument();

    await userEvent.clear(input);
    await userEvent.type(input, '42');
    await userEvent.tab();
    await waitFor(() =>
      expect(screen.queryByText('Amount must be at least 10.')).not.toBeInTheDocument(),
    );

    await userEvent.click(button('Cancel'));
    expect(input).toHaveValue('5');
  });
});
