import { Pattern as Access } from '@repo/ui/components/examples/c-trace-19';
import { render, screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';

/** The example's own status line. */
function status(): HTMLElement | undefined {
  return screen.getAllByRole('status').at(-1);
}

describe('access check example', () => {
  async function choose(user: UserEvent, field: string, option: string): Promise<void> {
    await user.click(screen.getByRole('combobox', { name: field }));
    await user.click(await screen.findByRole('option', { name: option }));
    await vi.waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  }

  it('walks the rules for each member and page', async () => {
    const user = userEvent.setup();
    render(<Access />);
    expect(status()).toHaveTextContent('Maria cannot open Billing settings');
    expect(
      screen.getByText('Denied: needs Billing admin or Admin, not Viewer'),
    ).toBeInTheDocument();

    await choose(user, 'Page', 'Q3 board deck');
    expect(status()).toHaveTextContent('Maria can open Q3 board deck');
    expect(screen.getByText('Allowed: shared with Maria directly')).toBeInTheDocument();
    expect(screen.getByText('Not reached: needs Admin, not Viewer')).toBeInTheDocument();

    await choose(user, 'Page', 'API keys');
    await choose(user, 'Member', 'Sam Okafor');
    expect(status()).toHaveTextContent('Sam cannot open API keys');
    expect(screen.getByText('Denied: needs 2FA, and Sam has it off')).toBeInTheDocument();

    await choose(user, 'Member', 'Priya Shah');
    expect(status()).toHaveTextContent('Priya can open API keys');
    expect(screen.getByText('Needs 2FA, and Priya has it on')).toBeInTheDocument();
    expect(screen.getByText('Allowed: the Admin role can open API keys')).toBeInTheDocument();
  });
});
