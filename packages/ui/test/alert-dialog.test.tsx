import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@repo/ui/components/alert-dialog';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Confirm = ({
  onDelete,
  onOpenChange,
}: {
  onDelete?: () => void;
  onOpenChange?: (open: boolean) => void;
}) => (
  <AlertDialog onOpenChange={onOpenChange}>
    <AlertDialogTrigger>Delete project</AlertDialogTrigger>
    <AlertDialogContent size="sm">
      <AlertDialogTitle>Delete this project?</AlertDialogTitle>
      <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
      <AlertDialogCancel>Cancel</AlertDialogCancel>
      <AlertDialogAction onClick={onDelete}>Delete</AlertDialogAction>
    </AlertDialogContent>
  </AlertDialog>
);

const open = async () => userEvent.click(screen.getByRole('button', { name: 'Delete project' }));

describe('AlertDialog', () => {
  it('opens a named and described alertdialog', async () => {
    render(<Confirm />);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    await open();

    const dialog = screen.getByRole('alertdialog', { name: 'Delete this project?' });
    expect(dialog).toHaveAccessibleDescription('This cannot be undone.');
    expect(dialog).toHaveAttribute('data-size', 'sm');
  });

  it('closes on Cancel without running the action', async () => {
    const onDelete = vi.fn();
    const onOpenChange = vi.fn();
    render(<Confirm onDelete={onDelete} onOpenChange={onOpenChange} />);
    await open();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(onOpenChange.mock.lastCall?.at(0)).toBe(false);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('runs the action handler', async () => {
    const onDelete = vi.fn();
    render(<Confirm onDelete={onDelete} />);
    await open();

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    render(<Confirm />);
    await open();

    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete project' })).toHaveFocus(),
    );
  });
});

describe('AlertDialog layout parts', () => {
  it('groups media, text and actions, forwarding props', async () => {
    render(
      <AlertDialog defaultOpen>
        <AlertDialogContent>
          <AlertDialogHeader data-testid="header" className="custom">
            <AlertDialogMedia>!</AlertDialogMedia>
            <AlertDialogTitle>Leave?</AlertDialogTitle>
            <AlertDialogDescription>Unsaved work is lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter data-testid="footer">
            <AlertDialogCancel>Stay</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    );

    const dialog = await screen.findByRole('alertdialog', { name: 'Leave?' });

    expect(dialog).toHaveAttribute('data-size', 'default');
    expect(screen.getByTestId('header')).toHaveClass('custom');
    expect(screen.getByText('!')).toHaveAttribute('data-slot', 'alert-dialog-media');
    expect(screen.getByTestId('footer')).toContainElement(
      screen.getByRole('button', { name: 'Stay' }),
    );
  });
});
