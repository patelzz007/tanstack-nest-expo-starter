import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarSeparator,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@repo/ui/components/sidebar';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CSSProperties, JSX } from 'react';

const State = (): JSX.Element => {
  const { state, openMobile } = useSidebar();
  return (
    <output>
      {state} {openMobile ? 'mobile-open' : 'mobile-closed'}
    </output>
  );
};

type AppProps = {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const App = (props: AppProps): JSX.Element => (
  <SidebarProvider {...props}>
    <Sidebar collapsible="icon">
      <SidebarContent>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton isActive tooltip="Home page">
              Home
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
    <SidebarTrigger />
    <State />
  </SidebarProvider>
);

// The trigger and the rail share a name; only the trigger is in the tab order.
const trigger = (): HTMLElement => {
  const found = screen
    .getAllByRole('button', { name: 'Toggle Sidebar' })
    .find((button) => button.getAttribute('data-slot') === 'sidebar-trigger');
  if (!found) throw new Error('No sidebar trigger');
  return found;
};

const width = window.innerWidth;

afterEach(() => {
  window.innerWidth = width;
  document.cookie = 'sidebar_state=; max-age=0; path=/';
});

describe('Sidebar', () => {
  it('toggles from the trigger and remembers the choice in a cookie', async () => {
    render(<App />);
    expect(screen.getByRole('status')).toHaveTextContent('expanded');

    await userEvent.click(trigger());

    expect(screen.getByRole('status')).toHaveTextContent('collapsed');
    expect(document.cookie).toContain('sidebar_state=false');

    await userEvent.click(trigger());
    expect(screen.getByRole('status')).toHaveTextContent('expanded');
    expect(document.cookie).toContain('sidebar_state=true');
  });

  it.each(['{Control>}b{/Control}', '{Meta>}b{/Meta}'])('toggles with %s', async (shortcut) => {
    render(<App />);

    await userEvent.keyboard(shortcut);

    expect(screen.getByRole('status')).toHaveTextContent('collapsed');
  });

  it('ignores a plain b keypress', async () => {
    render(<App />);

    await userEvent.keyboard('b');

    expect(screen.getByRole('status')).toHaveTextContent('expanded');
  });

  it('toggles from the rail', async () => {
    render(<App defaultOpen={false} />);

    await userEvent.click(screen.getByTitle('Toggle Sidebar'));

    expect(screen.getByRole('status')).toHaveTextContent('expanded');
  });

  it('leaves a controlled sidebar to its owner', async () => {
    const onOpenChange = vi.fn();
    render(<App open onOpenChange={onOpenChange} />);

    await userEvent.click(trigger());

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.getByRole('status')).toHaveTextContent('expanded');
  });

  it('marks the active menu button', () => {
    render(<App />);

    expect(screen.getByRole('button', { name: 'Home' })).toHaveAttribute('data-active');
  });

  it('shows the tooltip of a collapsed menu button on focus', async () => {
    render(<App defaultOpen={false} />);

    await userEvent.tab();

    expect(await screen.findByText('Home page')).toBeVisible();
  });

  it('opens as a dialog on small screens', async () => {
    window.innerWidth = 500;
    render(<App />);
    expect(screen.queryByRole('button', { name: 'Home' })).not.toBeInTheDocument();

    await userEvent.click(trigger());

    expect(await screen.findByRole('dialog', { name: 'Sidebar' })).toContainElement(
      screen.getByRole('button', { name: 'Home' }),
    );
  });

  it('refuses to work outside its provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<SidebarTrigger />)).toThrow(
      'useSidebar must be used within a SidebarProvider.',
    );

    vi.restoreAllMocks();
  });

  it('keeps a skeleton row at the same width across renders', () => {
    const tree = (
      <SidebarProvider>
        <SidebarMenuSkeleton showIcon title="loading" />
      </SidebarProvider>
    );
    const { rerender } = render(tree);
    const widthOf = (): string =>
      screen.getByTitle('loading').querySelector<HTMLElement>('[data-sidebar="menu-skeleton-text"]')
        ?.style.cssText ?? '';
    const first = widthOf();

    rerender(tree);

    expect(first).toMatch(/--skeleton-width: [5-8]\d%/);
    expect(widthOf()).toBe(first);
    expect(screen.getByTitle('loading').children).toHaveLength(2);
  });
});

describe('Sidebar layout parts', () => {
  it('composes every part with its slot', () => {
    const { container } = render(
      <SidebarProvider>
        <Sidebar collapsible="none" aria-label="Main">
          <SidebarHeader>
            <SidebarInput aria-label="Search" />
          </SidebarHeader>
          <SidebarSeparator />
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Projects</SidebarGroupLabel>
              <SidebarGroupAction aria-label="Add project" />
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton>Design</SidebarMenuButton>
                    <SidebarMenuAction aria-label="More" showOnHover />
                    <SidebarMenuAction aria-label="Pin" />
                    <SidebarMenuBadge>3</SidebarMenuBadge>
                    <SidebarMenuSub>
                      <SidebarMenuSubItem>
                        <SidebarMenuSubButton href="#logo" isActive size="sm">
                          Logo
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                    </SidebarMenuSub>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter>v1</SidebarFooter>
        </Sidebar>
        <SidebarInset>page</SidebarInset>
        <SidebarMenuSkeleton />
      </SidebarProvider>,
    );

    for (const slot of [
      'sidebar',
      'sidebar-header',
      'sidebar-input',
      'sidebar-separator',
      'sidebar-content',
      'sidebar-group',
      'sidebar-group-label',
      'sidebar-group-action',
      'sidebar-group-content',
      'sidebar-menu',
      'sidebar-menu-item',
      'sidebar-menu-button',
      'sidebar-menu-action',
      'sidebar-menu-badge',
      'sidebar-menu-sub',
      'sidebar-menu-sub-item',
      'sidebar-menu-sub-button',
      'sidebar-footer',
      'sidebar-inset',
      'sidebar-menu-skeleton',
    ]) {
      expect(container.querySelector(`[data-slot="${slot}"]`), slot).not.toBeNull();
    }
    expect(screen.getByRole('link', { name: 'Logo' })).toHaveAttribute('data-size', 'sm');
    expect(screen.getByRole('button', { name: 'More' })).toHaveClass('md:opacity-0');
    expect(screen.getByRole('button', { name: 'Pin' })).not.toHaveClass('md:opacity-0');
    expect(container.querySelector('[data-sidebar="menu-skeleton-icon"]')).toBeNull();
  });

  it.each<'floating' | 'inset'>(['floating', 'inset'])('pads the %s variant', (variant) => {
    const { container } = render(
      <SidebarProvider>
        <Sidebar variant={variant} side="right">
          x
        </Sidebar>
      </SidebarProvider>,
    );

    expect(container.querySelector('[data-slot="sidebar-container"]')).toHaveClass('p-2');
  });

  it('lets a style override a width, and reports the trigger click', async () => {
    const onClick = vi.fn();
    const style: CSSProperties & { '--sidebar-width': string } = { '--sidebar-width': '20rem' };
    const { container } = render(
      <SidebarProvider style={style}>
        <SidebarTrigger onClick={onClick} />
        <State />
      </SidebarProvider>,
    );
    const wrapper = container.querySelector<HTMLElement>('[data-slot="sidebar-wrapper"]');

    await userEvent.click(screen.getByRole('button', { name: 'Toggle Sidebar' }));

    expect(wrapper?.style.getPropertyValue('--sidebar-width')).toBe('20rem');
    expect(wrapper?.style.getPropertyValue('--sidebar-width-icon')).toBe('3rem');
    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.getByRole('status')).toHaveTextContent('collapsed');
  });

  it('accepts a new open value directly', async () => {
    const onOpenChange = vi.fn();
    const Close = (): JSX.Element => {
      const { setOpen } = useSidebar();
      return (
        <button type="button" onClick={() => setOpen(false)}>
          close
        </button>
      );
    };
    render(
      <SidebarProvider onOpenChange={onOpenChange}>
        <Close />
      </SidebarProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'close' }));

    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('takes tooltip props as well as text', async () => {
    render(
      <SidebarProvider defaultOpen={false}>
        <SidebarMenuButton tooltip={{ children: 'All settings' }}>Settings</SidebarMenuButton>
      </SidebarProvider>,
    );

    await userEvent.tab();

    expect(await screen.findByText('All settings')).toBeVisible();
  });
});
