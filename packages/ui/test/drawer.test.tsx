import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@repo/ui/components/drawer';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Filters = ({
  swipeDirection,
  showSwipeHandle,
  onOpenChange,
}: {
  swipeDirection?: 'down' | 'right';
  showSwipeHandle?: boolean;
  onOpenChange?: (open: boolean) => void;
}) => (
  <Drawer
    swipeDirection={swipeDirection}
    showSwipeHandle={showSwipeHandle}
    onOpenChange={onOpenChange}
  >
    <DrawerTrigger>Filters</DrawerTrigger>
    <DrawerContent>
      <DrawerTitle>Filter results</DrawerTitle>
      <DrawerClose>Done</DrawerClose>
    </DrawerContent>
  </Drawer>
);

const open = () => userEvent.click(screen.getByRole('button', { name: 'Filters' }));
const popup = () => screen.getByRole('dialog', { name: 'Filter results' });

describe('Drawer', () => {
  it('opens a named dialog and closes from its close button', async () => {
    const onOpenChange = vi.fn();
    render(<Filters onOpenChange={onOpenChange} />);
    await open();
    expect(popup()).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Done' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onOpenChange.mock.calls.map(([isOpen]) => isOpen)).toEqual([true, false]);
  });

  it('closes on Escape', async () => {
    render(<Filters />);
    await open();

    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('slides along the y axis by default without a handle', async () => {
    render(<Filters />);
    await open();

    expect(popup()).toHaveAttribute('data-swipe-axis', 'y');
    expect(popup().querySelector('[data-slot="drawer-swipe-handle"]')).not.toBeInTheDocument();
  });

  it('supports a side drawer with a swipe handle', async () => {
    render(<Filters swipeDirection="right" showSwipeHandle />);
    await open();

    expect(popup()).toHaveAttribute('data-swipe-axis', 'x');
    expect(popup().querySelector('[data-slot="drawer-swipe-handle"]')).toBeInTheDocument();
  });
});

describe('Drawer parts and modes', () => {
  it('lays out a described header and footer', async () => {
    render(
      <Drawer defaultOpen swipeDirection="up">
        <DrawerContent>
          <DrawerHeader data-testid="header">
            <DrawerTitle>Share</DrawerTitle>
            <DrawerDescription>Pick a person.</DrawerDescription>
          </DrawerHeader>
          <DrawerFooter data-testid="footer">actions</DrawerFooter>
        </DrawerContent>
      </Drawer>,
    );

    const dialog = await screen.findByRole('dialog', { name: 'Share' });

    expect(dialog).toHaveAccessibleDescription('Pick a person.');
    expect(dialog).toHaveAttribute('data-swipe-axis', 'y');
    expect(screen.getByTestId('header')).toHaveAttribute('data-slot', 'drawer-header');
    expect(screen.getByTestId('footer')).toHaveTextContent('actions');
  });

  it.each([
    [true, 1],
    [false, 0],
  ])('draws an overlay when modal is %s', async (modal, overlays) => {
    render(
      <Drawer defaultOpen modal={modal} swipeDirection="left" snapPoints={[0.5, 1]}>
        <DrawerContent>
          <DrawerTitle>Map</DrawerTitle>
        </DrawerContent>
      </Drawer>,
    );

    const dialog = await screen.findByRole('dialog');

    expect(dialog).toHaveAttribute('data-snap-points');
    expect(dialog).toHaveAttribute('data-swipe-axis', 'x');
    expect(document.querySelectorAll('[data-slot="drawer-overlay"]')).toHaveLength(overlays);
  });

  it('refuses content outside a drawer', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<DrawerContent />)).toThrow('useDrawer must be used within a Drawer.');

    vi.restoreAllMocks();
  });
});
