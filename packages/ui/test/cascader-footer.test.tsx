import { DirectionProvider } from '@base-ui/react/direction-provider';
import {
  Cascader,
  CascaderContent,
  CascaderPanel,
  CascaderStatus,
} from '@repo/ui/components/cascader/cascader';
import {
  CascaderAction,
  CascaderFooter,
  CascaderSubmenu,
  CascaderSubmenuContent,
  CascaderSubmenuTrigger,
  useCascaderHasActions,
  useCascaderSubmenu,
} from '@repo/ui/components/cascader/cascader-footer';
import { CascaderInput } from '@repo/ui/components/cascader/cascader-nav';
import type { CascaderActionItem } from '@repo/ui/components/cascader/cascader-types';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

const HasActions = () => <span>{String(useCascaderHasActions())}</span>;

const Root = ({ actions, children }: { actions?: CascaderActionItem[]; children?: ReactNode }) => (
  <Cascader inline items={[]} actions={actions}>
    <CascaderPanel>
      <CascaderInput />
      {children ?? <CascaderFooter />}
      <HasActions />
      <CascaderStatus />
    </CascaderPanel>
  </Cascader>
);

const button = (name: RegExp) => screen.getByRole('button', { name });
const item = (name: RegExp) => screen.getByRole('menuitem', { name });
const findItem = (name: RegExp) => screen.findByRole('menuitem', { name });
const closed = () => waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

describe('CascaderFooter', () => {
  it('renders nothing without actions or children', () => {
    render(<Root />);
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText('false')).toBeInTheDocument();
  });

  it('draws the root actions and fires the enabled ones only', async () => {
    const create = vi.fn();
    const blocked = vi.fn();
    render(
      <Root
        actions={[
          { value: 'new', label: 'Create', icon: <i>+</i>, onSelect: create },
          { label: 'Blocked', disabled: true, onSelect: blocked },
          { label: <b>Rich</b> },
          { label: 'Empty menu', items: [] },
        ]}
      />,
    );
    expect(screen.getByRole('group', { name: 'Actions' })).toBeInTheDocument();
    expect(screen.getByText('true')).toBeInTheDocument();
    await userEvent.click(button(/create/i));
    await userEvent.click(button(/blocked/i));
    expect(create).toHaveBeenCalledOnce();
    expect(blocked).not.toHaveBeenCalled();
    expect(button(/blocked/i)).toHaveAttribute('aria-disabled', 'true');
    expect(button(/rich/i)).toBeInTheDocument();
  });

  it('moves between commands with the arrows and returns to the search field at either end', async () => {
    const onKeyDown = vi.fn();
    const outer = vi.fn();
    render(
      <Root>
        <div onKeyDown={outer}>
          <CascaderFooter onKeyDown={onKeyDown}>
            <CascaderAction>One</CascaderAction>
            <CascaderAction>Two</CascaderAction>
            <span>text</span>
          </CascaderFooter>
        </div>
      </Root>,
    );
    act(() => button(/one/i).focus());
    await userEvent.keyboard('{ArrowDown}');
    expect(button(/two/i)).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    expect(button(/one/i)).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.getByRole('combobox')).toHaveFocus();
    act(() => button(/two/i).focus());
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('combobox')).toHaveFocus();
    expect(outer).not.toHaveBeenCalled();
    // An arrow from something that is not a command is swallowed and moves nothing.
    act(() => screen.getByRole('combobox').focus());
    fireEvent.keyDown(screen.getByText('text'), { key: 'ArrowDown' });
    expect(screen.getByRole('combobox')).toHaveFocus();
    act(() => button(/two/i).focus());
    await userEvent.keyboard('{Home}{Escape}');
    expect(outer).toHaveBeenCalledOnce();
    fireEvent.keyDown(screen.getByRole('group'), { key: 'ArrowDown' });
    expect(onKeyDown).toHaveBeenCalled();
  });

  it('leaves keys to a consumer that prevents them', () => {
    const outer = vi.fn();
    render(
      <Root>
        <div onKeyDown={outer}>
          <CascaderFooter onKeyDown={(event) => event.preventDefault()}>
            <CascaderAction>One</CascaderAction>
          </CascaderFooter>
        </div>
      </Root>,
    );
    fireEvent.keyDown(button(/one/i), { key: 'ArrowDown' });
    expect(outer).toHaveBeenCalled();
  });

  it('works outside a panel', () => {
    render(
      <Cascader inline items={[]}>
        <CascaderFooter>
          <CascaderAction>One</CascaderAction>
        </CascaderFooter>
      </Cascader>,
    );
    act(() => button(/one/i).focus());
    fireEvent.keyDown(button(/one/i), { key: 'ArrowDown' });
    expect(button(/one/i)).toHaveFocus();
  });
});

describe('CascaderAction', () => {
  it('runs onClick then onSelect unless the click was prevented', async () => {
    const onSelect = vi.fn();
    const onKeyDown = vi.fn();
    render(
      <Root>
        <CascaderAction
          onSelect={onSelect}
          onClick={(event) => event.preventDefault()}
          onKeyDown={onKeyDown}
        >
          Vetoed
        </CascaderAction>
        <CascaderAction disabled onKeyDown={onKeyDown} onSelect={onSelect}>
          Off
        </CascaderAction>
      </Root>,
    );
    await userEvent.click(button(/vetoed/i));
    fireEvent.keyDown(button(/vetoed/i), { key: 'x' });
    expect(onKeyDown).toHaveBeenCalledOnce();
    fireEvent.keyDown(button(/off/i), { key: 'x' });
    expect(fireEvent.keyDown(button(/off/i), { key: 'Enter' })).toBe(false);
    expect(fireEvent.keyDown(button(/off/i), { key: ' ' })).toBe(false);
    expect(onSelect).not.toHaveBeenCalled();
    expect(onKeyDown).toHaveBeenCalledOnce();
  });
});

describe('footer submenu', () => {
  const archive = vi.fn();
  const actions: CascaderActionItem[] = [
    {
      label: 'More',
      icon: <i>m</i>,
      items: [
        { label: 'Apple', group: 'Fruit', icon: <i>a</i> },
        { value: 'av', label: 'Avocado', group: 'Fruit' },
        { label: 'Banana', disabled: true },
        { label: <b>Archive</b>, onSelect: archive },
      ],
    },
  ];
  const trigger = () => button(/more/i);
  const openByKey = async (key = '{ArrowRight}') => {
    act(() => trigger().focus());
    await userEvent.keyboard(key);
    await waitFor(() => expect(item(/apple/i)).toHaveFocus());
  };

  it('opens on the arrow with focus on the first entry, grouped', async () => {
    render(<Root actions={actions} />);
    expect(trigger()).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger()).toHaveTextContent('opens a menu');
    await openByKey();
    expect(screen.getByRole('group', { name: 'Fruit' })).toBeInTheDocument();
    expect(screen.getByRole('menu', { name: /more/i })).toBeInTheDocument();
  });

  it.each(['{Enter}', ' '])('opens from %j onto the first entry', async (key) => {
    render(<Root actions={actions} />);
    await openByKey(key);
  });

  it('roves with arrows, Home, End and type-ahead', async () => {
    render(<Root actions={actions} />);
    await openByKey();
    await userEvent.keyboard('{ArrowDown}');
    expect(item(/avocado/i)).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    expect(item(/archive/i)).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(item(/apple/i)).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(item(/archive/i)).toHaveFocus();
    await userEvent.keyboard('b');
    expect(item(/banana/i)).toHaveFocus();
    fireEvent.keyDown(item(/banana/i), { key: 'z' });
    fireEvent.keyDown(item(/banana/i), { key: 'a', ctrlKey: true });
    fireEvent.keyDown(item(/banana/i), { key: 'a', metaKey: true });
    fireEvent.keyDown(item(/banana/i), { key: 'a', altKey: true });
    fireEvent.keyDown(item(/banana/i), { key: 'Shift' });
    expect(item(/banana/i)).toHaveFocus();
  });

  it('extends the type-ahead prefix while keys keep coming, from the popup too', async () => {
    render(<Root actions={actions} />);
    await userEvent.click(trigger());
    const menu = await screen.findByRole('menu');
    await findItem(/apple/i);
    act(() => menu.focus());
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(item(/archive/i)).toHaveFocus();
    act(() => menu.focus());
    fireEvent.keyDown(menu, { key: 'a' });
    expect(item(/avocado/i)).toHaveFocus();
    fireEvent.keyDown(item(/avocado/i), { key: 'v' });
    expect(item(/avocado/i)).toHaveFocus();
  });

  it.each(['{ArrowLeft}', '{Tab}'])('closes on %s and returns to its row', async (key) => {
    render(<Root actions={actions} />);
    await openByKey();
    await userEvent.keyboard(key);
    await closed();
  });

  it('runs a command then closes', async () => {
    render(<Root actions={actions} />);
    await openByKey();
    await userEvent.click(item(/archive/i));
    expect(archive).toHaveBeenCalled();
    await closed();
    await openByKey();
    await userEvent.click(item(/apple/i));
    await closed();
  });

  it('mirrors the open and close keys right-to-left', async () => {
    render(
      <DirectionProvider direction="rtl">
        <Root actions={actions} />
      </DirectionProvider>,
    );
    await openByKey('{ArrowLeft}');
    await userEvent.keyboard('{ArrowRight}');
    await closed();
  });

  it('keeps a disabled row shut however it is pressed', async () => {
    const onOpenChange = vi.fn();
    const onClick = vi.fn();
    render(
      <Root>
        <CascaderSubmenu onOpenChange={onOpenChange}>
          <CascaderSubmenuTrigger disabled onClick={onClick}>
            Locked
          </CascaderSubmenuTrigger>
        </CascaderSubmenu>
      </Root>,
    );
    const locked = button(/locked/i);
    await userEvent.click(locked);
    expect(fireEvent.keyDown(locked, { key: 'Enter' })).toBe(false);
    expect(fireEvent.keyDown(locked, { key: ' ' })).toBe(false);
    fireEvent.keyDown(locked, { key: 'ArrowRight' });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('passes clicks and keys to the caller, who may veto the arrow', async () => {
    const onClick = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <Root>
        <CascaderSubmenu onOpenChange={onOpenChange}>
          <CascaderSubmenuTrigger
            onClick={onClick}
            onKeyDown={(event) => event.key === 'ArrowRight' && event.preventDefault()}
          >
            Mine
          </CascaderSubmenuTrigger>
        </CascaderSubmenu>
      </Root>,
    );
    fireEvent.keyDown(button(/mine/i), { key: 'ArrowRight' });
    fireEvent.keyDown(button(/mine/i), { key: 'q' });
    expect(onOpenChange).not.toHaveBeenCalled();
    await userEvent.click(button(/mine/i));
    expect(onClick).toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
  });

  it('can be controlled, holding no entries, and lets a custom entry close it', async () => {
    const onOpenChange = vi.fn();
    const Close = () => {
      const { close } = useCascaderSubmenu();
      return <button onClick={close}>done</button>;
    };
    const onKeyDown = vi.fn();
    render(
      <Root>
        <CascaderSubmenu open onOpenChange={onOpenChange}>
          <CascaderSubmenuTrigger>Ctl</CascaderSubmenuTrigger>
          <CascaderSubmenuContent onKeyDown={onKeyDown}>
            <Close />
          </CascaderSubmenuContent>
        </CascaderSubmenu>
      </Root>,
    );
    fireEvent.keyDown(await screen.findByRole('menu'), { key: 'ArrowDown' });
    expect(onKeyDown).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'done' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('focuses the popup when a keyboard open finds no entry, and respects a veto', async () => {
    render(
      <Root>
        <CascaderSubmenu defaultOpen={false}>
          <CascaderSubmenuTrigger>Bare</CascaderSubmenuTrigger>
          <CascaderSubmenuContent onKeyDown={(event) => event.preventDefault()}>
            <CascaderAction>Only</CascaderAction>
          </CascaderSubmenuContent>
        </CascaderSubmenu>
        <CascaderSubmenu>
          <CascaderSubmenuTrigger>Hollow</CascaderSubmenuTrigger>
          <CascaderSubmenuContent>nothing</CascaderSubmenuContent>
        </CascaderSubmenu>
      </Root>,
    );
    act(() => button(/hollow/i).focus());
    await userEvent.keyboard('{ArrowRight}');
    const menu = await screen.findByRole('menu');
    await waitFor(() => expect(menu).toBeInTheDocument());
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    fireEvent.keyDown(menu, { key: 'Escape' });
    act(() => button(/bare/i).focus());
    await userEvent.keyboard('{ArrowRight}');
    fireEvent.keyDown(await findItem(/only/i), { key: 'ArrowLeft' });
    expect(item(/only/i)).toBeInTheDocument();
  });

  it('turns one Escape into two while a flyout is open', async () => {
    const onOpenChange = vi.fn();
    render(
      <Cascader items={[]} actions={actions} defaultOpen onOpenChange={onOpenChange}>
        <CascaderContent>
          <CascaderInput />
          <CascaderFooter />
        </CascaderContent>
      </Cascader>,
    );
    await userEvent.click(await screen.findByRole('button', { name: /more/i }));
    const flyout = await screen.findByRole('menu');
    // The flyout takes focus a frame after it mounts; moving focus before then races it.
    await waitFor(() => expect(flyout).toContainElement(document.querySelector(':focus')));
    act(() => screen.getByRole('combobox').focus());
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).not.toHaveBeenCalled();
    await closed();
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false, { reason: 'escape-key' });
  });

  it('refuses parts used outside a submenu', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Outside = () => {
      useCascaderSubmenu();
      return null;
    };
    expect(() => render(<Outside />)).toThrow(
      'useCascaderSubmenu must be used within a CascaderSubmenu',
    );
    vi.restoreAllMocks();
  });
});
