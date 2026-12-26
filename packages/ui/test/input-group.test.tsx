import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@repo/ui/components/input-group';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

describe('InputGroup', () => {
  it('focuses the input when the addon is clicked', async () => {
    render(
      <InputGroup>
        <InputGroupAddon>https://</InputGroupAddon>
        <InputGroupInput aria-label="Domain" />
      </InputGroup>,
    );

    await userEvent.click(screen.getByText('https://'));

    expect(screen.getByRole('textbox', { name: 'Domain' })).toHaveFocus();
  });

  it('leaves focus on an addon button and does not submit the form', async () => {
    const onClear = vi.fn();
    const onSubmit = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <InputGroup>
          <InputGroupInput aria-label="Query" />
          <InputGroupAddon align="inline-end">
            <InputGroupButton onClick={onClear}>Clear</InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </form>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox')).not.toHaveFocus();
  });

  it('records alignment and size', () => {
    render(
      <InputGroupAddon align="block-end" data-testid="addon">
        <InputGroupButton size="icon-xs" aria-label="Send" />
      </InputGroupAddon>,
    );

    expect(screen.getByTestId('addon')).toHaveAttribute('data-align', 'block-end');
    expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute('data-size', 'icon-xs');
  });
});
