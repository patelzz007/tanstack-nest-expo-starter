import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@repo/ui/components/empty';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

describe('Empty', () => {
  it('explains the empty state and offers a next step', async () => {
    const onCreate = vi.fn();
    render(
      <Empty data-testid="empty">
        <EmptyHeader>
          <EmptyTitle>No projects</EmptyTitle>
          <EmptyDescription>Create one to begin.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <button type="button" onClick={onCreate}>
            New project
          </button>
        </EmptyContent>
      </Empty>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'New project' }));

    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('empty')).toHaveTextContent('No projectsCreate one to begin.');
  });

  it('boxes the media only in the icon variant', () => {
    render(
      <>
        <EmptyMedia data-testid="plain" />
        <EmptyMedia data-testid="icon" variant="icon" />
      </>,
    );

    expect(screen.getByTestId('plain')).toHaveAttribute('data-variant', 'default');
    expect(screen.getByTestId('plain')).not.toHaveClass('bg-muted');
    expect(screen.getByTestId('icon')).toHaveClass('bg-muted');
  });
});
