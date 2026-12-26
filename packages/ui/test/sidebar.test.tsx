import {
  Sidebar,
  SidebarContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@repo/ui/components/sidebar';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const State = () => {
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

const App = (props: AppProps) => (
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
const trigger = () => {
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
    const widthOf = () =>
      screen.getByTitle('loading').querySelector<HTMLElement>('[data-sidebar="menu-skeleton-text"]')
        ?.style.cssText ?? '';
    const first = widthOf();

    rerender(tree);

    expect(first).toMatch(/--skeleton-width: [5-8]\d%/);
    expect(widthOf()).toBe(first);
    expect(screen.getByTitle('loading').children).toHaveLength(2);
  });
});
