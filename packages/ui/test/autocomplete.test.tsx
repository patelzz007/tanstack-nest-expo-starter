import {
  Autocomplete,
  AutocompleteArrow,
  AutocompleteCollection,
  AutocompleteGroup,
  AutocompleteGroupLabel,
  AutocompleteRow,
  AutocompleteSeparator,
  AutocompleteStatus,
  AutocompleteValue,
  AutocompleteContent,
  AutocompleteEmpty,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
} from '@repo/ui/components/autocomplete';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const fruits = ['Apple', 'Banana', 'Cherry'];

const Fruit = ({
  onValueChange,
  disabled,
}: {
  onValueChange?: (value: string) => void;
  disabled?: boolean;
}) => (
  <Autocomplete items={fruits} onValueChange={onValueChange}>
    <AutocompleteInput aria-label="Fruit" showClear disabled={disabled} />
    <AutocompleteContent>
      <AutocompleteEmpty>Nothing found.</AutocompleteEmpty>
      <AutocompleteList>
        {(fruit: string) => (
          <AutocompleteItem key={fruit} value={fruit}>
            {fruit}
          </AutocompleteItem>
        )}
      </AutocompleteList>
    </AutocompleteContent>
  </Autocomplete>
);

describe('Autocomplete', () => {
  it('filters suggestions as the user types', async () => {
    render(<Fruit />);

    await userEvent.type(screen.getByRole('combobox', { name: 'Fruit' }), 'an');

    expect(await screen.findByRole('option', { name: 'Banana' })).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });

  it('fills the input from the keyboard', async () => {
    const onValueChange = vi.fn();
    render(<Fruit onValueChange={onValueChange} />);
    const input = screen.getByRole('combobox', { name: 'Fruit' });

    await userEvent.type(input, 'che');
    await screen.findByRole('option', { name: 'Cherry' });
    await userEvent.keyboard('{ArrowDown}{Enter}');

    expect(input).toHaveValue('Cherry');
    expect(onValueChange.mock.lastCall?.at(0)).toBe('Cherry');
  });

  it('shows the empty message when nothing matches', async () => {
    render(<Fruit />);

    await userEvent.type(screen.getByRole('combobox', { name: 'Fruit' }), 'zzz');

    expect(await screen.findByText('Nothing found.')).toBeInTheDocument();
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });

  it('clears the typed text with the Clear button', async () => {
    render(<Fruit />);
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    await userEvent.type(input, 'app');

    await userEvent.click(screen.getByLabelText('Clear'));

    await waitFor(() => expect(input).toHaveValue(''));
  });

  it('does not accept input when disabled', async () => {
    const onValueChange = vi.fn();
    render(<Fruit disabled onValueChange={onValueChange} />);

    await userEvent.type(screen.getByRole('combobox', { name: 'Fruit' }), 'a');

    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });

  it('lays out grouped rows with a status, backdrop, arrow and toggle trigger', async () => {
    render(
      <Autocomplete items={[{ value: 'Fruit', items: fruits }]}>
        <AutocompleteInput aria-label="Produce" showTrigger size="sm" />
        <AutocompleteValue />
        <AutocompleteContent showBackdrop>
          <AutocompleteArrow data-testid="arrow" />
          <AutocompleteStatus>3 results</AutocompleteStatus>
          <AutocompleteList>
            {(group: { value: string; items: string[] }) => (
              <AutocompleteGroup key={group.value} items={group.items}>
                <AutocompleteGroupLabel>{group.value}</AutocompleteGroupLabel>
                <AutocompleteSeparator data-testid="separator" />
                <AutocompleteRow>
                  <AutocompleteCollection>
                    {(fruit: string) => (
                      <AutocompleteItem key={fruit} value={fruit}>
                        {fruit}
                      </AutocompleteItem>
                    )}
                  </AutocompleteCollection>
                </AutocompleteRow>
              </AutocompleteGroup>
            )}
          </AutocompleteList>
        </AutocompleteContent>
      </Autocomplete>,
    );

    await userEvent.click(screen.getByLabelText('Toggle suggestions'));

    expect(await screen.findByRole('group', { name: 'Fruit' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('3 results');
    expect(screen.getByTestId('arrow')).toHaveAttribute('data-slot', 'autocomplete-arrow');
    expect(screen.getByTestId('separator')).toHaveAttribute('data-slot', 'autocomplete-separator');
    expect(screen.getAllByRole('gridcell')).toHaveLength(3);
  });
});
