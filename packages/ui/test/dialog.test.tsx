import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@repo/ui/components/dialog';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Profile = ({
  showCloseButton,
  footerClose,
}: {
  showCloseButton?: boolean;
  footerClose?: boolean;
}) => (
  <Dialog>
    <DialogTrigger>Edit profile</DialogTrigger>
    <DialogContent showCloseButton={showCloseButton}>
      <DialogTitle>Profile</DialogTitle>
      <DialogDescription>Update your name.</DialogDescription>
      <input aria-label="Name" />
      <DialogFooter showCloseButton={footerClose} />
    </DialogContent>
  </Dialog>
);

const open = () => userEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
const gone = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('Dialog', () => {
  it('opens named and described, with focus moved inside', async () => {
    render(<Profile />);
    await open();
    const dialog = screen.getByRole('dialog', { name: 'Profile' });

    expect(dialog).toHaveAccessibleDescription('Update your name.');
    await waitFor(() =>
      expect(dialog).toContainElement(document.querySelector<HTMLElement>(':focus')),
    );
  });

  it('closes with the corner button', async () => {
    render(<Profile />);
    await open();

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    await gone();
  });

  it('closes on Escape and restores focus', async () => {
    render(<Profile />);
    await open();

    await userEvent.keyboard('{Escape}');

    await gone();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit profile' })).toHaveFocus());
  });

  it('can move the close button into the footer', async () => {
    render(<Profile showCloseButton={false} footerClose />);
    await open();
    expect(screen.getAllByRole('button', { name: 'Close' })).toHaveLength(1);

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    await gone();
  });

  it('closes from a custom close control in a header', async () => {
    render(
      <Dialog defaultOpen>
        <DialogContent showCloseButton={false}>
          <DialogHeader data-testid="header">
            <DialogTitle>Profile</DialogTitle>
          </DialogHeader>
          <DialogClose>Dismiss</DialogClose>
        </DialogContent>
      </Dialog>,
    );
    expect(screen.getByTestId('header')).toHaveAttribute('data-slot', 'dialog-header');

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    await gone();
  });
});
