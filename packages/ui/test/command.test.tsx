import { Autocomplete as AutocompletePrimitive } from '@base-ui/react/autocomplete';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@repo/ui/components/command';
import { fireEvent, render, screen } from '@testing-library/react';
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

describe('Command item text and parts', () => {
  const search = async (text: string): Promise<void> => {
    await userEvent.type(screen.getByRole('combobox'), text);
  };

  it('reads numbers, bigints and nested nodes, and skips what renders nothing', () => {
    const onSelect = vi.fn();
    render(
      <Command>
        <CommandInput />
        <CommandList>
          <CommandItem onSelect={onSelect}>
            Page {4}
            {null}
            {undefined}
            {false}
            {true}
            <b>
              <i>{10n}</i>
            </b>
          </CommandItem>
        </CommandList>
      </Command>,
    );

    fireEvent.click(screen.getByRole('option'));

    expect(onSelect).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^Page\s+4\s+10$/));
  });

  it('gives an iterable that is not an array no text', () => {
    const onSelect = vi.fn();
    render(
      <Command>
        <CommandList>
          <CommandItem onSelect={onSelect}>{new Set(['hidden'])}</CommandItem>
        </CommandList>
      </Command>,
    );

    fireEvent.click(screen.getByRole('option'));

    expect(onSelect).toHaveBeenCalledExactlyOnceWith('');
  });

  it('prefers an explicit value over the visible text', async () => {
    render(
      <Command filter={(text, query) => text === query}>
        <CommandInput />
        <CommandList>
          <CommandGroup>
            <CommandItem value="preferences">Settings</CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>,
    );

    await search('preferences');

    expect(screen.getByRole('option', { name: 'Settings' })).toBeInTheDocument();
  });

  it('shows separators only while nothing is searched', async () => {
    const { container } = render(
      <Command>
        <CommandInput />
        <CommandList>
          <CommandItem>Alpha</CommandItem>
          <CommandSeparator />
        </CommandList>
      </Command>,
    );
    const separator = (): Element | null =>
      container.querySelector('[data-slot="command-separator"]');
    expect(separator()).not.toBeNull();

    await search('al');

    expect(separator()).toBeNull();
  });

  it('opens in a dialog with a default or custom name', async () => {
    const { rerender } = render(<CommandDialog open>body</CommandDialog>);
    expect(await screen.findByRole('dialog')).toHaveTextContent('body');
    expect(screen.getByText('Command Palette')).toBeInTheDocument();

    rerender(
      <CommandDialog open title="Jump" description="Go anywhere" showCloseButton>
        body
      </CommandDialog>,
    );

    expect(screen.getByText('Go anywhere')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });
});

describe('Command around an autocomplete popup', () => {
  it('keeps the search text when an item is chosen', async () => {
    const onSelect = vi.fn();
    render(
      <Command>
        <CommandInput />
        <AutocompletePrimitive.Portal>
          <AutocompletePrimitive.Positioner>
            <AutocompletePrimitive.Popup>
              <CommandList>
                <CommandItem onSelect={onSelect}>Alpha</CommandItem>
              </CommandList>
            </AutocompletePrimitive.Popup>
          </AutocompletePrimitive.Positioner>
        </AutocompletePrimitive.Portal>
      </Command>,
    );
    await userEvent.type(screen.getByRole('combobox'), 'al');

    await userEvent.click(screen.getByRole('option', { name: 'Alpha' }));

    expect(onSelect).toHaveBeenCalledExactlyOnceWith('Alpha');
    expect(screen.getByRole('combobox')).toHaveValue('al');
  });
});
