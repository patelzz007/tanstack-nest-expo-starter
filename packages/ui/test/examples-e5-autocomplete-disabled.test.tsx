/*
 * A disabled field never opens, so the popup the example composes cannot be reached through
 * the field. The root is forced open here to check what that popup would list.
 */
import type * as AutocompleteModule from '@repo/ui/components/autocomplete';
import { Pattern as Disabled } from '@repo/ui/components/examples/c-autocomplete-2';
import { render, screen } from '@testing-library/react';
import { createElement, type ComponentProps, type JSX } from 'react';

vi.mock('@repo/ui/components/autocomplete', async (importOriginal) => {
  const actual = await importOriginal<typeof AutocompleteModule>();
  return {
    ...actual,
    Autocomplete: (props: ComponentProps<typeof actual.Autocomplete>): JSX.Element =>
      createElement(actual.Autocomplete, { ...props, open: true }),
  };
});

describe('disabled autocomplete example', () => {
  it('disables the field and lists every label in its popup', async () => {
    render(<Disabled />);

    expect(screen.getByPlaceholderText('Search items')).toBeDisabled();
    expect(await screen.findByRole('option', { name: 'feature' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'component: tooltip' })).toBeInTheDocument();
  });
});
