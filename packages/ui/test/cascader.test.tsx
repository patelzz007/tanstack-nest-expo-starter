import {
  Cascader,
  CascaderContent,
  CascaderEmpty,
  CascaderList,
  CascaderPanel,
  CascaderStatus,
  CascaderTrigger,
} from '@repo/ui/components/cascader/cascader';
import { CascaderItems } from '@repo/ui/components/cascader/cascader-item';
import {
  CascaderBreadcrumb,
  CascaderInput,
  CascaderNav,
  CascaderValue,
} from '@repo/ui/components/cascader/cascader-nav';
import type { CascaderNode } from '@repo/ui/components/cascader/cascader-types';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

const attributes: CascaderNode[] = [
  { value: 'record-id', label: 'Record ID' },
  {
    value: 'person',
    label: 'Person',
    children: [
      { value: 'person.name', label: 'Name' },
      { value: 'person.email', label: 'Email', keywords: ['mail'] },
    ],
  },
  { value: 'locked', label: 'Locked', disabled: true },
];

const Panel = () => (
  <CascaderPanel>
    <CascaderNav>
      <CascaderInput />
    </CascaderNav>
    <CascaderBreadcrumb />
    <CascaderEmpty />
    <CascaderList>
      <CascaderItems />
    </CascaderList>
    <CascaderStatus />
  </CascaderPanel>
);

const Single = ({ onValueChange }: { onValueChange?: (value: string) => void }) => {
  const [value, setValue] = useState('');
  return (
    <Cascader
      items={attributes}
      value={value}
      onValueChange={(next: string) => {
        setValue(next);
        onValueChange?.(next);
      }}
    >
      <CascaderTrigger aria-label="Attribute">
        <CascaderValue placeholder="Select an attribute" />
      </CascaderTrigger>
      <CascaderContent>
        <Panel />
      </CascaderContent>
    </Cascader>
  );
};

const open = () => userEvent.click(screen.getByLabelText('Attribute'));
const option = (name: RegExp) => screen.findByRole('option', { name });

describe('Cascader', () => {
  it('reports the committed node, path and reason', async () => {
    const onValueChange = vi.fn();
    render(
      <Cascader inline items={attributes} onValueChange={onValueChange}>
        <Panel />
      </Cascader>,
    );

    await userEvent.click(screen.getByRole('option', { name: /person/i }));
    await userEvent.click(await option(/name/i));

    expect(onValueChange).toHaveBeenCalledWith(
      'person.name',
      expect.objectContaining({
        reason: 'select',
        path: [
          expect.objectContaining({ value: 'person' }),
          expect.objectContaining({ value: 'person.name' }),
        ],
      }),
    );
  });

  it('shows the placeholder and lists the root level once opened', async () => {
    render(<Single />);
    expect(screen.getByText('Select an attribute')).toBeInTheDocument();
    expect(screen.queryByRole('option')).not.toBeInTheDocument();

    await open();

    expect(await screen.findAllByRole('option')).toHaveLength(3);
  });

  it('drills into a branch and commits a leaf with its path', async () => {
    const onValueChange = vi.fn();
    render(<Single onValueChange={onValueChange} />);

    await open();
    await userEvent.click(await option(/person/i));
    expect(onValueChange).not.toHaveBeenCalled();
    await userEvent.click(await option(/email/i));

    expect(onValueChange).toHaveBeenCalledWith('person.email');
    await waitFor(() => expect(screen.queryByRole('option')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Attribute')).toHaveTextContent(/Person.*Email/);
  });

  it('navigates into and back out of a branch from the keyboard', async () => {
    render(
      <Cascader inline items={attributes}>
        <Panel />
      </Cascader>,
    );

    await userEvent.click(
      document.querySelector<HTMLInputElement>('[data-slot="cascader-input"]')!,
    );
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}');
    expect(await option(/email/i)).toBeInTheDocument();

    await userEvent.keyboard('{ArrowLeft}');

    expect(await option(/record id/i)).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /email/i })).not.toBeInTheDocument();
  });

  it('does not commit a disabled row', async () => {
    const onValueChange = vi.fn();
    render(<Single onValueChange={onValueChange} />);

    await open();
    await userEvent.click(await option(/locked/i));

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('filters the level as the user types and reports no results', async () => {
    render(<Single />);
    await open();
    const input = await waitFor(() => {
      const element = document.querySelector<HTMLInputElement>('[data-slot="cascader-input"]');
      expect(element).not.toBeNull();
      return element!;
    });

    await userEvent.type(input, 'rec');
    expect(screen.getAllByRole('option')).toHaveLength(1);

    await userEvent.clear(input);
    await userEvent.type(input, 'zzz');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText('No results found.')).toBeInTheDocument();
  });

  it('searches the whole tree by keyword when searchScope is deep', async () => {
    render(
      <Cascader inline items={attributes} searchScope="deep">
        <Panel />
      </Cascader>,
    );

    await userEvent.type(
      document.querySelector<HTMLInputElement>('[data-slot="cascader-input"]')!,
      'mail',
    );

    expect(screen.getByRole('option', { name: /email/i })).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });

  it('toggles several values in multiple mode and stops at max', async () => {
    const onValueChange = vi.fn();
    render(
      <Cascader inline multiple max={1} items={attributes} onValueChange={onValueChange}>
        <Panel />
      </Cascader>,
    );

    await userEvent.click(screen.getByRole('option', { name: /record id/i }));
    expect(onValueChange).toHaveBeenLastCalledWith(['record-id'], expect.anything());
    await userEvent.click(screen.getByRole('option', { name: /person/i }));
    await userEvent.click(await option(/name/i));
    expect(onValueChange).toHaveBeenCalledTimes(1);
  });

  it('loads a level lazily through getChildren', async () => {
    const getChildren = vi.fn(async (node: CascaderNode | null) =>
      node ? [{ value: 'repo.a', label: 'Alpha' }] : [],
    );
    render(
      <Cascader
        inline
        items={[{ value: 'repo', label: 'Repositories', hasChildren: true }]}
        getChildren={getChildren}
      >
        <Panel />
      </Cascader>,
    );

    await userEvent.click(screen.getByRole('option', { name: /repositories/i }));

    expect(await option(/alpha/i)).toBeInTheDocument();
    expect(getChildren).toHaveBeenCalledWith(
      expect.objectContaining({ value: 'repo' }),
      expect.anything(),
    );
  });
});
