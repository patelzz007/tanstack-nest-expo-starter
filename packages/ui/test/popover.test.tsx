import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@repo/ui/components/popover';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Settings = ({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) => (
  <Popover onOpenChange={(open) => onOpenChange?.(open)}>
    <PopoverTrigger>Settings</PopoverTrigger>
    <PopoverContent>
      <PopoverHeader>
        <PopoverTitle>Dimensions</PopoverTitle>
        <PopoverDescription>Set the layer size.</PopoverDescription>
      </PopoverHeader>
    </PopoverContent>
  </Popover>
);

describe('Popover', () => {
  it('opens a dialog named and described by its header', async () => {
    const onOpenChange = vi.fn();
    render(<Settings onOpenChange={onOpenChange} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Settings' }));

    const dialog = await screen.findByRole('dialog', { name: 'Dimensions' });
    expect(dialog).toHaveAccessibleDescription('Set the layer size.');
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    const onOpenChange = vi.fn();
    render(<Settings onOpenChange={onOpenChange} />);
    const trigger = screen.getByRole('button', { name: 'Settings' });

    await userEvent.click(trigger);
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});
