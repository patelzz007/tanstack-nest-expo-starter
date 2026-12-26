import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarGroup,
  MenubarLabel,
  MenubarPortal,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarItem,
  MenubarMenu,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarTrigger,
} from '@repo/ui/components/menubar';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

type BarProps = {
  onNew?: () => void;
  onLocked?: () => void;
  onWrap?: (checked: boolean) => void;
  onZoom?: (value: string) => void;
};

const Bar = ({ onNew, onLocked, onWrap, onZoom }: BarProps) => (
  <Menubar>
    <MenubarMenu>
      <MenubarTrigger>File</MenubarTrigger>
      <MenubarContent>
        <MenubarItem onClick={onNew}>New</MenubarItem>
        <MenubarItem disabled onClick={onLocked}>
          Locked
        </MenubarItem>
        <MenubarItem variant="destructive">Delete</MenubarItem>
      </MenubarContent>
    </MenubarMenu>
    <MenubarMenu>
      <MenubarTrigger>View</MenubarTrigger>
      <MenubarContent>
        <MenubarCheckboxItem onCheckedChange={(checked) => onWrap?.(checked)}>
          Wrap
        </MenubarCheckboxItem>
        <MenubarRadioGroup defaultValue="100" onValueChange={(value: string) => onZoom?.(value)}>
          <MenubarRadioItem value="100">100%</MenubarRadioItem>
          <MenubarRadioItem value="200">200%</MenubarRadioItem>
        </MenubarRadioGroup>
      </MenubarContent>
    </MenubarMenu>
  </Menubar>
);

describe('Menubar', () => {
  it('is a menubar whose menus start closed', () => {
    render(<Bar />);

    expect(screen.getByRole('menubar')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'File' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('opens a menu on click and closes it after running an item', async () => {
    const onNew = vi.fn();
    render(<Bar onNew={onNew} />);

    await userEvent.click(screen.getByRole('menuitem', { name: 'File' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'New' }));

    expect(onNew).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('marks disabled and destructive items and ignores clicks on disabled ones', async () => {
    const onLocked = vi.fn();
    render(<Bar onLocked={onLocked} />);

    await userEvent.click(screen.getByRole('menuitem', { name: 'File' }));
    const locked = await screen.findByRole('menuitem', { name: 'Locked' });
    await userEvent.click(locked);

    expect(locked).toHaveAttribute('aria-disabled', 'true');
    expect(onLocked).not.toHaveBeenCalled();
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveAttribute(
      'data-variant',
      'destructive',
    );
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    render(<Bar />);
    const trigger = screen.getByRole('menuitem', { name: 'File' });

    await userEvent.click(trigger);
    await screen.findByRole('menu');
    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it('moves between top-level menus with the arrow keys', async () => {
    render(<Bar />);

    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');

    expect(screen.getByRole('menuitem', { name: 'View' })).toHaveFocus();
  });

  it('reports checkbox and radio choices', async () => {
    const onWrap = vi.fn();
    const onZoom = vi.fn();
    render(<Bar onWrap={onWrap} onZoom={onZoom} />);

    await userEvent.click(screen.getByRole('menuitem', { name: 'View' }));
    const wrap = await screen.findByRole('menuitemcheckbox', { name: 'Wrap' });
    expect(wrap).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(wrap);
    expect(onWrap).toHaveBeenCalledWith(true);
    expect(wrap).toHaveAttribute('aria-checked', 'true');

    await userEvent.click(screen.getByRole('menuitemradio', { name: '200%' }));
    expect(onZoom).toHaveBeenCalledWith('200');
    expect(screen.getByRole('menuitemradio', { name: '200%' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('menuitemradio', { name: '100%' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('groups items under a label and opens a submenu', async () => {
    render(
      <Menubar>
        <MenubarMenu>
          <MenubarTrigger>Edit</MenubarTrigger>
          <MenubarPortal>
            <span>portalled</span>
          </MenubarPortal>
          <MenubarContent>
            <MenubarGroup>
              <MenubarLabel inset>History</MenubarLabel>
              <MenubarItem>
                Undo<MenubarShortcut>Z</MenubarShortcut>
              </MenubarItem>
            </MenubarGroup>
            <MenubarSeparator />
            <MenubarSub>
              <MenubarSubTrigger inset>Find</MenubarSubTrigger>
              <MenubarSubContent>
                <MenubarItem>Find next</MenubarItem>
              </MenubarSubContent>
            </MenubarSub>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>,
    );

    await userEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    const find = await screen.findByRole('menuitem', { name: 'Find' });
    find.focus();
    await userEvent.keyboard('{ArrowRight}');

    expect(await screen.findByRole('menuitem', { name: 'Find next' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'History' })).toBeInTheDocument();
    expect(screen.getByText('portalled')).toBeInTheDocument();
    expect(screen.getByText('Z')).toHaveAttribute('data-slot', 'menubar-shortcut');
    expect(screen.getByRole('separator')).toHaveAttribute('data-slot', 'menubar-separator');
  });
});
