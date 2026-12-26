import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuPortal,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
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

    expect(onPin).toHaveBeenLastCalledWith(true, expect.anything());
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

describe('ContextMenu structure', () => {
  it('labels groups, picks a radio item and opens a submenu', async () => {
    const onSize = vi.fn();
    render(
      <ContextMenu>
        <ContextMenuTrigger>Canvas</ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuGroup>
            <ContextMenuLabel inset>View</ContextMenuLabel>
            <ContextMenuItem>
              Zoom <ContextMenuShortcut>Z</ContextMenuShortcut>
            </ContextMenuItem>
          </ContextMenuGroup>
          <ContextMenuSeparator />
          <ContextMenuRadioGroup onValueChange={onSize}>
            <ContextMenuRadioItem value="large">Large</ContextMenuRadioItem>
          </ContextMenuRadioGroup>
          <ContextMenuSub>
            <ContextMenuSubTrigger>More</ContextMenuSubTrigger>
            <ContextMenuSubContent>
              <ContextMenuItem>Export</ContextMenuItem>
            </ContextMenuSubContent>
          </ContextMenuSub>
          <ContextMenuPortal>
            <div>portalled note</div>
          </ContextMenuPortal>
        </ContextMenuContent>
      </ContextMenu>,
    );
    await rightClick();

    expect(await screen.findByRole('group', { name: 'View' })).toHaveTextContent('Zoom');
    expect(screen.getByRole('separator')).toBeInTheDocument();
    expect(screen.getByText('portalled note')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Large' }));
    expect(onSize).toHaveBeenLastCalledWith('large', expect.anything());

    screen.getByRole('menuitem', { name: 'More' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(await screen.findByRole('menuitem', { name: 'Export' })).toBeInTheDocument();
  });
});
