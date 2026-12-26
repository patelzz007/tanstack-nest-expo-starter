import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@repo/ui/components/context-menu';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Canvas = ({ onCopy, onPin }: { onCopy?: () => void; onPin?: (checked: boolean) => void }) => (
  <ContextMenu>
    <ContextMenuTrigger>Canvas</ContextMenuTrigger>
    <ContextMenuContent>
      <ContextMenuItem onClick={onCopy}>Copy</ContextMenuItem>
      <ContextMenuItem disabled>Paste</ContextMenuItem>
      <ContextMenuItem variant="destructive">Delete</ContextMenuItem>
      <ContextMenuCheckboxItem onCheckedChange={onPin}>Pinned</ContextMenuCheckboxItem>
    </ContextMenuContent>
  </ContextMenu>
);

const rightClick = () =>
  userEvent.pointer({ keys: '[MouseRight]', target: screen.getByText('Canvas') });

describe('ContextMenu', () => {
  it('opens only on the context-menu gesture', async () => {
    render(<Canvas />);

    await userEvent.click(screen.getByText('Canvas'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await rightClick();

    expect(await screen.findByRole('menu')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveAttribute(
      'data-variant',
      'destructive',
    );
  });

  it('runs an item and closes', async () => {
    const onCopy = vi.fn();
    render(<Canvas onCopy={onCopy} />);
    await rightClick();

    await userEvent.click(await screen.findByRole('menuitem', { name: 'Copy' }));

    expect(onCopy).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('marks disabled items and toggles checkbox items', async () => {
    const onPin = vi.fn();
    render(<Canvas onPin={onPin} />);
    await rightClick();

    expect(await screen.findByRole('menuitem', { name: 'Paste' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Pinned' }));

    expect(onPin.mock.lastCall?.[0]).toBe(true);
    expect(screen.getByRole('menuitemcheckbox', { name: 'Pinned' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('closes on Escape', async () => {
    render(<Canvas />);
    await rightClick();
    await screen.findByRole('menu');

    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });
});
