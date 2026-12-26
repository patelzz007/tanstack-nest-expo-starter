import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@repo/ui/components/card';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

describe('Card', () => {
  it('composes header, content and footer in reading order with a working action', async () => {
    const onEdit = vi.fn();
    render(
      <Card data-testid="card">
        <CardHeader>
          <CardTitle>Plan</CardTitle>
          <CardDescription>Pro tier</CardDescription>
          <CardAction>
            <button type="button" onClick={onEdit}>
              Edit
            </button>
          </CardAction>
        </CardHeader>
        <CardContent>Renews monthly.</CardContent>
        <CardFooter>Billed to team</CardFooter>
      </Card>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));

    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('card')).toHaveTextContent(
      'PlanPro tierEditRenews monthly.Billed to team',
    );
  });

  it('supports a compact size', () => {
    render(
      <>
        <Card data-testid="regular" />
        <Card data-testid="small" size="sm" />
      </>,
    );

    expect(screen.getByTestId('regular')).toHaveAttribute('data-size', 'default');
    expect(screen.getByTestId('small')).toHaveAttribute('data-size', 'sm');
  });
});
