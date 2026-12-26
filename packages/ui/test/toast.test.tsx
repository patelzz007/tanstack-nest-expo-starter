import { Toaster, createToastManager } from '@repo/ui/components/toast';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const setup = () => {
  const manager = createToastManager();
  render(<Toaster toastManager={manager} />);
  return manager;
};

describe('Toaster', () => {
  it('shows toasts added through the manager', () => {
    const manager = setup();

    act(() => {
      manager.add({ title: 'Saved', description: 'All changes are stored.' });
    });

    expect(screen.getByRole('dialog', { name: 'Saved' })).toHaveAccessibleDescription(
      'All changes are stored.',
    );
  });

  it('dismisses a toast from its close button', async () => {
    const manager = setup();
    act(() => {
      manager.add({ title: 'Saved' });
    });

    await userEvent.click(screen.getByLabelText('Close toast'));

    await waitFor(() => expect(screen.queryByText('Saved')).not.toBeInTheDocument());
  });

  it('runs the action of a toast', async () => {
    const manager = setup();
    const onClick = vi.fn();
    act(() => {
      manager.add({ title: 'Deleted', actionProps: { children: 'Undo', onClick } });
    });

    await userEvent.click(screen.getByText('Undo'));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each(['success', 'info', 'warning', 'error', 'loading'])(
    'adds an icon to %s toasts',
    (type) => {
      const manager = setup();

      act(() => {
        manager.add({ title: 'Typed', type });
      });

      expect(
        screen.getByRole('dialog').querySelector('[data-slot="toast-icon"] svg'),
      ).toHaveAttribute('aria-hidden', 'true');
    },
  );

  it('has no icon for untyped toasts', () => {
    const manager = setup();

    act(() => {
      manager.add({ title: 'Plain' });
    });

    expect(screen.getByRole('dialog').querySelector('[data-slot="toast-icon"]')).toBeNull();
  });
});
