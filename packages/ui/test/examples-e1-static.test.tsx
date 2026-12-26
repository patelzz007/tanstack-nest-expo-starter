import { screen, within } from '@testing-library/react';

import { setup } from './examples-e1.fixtures';

const content = (cases: [string, string[]][]): void => {
  it.each(cases)('%s shows its content', (name, texts) => {
    const { container } = setup(name);
    for (const text of texts) expect(container).toHaveTextContent(text);
  });
};

describe('breadcrumb examples', () => {
  const trail = ['Home', 'Components', 'Breadcrumb'];
  content([
    ['c-breadcrumb-1', trail],
    ['c-breadcrumb-3', trail],
    ['c-breadcrumb-4', ['Home/Components/Breadcrumb']],
    ['c-breadcrumb-5', ['Home', 'Components', 'Settings']],
    ['c-breadcrumb-6', ['Home', 'Projects', 'ReUI']],
    ['c-breadcrumb-7', ['Vercel', '@shadcn', 'Projects']],
    ['c-breadcrumb-8', ['Dashboard', 'Resources', 'Documentation']],
    ['c-breadcrumb-9', ['Home', 'Products', 'Checkout']],
    ['c-breadcrumb-10', ['Home', 'Products', 'Checkout']],
    ['c-breadcrumb-11', ['Inbox', 'Labels', 'Important']],
    ['c-breadcrumb-12', ['Help Center', 'Getting Started']],
    ['c-breadcrumb-13', trail],
    ['c-breadcrumb-14', ['Home', 'Workspace', 'Settings']],
    ['c-breadcrumb-15', ['shadcn', 'ui@example.com', 'Document', 'agents.md']],
  ]);

  it('c-breadcrumb-1 marks the last crumb as the current page', () => {
    setup('c-breadcrumb-1');
    expect(screen.getByText('Breadcrumb')).toHaveAttribute('aria-current', 'page');
  });

  it('c-breadcrumb-2 opens the collapsed crumbs', async () => {
    const { user } = setup('c-breadcrumb-2');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Toggle menu' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: 'Themes' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });
});

describe('empty examples', () => {
  content([
    ['c-empty-1', ['No projects yet', 'Create project', 'Import project']],
    ['c-empty-2', ['No results found', 'Try again']],
    ['c-empty-3', ['Contact support']],
    ['c-empty-4', ['Nothing to see here']],
    ['c-empty-5', ['Recent Documents', 'No documents yet', 'Create Document']],
    ['c-empty-6', ['Upload files', 'Browse Files']],
    ['c-empty-7', ['Inbox zero']],
    ['c-empty-8', ['Team Members', 'No team members', 'Invite People']],
    ['c-empty-9', ['No notifications']],
    ['c-empty-10', ['No data yet', 'Connect Data Source', 'View Docs']],
    ['c-empty-11', ['No bookmarks', 'Browse Items']],
    ['c-empty-12', ['Tasks', 'Track and manage your to-dos.', 'All clear']],
    ['c-empty-13', ['No automations yet', 'Create new automation']],
    ['c-empty-14', ['Be the first to share a thought']],
    ['c-empty-15', ['No products']],
    ['c-empty-16', ['Looking for something?']],
    ['c-empty-17', ['No messages yet', 'Send a message']],
    ['c-empty-18', ['No payment methods', 'Add payment method']],
    ['c-empty-19', ['No integrations', 'Browse integrations', 'Learn more']],
    ['c-empty-20', ['No upcoming events', 'Create event']],
  ]);

  it('c-empty-3 takes a search term', async () => {
    const { user } = setup('c-empty-3');
    const search = screen.getByRole('textbox');
    await user.type(search, 'pricing');
    expect(search).toHaveValue('pricing');
  });
});

describe('icon stack examples', () => {
  it.each([1, 2, 3, 4, 5, 6])('c-icon-stack-%i draws its stacks', (n) => {
    const { container } = setup(`c-icon-stack-${n}`);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  content([
    ['c-icon-stack-2', ['Small', 'Default', 'Large']],
    ['c-icon-stack-3', ['Neutral', 'Primary', 'Success']],
    ['c-icon-stack-5', ['Workspace is ready', 'Invite team', 'Connect source']],
    ['c-icon-stack-6', ['Registry package ready']],
  ]);
});

describe('label examples', () => {
  it.each([
    ['c-label-1', 'Username', 'ada'],
    ['c-label-3', 'Message', 'hello'],
    ['c-label-5', /Email address/, 'a@b.co'],
    ['c-label-6', /Phone number/, '555'],
    ['c-label-7', /API Key/, 'sk_live_1'],
    ['c-label-8', /Webhook URL/, '/x'],
    ['c-label-10', 'API Key', 'sk_live_2'],
    ['c-label-11', 'Email', '@x.io'],
  ])('%s labels its control', async (name, label, typed) => {
    const { user } = setup(name);
    const control = screen.getByLabelText(label, { selector: 'input, textarea' });
    await user.type(control, typed);
    expect(control).toHaveDisplayValue(new RegExp(typed));
  });

  it('c-label-2 ticks the box from its label', async () => {
    const { user } = setup('c-label-2');
    const box = screen.getByRole('checkbox');
    await user.click(screen.getByText('Accept terms and conditions'));
    expect(box).toBeChecked();
  });

  it.each([
    ['c-label-4', 'Disabled Field'],
    ['c-label-13', /Server Status/],
  ])('%s disables its control', (name, label) => {
    setup(name);
    expect(screen.getByLabelText(label)).toBeDisabled();
  });

  it('c-label-7 explains the key on hover', async () => {
    const { user } = setup('c-label-7');
    await user.hover(screen.getByRole('button', { name: 'More information' }));
    expect(
      await screen.findByText('Your API key can be found in the developer settings.'),
    ).toBeInTheDocument();
  });

  it('c-label-9 counts the characters typed', async () => {
    const { user, container } = setup('c-label-9');
    expect(container).toHaveTextContent('0/200');
    await user.type(screen.getByRole('textbox'), 'hello');
    expect(container).toHaveTextContent('5/200');
  });

  it('c-label-12 switches between reading and editing the name', async () => {
    const { user } = setup('c-label-12');
    await user.click(screen.getByRole('button', { name: 'Edit project name' }));
    const input = screen.getByRole('textbox');
    await user.clear(input);
    await user.type(input, 'Apollo');
    await user.click(screen.getByRole('button', { name: 'Save project name' }));
    expect(screen.getByText('Apollo')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('textarea examples', () => {
  it.each([1, 2, 3, 4])('c-textarea-%i takes text', async (n) => {
    const { user } = setup(`c-textarea-${n}`);
    const box = screen.getByRole('textbox');
    await user.type(box, 'hello');
    expect(box).toHaveValue('hello');
  });

  it('c-textarea-2 is marked invalid', () => {
    setup('c-textarea-2');
    expect(screen.getByRole('textbox')).toBeInvalid();
  });

  it('c-textarea-5 refuses text', async () => {
    const { user } = setup('c-textarea-5');
    const box = screen.getByLabelText('Message (Disabled)');
    await user.type(box, 'hello');
    expect(box).toHaveValue('');
  });

  it('c-textarea-6 counts, warns near the limit and stops at it', async () => {
    const { user, container } = setup('c-textarea-6');
    const box = screen.getByLabelText('Bio');
    const counter = (): HTMLElement => screen.getByText(/\/280$/);
    expect(counter()).toHaveClass('text-muted-foreground');
    await user.click(box);
    await user.paste('a'.repeat(265));
    expect(counter()).toHaveClass('text-warning');
    await user.paste('b'.repeat(15));
    expect(counter()).toHaveClass('text-destructive');
    await user.paste('c');
    expect(container).toHaveTextContent('280/280');
    expect(box).toHaveValue('a'.repeat(265) + 'b'.repeat(15));
  });
});

describe('native select examples', () => {
  it.each([
    ['c-native-select-1', 'banana'],
    ['c-native-select-2', 'carrot'],
    ['c-native-select-3', '2'],
    ['c-native-select-4', 'ca'],
    ['c-native-select-6', '1'],
  ])('%s selects %s', async (name, value) => {
    const { user } = setup(name);
    const select = screen.getByRole('combobox');
    await user.selectOptions(select, value);
    expect(select).toHaveValue(value);
  });

  it('c-native-select-5 cannot be used', () => {
    setup('c-native-select-5');
    expect(screen.getByRole('combobox')).toBeDisabled();
  });
});

describe('timeline examples', () => {
  content([
    ['c-timeline-1', ['March 2024', 'Project Initialized', 'April 2024']],
    ['c-timeline-2', ['AI Engine Integration', 'Collaborative Editing']],
    ['c-timeline-3', ['Order Placed', 'Payment Confirmed', 'Shipped']],
    ['c-timeline-4', ['Forked Repository', 'Pull Request Submitted']],
    ['c-timeline-5', ['Seed Funding', 'Product MVP', 'First Client']],
    ['c-timeline-7', ['Completed', 'Initiated']],
    ['c-timeline-8', ['Planning', 'Design', 'Development']],
    ['c-timeline-9', ['Kickoff', 'Discovery', 'Implementation']],
    ['c-timeline-10', ['Production Deploy', 'Staging Deploy', 'Preview Deploy']],
    ['c-timeline-11', ['Alex Johnson', 'Sarah Chen', 'David Kim']],
    ['c-timeline-12', ['Initial Release', 'Bug Fixes', 'Major Update']],
  ]);

  it('c-timeline-6 folds a step away and back', async () => {
    const { user } = setup('c-timeline-6');
    const [trigger] = screen.getAllByRole('button', { expanded: true });
    if (!trigger) throw new Error('no step');
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('table examples', () => {
  content([
    ['c-table-1', ['A list of your recent invoices.', 'Invoice', 'Status']],
    ['c-table-2', ['Invoice', 'Status', 'Amount']],
    ['c-table-3', ['Design homepage']],
    ['c-table-5', ['Item Alpha']],
    ['c-table-16', ['Sarah Chen', 'Lead Product Designer', 'Department']],
    ['c-table-17', ['Droplet Status', 'Operational', 'Instance Type']],
  ]);

  it.each([
    ['c-table-6', 'Sarah Chen', ['sarah@example.com', 'SC', 'Admin', 'Active']],
    ['c-table-7', '#3210', ['Olivia Martin', 'OM', '$1,999.00', 'Paid']],
    ['c-table-8', 'Website Redesign', ['In Progress', '+2', 'Mar 15']],
    ['c-table-9', 'Sarah Chen', ['SC', 'Deployed', 'production']],
    ['c-table-10', 'Vercel Pro', ['Pro', '$20/mo', 'Active']],
    ['c-table-11', 'Ergonomic Desk Chair', ['FRN-001', 'In Stock', '(124)']],
    ['c-table-12', 'Production API', ['sk_live_', 'read', 'write', 'Active']],
    ['c-table-13', 'Q4 Financial Report.pdf', ['SC', 'Team', '2.4 MB']],
    ['c-table-14', 'ISS-421', ['SC', 'Bug']],
    ['c-table-15', 'Sarah Chen', ['SC']],
  ])('%s fills the row for %s', (name, key, cells) => {
    setup(name);
    const row = screen.getByRole('row', { name: new RegExp(key.replace('.', '\\.')) });
    for (const cell of cells) expect(row).toHaveTextContent(cell);
  });

  it.each([
    ['c-table-4', 'Duplicate'],
    ['c-table-11', 'Restock'],
  ])('%s offers row actions', async (name, action) => {
    const { user } = setup(name);
    const [open] = screen.getAllByRole('button', { name: 'Open menu' });
    if (!open) throw new Error('no menu');
    await user.click(open);
    expect(await screen.findByRole('menuitem', { name: action })).toBeInTheDocument();
  });
});
