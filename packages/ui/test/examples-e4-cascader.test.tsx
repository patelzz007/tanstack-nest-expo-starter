import { Pattern as Permissions } from '@repo/ui/components/examples/c-cascader-2';
import { Pattern as Importer } from '@repo/ui/components/examples/c-cascader-4';
import { Pattern as Assignee } from '@repo/ui/components/examples/c-cascader-5';
import { Pattern as Resource } from '@repo/ui/components/examples/c-cascader-6';
import { Pattern as Department } from '@repo/ui/components/examples/c-cascader-8';
import { Pattern as Controlled } from '@repo/ui/components/examples/c-cascader-9';
import { Pattern as German } from '@repo/ui/components/examples/c-cascader-10';
import { Pattern as Region } from '@repo/ui/components/examples/c-cascader-11';
import { Pattern as Topic } from '@repo/ui/components/examples/c-cascader-12';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';

const trigger = (name: string): HTMLElement => screen.getByRole('combobox', { name });
const option = (name: RegExp): Promise<HTMLElement> => screen.findByRole('option', { name });
async function pick(user: UserEvent, ...names: RegExp[]): Promise<void> {
  for (const name of names) await user.click(await option(name));
}
const closed = (): Promise<void> =>
  waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());

describe('c-cascader-2', () => {
  it('counts permissions and clears them from the footer or the trigger', async () => {
    const user = userEvent.setup();
    render(<Permissions />);
    await user.click(trigger('Permissions'));
    await pick(user, /Billing/, /View invoices/);
    expect(screen.getByRole('button', { name: 'Clear all permissions' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Clear selection/ }));
    expect(trigger('Permissions')).toHaveTextContent('Select permissions');

    await pick(user, /View invoices/);
    await user.keyboard('{Escape}');
    await closed();
    await user.click(screen.getByRole('button', { name: 'Clear all permissions' }));
    expect(trigger('Permissions')).toHaveTextContent('Select permissions');
  });
});

describe('c-cascader-4', () => {
  it.each(['Slack', 'GitHub', 'Google Drive', 'Dropbox', 'Supabase', 'Stripe', 'Redis'])(
    'imports from %s through the footer submenu',
    async (source) => {
      const user = userEvent.setup();
      render(<Importer />);
      await user.click(trigger('Property'));
      await user.click(await screen.findByText('Import properties from'));
      await user.click(await screen.findByText(source));

      expect(screen.getByText(`Importing from ${source}`)).toBeInTheDocument();
    },
  );
});

describe('c-cascader-5', () => {
  it('shows the assigned member on the trigger', async () => {
    const user = userEvent.setup();
    render(<Assignee />);
    expect(trigger('Assignee')).toHaveTextContent('Assign to someone');
    await user.click(trigger('Assignee'));
    await pick(user, /Engineering/);
    await pick(user, /Ada Whitfield/);
    await closed();

    expect(trigger('Assignee')).toHaveTextContent('Ada Whitfield');
    expect(trigger('Assignee')).toHaveTextContent('AW');
  });
});

describe('c-cascader-6', () => {
  it('writes the same selection five ways', async () => {
    const user = userEvent.setup();
    render(<Resource />);
    const format = (name: string): Promise<void> =>
      user.click(screen.getByRole('button', { name }));
    await format('Headless');
    expect(trigger('Resource')).toHaveTextContent('Select a resource');
    await format('Collapsed');

    await user.click(trigger('Resource'));
    await pick(user, /Slack/, /Channels/, /#product-launch/);
    await closed();
    const collapsed = trigger('Resource').textContent;

    await format('Full');
    expect(trigger('Resource').textContent.length).toBeGreaterThanOrEqual(collapsed.length);
    await format('Tail');
    expect(trigger('Resource')).toHaveTextContent('…');
    await format('Leaf');
    const leaf = trigger('Resource').textContent;
    expect(leaf.length).toBeLessThan(collapsed.length);
    await format('Headless');
    expect(trigger('Resource')).toHaveTextContent('/');
    expect(trigger('Resource')).toHaveTextContent(leaf);

    // Pressing the pressed toggle would leave none; the format stays.
    await format('Headless');
    expect(trigger('Resource')).toHaveTextContent('/');
  });
});

describe('c-cascader-8', () => {
  it('rebuilds the tree from flat rows and resets the pick', async () => {
    const user = userEvent.setup();
    render(<Department />);
    await user.click(trigger('Department'));
    await pick(user, /North America/, /Marketing/);
    // Picking closes the popup. Reopening before it has gone would find the closing one's button.
    await closed();
    expect(trigger('Department')).toHaveTextContent('Marketing');
    await user.click(trigger('Department'));
    const reset = await screen.findByRole('button', { name: /Reset selection/ });
    await waitFor(() => expect(reset).not.toHaveAttribute('aria-disabled'));

    await user.click(reset);

    await waitFor(() => expect(trigger('Department')).toHaveTextContent('Select a department'));
  });
});

describe('c-cascader-9', () => {
  const readout = (term: string): string =>
    screen.getByText(term, { selector: 'dt' }).nextElementSibling?.textContent ?? '';

  it('drives the level, the query and the value from outside', async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    expect(readout('path')).toBe('root');
    expect(readout('query')).toBe('(empty)');

    await user.click(screen.getByRole('button', { name: 'Jump to Mains' }));
    expect(readout('path')).toBe('Food / Mains');
    expect(readout('open')).toBe('true');
    await pick(user, /Pasta/);
    await closed();
    expect(readout('change')).toContain('Food / Mains / Pasta');
    expect(readout('open')).toBe('false');

    await user.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(readout('change')).toBe('cleared from outside');
    expect(screen.getByRole('button', { name: 'Clear selection' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Reset to root' }));
    expect(readout('path')).toBe('root');
    await user.type(await screen.findByPlaceholderText(/search/i), 'x');
    expect(readout('query')).toContain('x');
  });
});

describe('c-cascader-10', () => {
  it('speaks German, down to the plurals', async () => {
    const user = userEvent.setup();
    render(<German />);
    await user.click(trigger('Land'));
    expect(await screen.findByPlaceholderText('Land suchen...')).toBeInTheDocument();

    await pick(user, /Europa/);
    expect(await screen.findByPlaceholderText('Europa durchsuchen...')).toBeInTheDocument();
    await waitFor(() => expect(document.body).toHaveTextContent(/Europa, Ebene 2, \d+ Länder/));
    await user.click(screen.getByRole('button', { name: 'Zurück' }));
    await waitFor(() => expect(document.body).toHaveTextContent(/Alle Regionen, \d+ Regionen/));

    const search = await screen.findByPlaceholderText('Land suchen...');
    await user.type(search, 'Europa');
    await waitFor(() => expect(document.body).toHaveTextContent('1 Ergebnis'));
    await user.clear(search);
    await user.type(search, 'a');
    await waitFor(() => expect(document.body).toHaveTextContent(/\d+ Ergebnisse/));
    await user.clear(search);
    await user.type(search, 'zzzz');
    expect(await screen.findByText('Keine Ergebnisse gefunden.')).toBeInTheDocument();
  });
});

describe('c-cascader-11', () => {
  it('draws each description once beside its label', async () => {
    const user = userEvent.setup();
    render(<Region />);
    await user.click(trigger('Region'));
    const row = await option(/United States/);
    expect(within(row).getAllByText('United States')).toHaveLength(1);
    await pick(user, /United States/, /California/, /San Francisco/);
    await closed();

    expect(trigger('Region')).toHaveTextContent('San Francisco');
  });
});

describe('c-cascader-12', () => {
  it('submits the topic with the form', async () => {
    const user = userEvent.setup();
    render(<Topic />);
    const submit = screen.getByRole('button', { name: 'Submit request' });
    await user.click(submit);
    expect(screen.queryByText(/Submitted/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: /help with/ }));
    await pick(user, /Billing/, /Invoice question/);
    await closed();
    await user.click(submit);

    expect(screen.getByText(/^topic=billing/)).toBeInTheDocument();
  });
});
