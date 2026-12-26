import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@repo/ui/components/command';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Palette = ({ onSelect }: { onSelect?: (value: string) => void }) => (
  <Command>
    <CommandInput placeholder="Search" />
    <CommandList>
      <CommandEmpty>No results.</CommandEmpty>
      <CommandGroup heading="Files">
        <CommandItem onSelect={onSelect}>
          Open file <CommandShortcut>⌘O</CommandShortcut>
        </CommandItem>
        <CommandItem onSelect={onSelect}>Save file</CommandItem>
      </CommandGroup>
      <CommandGroup heading="Account">
        <CommandItem keywords={['exit']} onSelect={onSelect}>
          Log out
        </CommandItem>
      </CommandGroup>
    </CommandList>
  </Command>
);

describe('Command', () => {
  it('lists every item under its heading', () => {
    render(<Palette />);

    expect(screen.getAllByRole('option')).toHaveLength(3);
    expect(screen.getByText('Files')).toBeInTheDocument();
  });

  it('filters items by their text as the user types', async () => {
    render(<Palette />);

    await userEvent.type(screen.getByPlaceholderText('Search'), 'save');

    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('option', { name: /save file/i })).toBeInTheDocument();
  });

  it('matches keywords that are not visible', async () => {
    render(<Palette />);

    await userEvent.type(screen.getByPlaceholderText('Search'), 'exit');

    expect(screen.getByRole('option', { name: /log out/i })).toBeInTheDocument();
  });

  it('runs onSelect from the keyboard and keeps the search text', async () => {
    const onSelect = vi.fn();
    render(<Palette onSelect={onSelect} />);
    const input = screen.getByPlaceholderText('Search');

    await userEvent.type(input, 'open');
    await userEvent.keyboard('{Enter}');

    expect(onSelect).toHaveBeenCalledWith('Open file');
    expect(input).toHaveValue('open');
  });

  it('shows the empty message and no options when nothing matches', async () => {
    render(<Palette />);

    await userEvent.type(screen.getByPlaceholderText('Search'), 'zzz');

    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText('No results.')).toBeInTheDocument();
  });
});
