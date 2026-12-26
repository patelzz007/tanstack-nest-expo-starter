import {
  ButtonGroup,
  ButtonGroupSeparator,
  ButtonGroupText,
} from '@repo/ui/components/button-group';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

describe('ButtonGroup', () => {
  it('groups its buttons under an accessible name and keeps tab order', async () => {
    render(
      <ButtonGroup aria-label="Pager">
        <button type="button">Back</button>
        <button type="button">Forward</button>
      </ButtonGroup>,
    );
    expect(screen.getByRole('group', { name: 'Pager' })).toContainElement(
      screen.getByRole('button', { name: 'Back' }),
    );

    await userEvent.tab();
    await userEvent.tab();

    expect(screen.getByRole('button', { name: 'Forward' })).toHaveFocus();
  });

  it('stacks vertically when asked', () => {
    render(<ButtonGroup aria-label="Zoom" orientation="vertical" />);

    expect(screen.getByRole('group')).toHaveAttribute('data-orientation', 'vertical');
    expect(screen.getByRole('group')).toHaveClass('flex-col');
  });

  it('renders text as a custom element and a vertical separator by default', () => {
    render(
      <ButtonGroup>
        <ButtonGroupText render={<label htmlFor="q" />}>Search</ButtonGroupText>
        <ButtonGroupSeparator />
        <input id="q" />
      </ButtonGroup>,
    );

    expect(screen.getByRole('textbox', { name: 'Search' })).toBeInTheDocument();
    expect(screen.getByRole('separator')).toHaveAttribute('aria-orientation', 'vertical');
  });
});
