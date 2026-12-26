import { Label } from '@repo/ui/components/label';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

describe('Label', () => {
  it('names the control it points at', () => {
    render(
      <>
        <Label htmlFor="email">Email</Label>
        <input id="email" />
      </>,
    );

    expect(screen.getByRole('textbox', { name: 'Email' })).toBeInTheDocument();
  });

  it('toggles its checkbox when clicked', async () => {
    render(
      <>
        <Label htmlFor="terms">Accept terms</Label>
        <input id="terms" type="checkbox" />
      </>,
    );

    await userEvent.click(screen.getByText('Accept terms'));

    expect(screen.getByRole('checkbox')).toBeChecked();
  });
});
