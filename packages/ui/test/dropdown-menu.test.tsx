import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@repo/ui/components/dropdown-menu';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Actions = ({
  onRename,
  onSort,
}: {
  onRename?: () => void;
  onSort?: (value: string) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
    <DropdownMenuContent>
      <DropdownMenuItem onClick={onRename}>Rename</DropdownMenuItem>
      <DropdownMenuItem disabled>Archive</DropdownMenuItem>
      <DropdownMenuRadioGroup defaultValue="name" onValueChange={onSort}>
        <DropdownMenuRadioItem value="name">By name</DropdownMenuRadioItem>
        <DropdownMenuRadioItem value="date">By date</DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>Share</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuItem>Email</DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </DropdownMenuContent>
  </DropdownMenu>
);

const trigger = () => screen.getByRole('button', { name: 'Actions' });
const gone = () => waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

describe('DropdownMenu', () => {
  it('runs an item and closes', async () => {
    const onRename = vi.fn();
    render(<Actions onRename={onRename} />);
    await userEvent.click(trigger());

    await userEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));

    expect(onRename).toHaveBeenCalledTimes(1);
    await gone();
  });

  it('is operable from the keyboard and returns focus', async () => {
    render(<Actions />);
    trigger().focus();

    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveFocus());
    await userEvent.keyboard('{Escape}');

    await gone();
    await waitFor(() => expect(trigger()).toHaveFocus());
  });

  it('reports radio selection and disabled items', async () => {
    const onSort = vi.fn();
    render(<Actions onSort={onSort} />);
    await userEvent.click(trigger());
    expect(await screen.findByRole('menuitemradio', { name: 'By name' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: 'Archive' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    await userEvent.click(screen.getByRole('menuitemradio', { name: 'By date' }));

    expect(onSort.mock.lastCall?.at(0)).toBe('date');
    expect(screen.getByRole('menuitemradio', { name: 'By date' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('opens a submenu with ArrowRight', async () => {
    render(<Actions />);
    await userEvent.click(trigger());
    const share = await screen.findByRole('menuitem', { name: 'Share' });

    share.focus();
    await userEvent.keyboard('{ArrowRight}');

    expect(await screen.findByRole('menuitem', { name: 'Email' })).toBeInTheDocument();
    expect(share).toHaveAttribute('aria-expanded', 'true');
  });

  it('groups items under a label, with separators, shortcuts and checkable items', async () => {
    const onCheckedChange = vi.fn();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuPortal>
          <span>portalled</span>
        </DropdownMenuPortal>
        <DropdownMenuContent>
          <DropdownMenuGroup>
            <DropdownMenuLabel inset>View</DropdownMenuLabel>
            <DropdownMenuCheckboxItem onCheckedChange={onCheckedChange}>
              Grid
            </DropdownMenuCheckboxItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem>
            Save<DropdownMenuShortcut>S</DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    await userEvent.click(trigger());

    expect(await screen.findByRole('group', { name: 'View' })).toBeInTheDocument();
    expect(screen.getByText('portalled')).toBeInTheDocument();
    expect(screen.getByRole('separator')).toHaveAttribute('data-slot', 'dropdown-menu-separator');
    expect(screen.getByText('S')).toHaveAttribute('data-slot', 'dropdown-menu-shortcut');
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Grid' }));
    expect(onCheckedChange.mock.lastCall?.at(0)).toBe(true);
  });
});
