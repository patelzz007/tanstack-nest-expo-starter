import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemSeparator,
  ItemTitle,
} from '@repo/ui/components/item';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

describe('Item', () => {
  it('groups items in a list with a separator and working actions', async () => {
    const onInvite = vi.fn();
    render(
      <ItemGroup aria-label="Members">
        <Item role="listitem">
          <ItemContent>
            <ItemTitle>Ada</ItemTitle>
            <ItemDescription>Owner</ItemDescription>
          </ItemContent>
          <ItemActions>
            <button type="button" onClick={onInvite}>
              Invite
            </button>
          </ItemActions>
        </Item>
        <ItemSeparator />
      </ItemGroup>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Invite' }));

    expect(onInvite).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('list', { name: 'Members' })).toContainElement(
      screen.getByRole('listitem'),
    );
    expect(screen.getByRole('separator')).toHaveAttribute('aria-orientation', 'horizontal');
  });

  it('can render as a link', () => {
    render(<Item render={<a href="/ada" />}>Ada</Item>);

    expect(screen.getByRole('link', { name: 'Ada' })).toHaveAttribute('href', '/ada');
  });

  it('applies variant and size', () => {
    render(
      <Item variant="outline" size="xs" data-testid="item">
        Ada
      </Item>,
    );

    expect(screen.getByTestId('item')).toHaveAttribute('data-variant', 'outline');
    expect(screen.getByTestId('item')).toHaveAttribute('data-size', 'xs');
    expect(screen.getByTestId('item')).toHaveClass('border-border', 'py-2');
  });
});
