import { Alert, AlertAction, AlertDescription, AlertTitle } from '@repo/ui/components/alert';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

describe('Alert', () => {
  it('announces its title and description as an alert', () => {
    render(
      <Alert>
        <AlertTitle>Saved</AlertTitle>
        <AlertDescription>Your changes are live.</AlertDescription>
      </Alert>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('SavedYour changes are live.');
  });

  it('styles the destructive variant differently from the default', () => {
    render(
      <>
        <Alert>Plain</Alert>
        <Alert variant="destructive">Broken</Alert>
      </>,
    );
    const [plain, broken] = screen.getAllByRole('alert');

    expect(plain).toHaveClass('bg-card');
    expect(broken).toHaveClass('border-destructive/30');
    expect(broken).not.toHaveClass('bg-card');
  });

  it('keeps actions clickable', async () => {
    const onUndo = vi.fn();
    render(
      <Alert>
        <AlertAction>
          <button type="button" onClick={onUndo}>
            Undo
          </button>
        </AlertAction>
      </Alert>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

    expect(onUndo).toHaveBeenCalledTimes(1);
  });
});
