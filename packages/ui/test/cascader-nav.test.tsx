import { DirectionProvider } from '@base-ui/react/direction-provider';
import {
  Cascader,
  CascaderList,
  CascaderPanel,
  useCascaderActions,
  type CascaderSingleProps,
} from '@repo/ui/components/cascader/cascader';
import { CascaderAction, CascaderFooter } from '@repo/ui/components/cascader/cascader-footer';
import { CascaderItems } from '@repo/ui/components/cascader/cascader-item';
import {
  CascaderBack,
  CascaderBreadcrumb,
  CascaderInput,
  CascaderNav,
  CascaderValue,
} from '@repo/ui/components/cascader/cascader-nav';
import type { CascaderNode, CascaderMode } from '@repo/ui/components/cascader/cascader-types';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';

const items: CascaderNode[] = [
  {
    value: 'a',
    label: 'Alpha',
    icon: <i>A-icon</i>,
    children: [
      {
        value: 'b',
        label: 'Bravo',
        children: [
          {
            value: 'c',
            label: 'Charlie',
            children: [{ value: 'd', label: 'Delta', icon: <i>D-icon</i> }],
          },
        ],
      },
      { value: 'e', label: 'Echo' },
    ],
  },
  { value: 'f', label: 'Foxtrot' },
  { value: 'g', label: 'Golf', disabled: true, children: [{ value: 'h', label: 'Hotel' }] },
  { value: 'lazy', label: 'Empty', hasChildren: true },
];

type RootProps = Partial<CascaderSingleProps>;
type InputProps = ComponentProps<typeof CascaderInput>;

const Harness = ({
  input,
  footer = false,
  ...props
}: RootProps & {
  input?: InputProps;
  footer?: boolean;
}) => (
  <Cascader inline items={items} {...props}>
    <CascaderPanel>
      <CascaderNav>
        <CascaderInput {...input} />
      </CascaderNav>
      <CascaderBreadcrumb />
      <CascaderList>
        <CascaderItems />
      </CascaderList>
      {footer ? (
        <CascaderFooter>
          <CascaderAction>Create</CascaderAction>
        </CascaderFooter>
      ) : null}
    </CascaderPanel>
  </Cascader>
);

const field = () => screen.getByRole<HTMLInputElement>('combobox');
const press = (keys: string) => userEvent.keyboard(keys);
const start = async () => {
  await userEvent.click(field());
};
/** Focus without a click: a click opens the inline panel again, which clears the query. */
const focus = () => act(() => field().focus());
const highlighted = () => document.querySelector('[data-highlighted]')?.textContent ?? '';
const slot = (name: string) => document.querySelector(`[data-slot="${name}"]`);
const slots = (name: string) => [...document.querySelectorAll(`[data-slot="${name}"]`)];

afterEach(() => {
  document.documentElement.removeAttribute('dir');
});

describe('back and breadcrumb', () => {
  it('pop a level, jump to a crumb and collapse the middle', async () => {
    const onPathChange = vi.fn();
    render(<Harness defaultPath={['a', 'b', 'c', 'd']} onPathChange={onPathChange} />);
    expect(screen.getByTitle('Bravo')).toBeInTheDocument();
    const crumbs = slots('cascader-breadcrumb-item');
    expect(crumbs.map((c) => c.textContent)).toEqual(['Alpha', 'Charlie', 'Delta']);
    expect(crumbs.at(-1)).toHaveAttribute('aria-current', 'page');
    await userEvent.click(screen.getByRole('button', { name: 'Alpha' }));
    expect(onPathChange).toHaveBeenLastCalledWith(['a'], { reason: 'breadcrumb' });
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onPathChange).toHaveBeenLastCalledWith([], { reason: 'back' });
    expect(slot('cascader-back')).toBeNull();
    expect(slot('cascader-breadcrumb')).toBeNull();
  });

  it('ignores a crumb whose node is no longer on the path', () => {
    render(
      <Cascader inline items={items} path={['a', 'ghost']} onPathChange={() => {}}>
        <CascaderBreadcrumb interactive={false} />
        <CascaderBack>custom back</CascaderBack>
      </Cascader>,
    );
    expect(slots('cascader-breadcrumb-item').map((c) => c.textContent)).toEqual(['Alpha']);
    expect(screen.getByText('custom back')).toBeInTheDocument();
  });

  it('does not jump when the trail entry is not part of the path', () => {
    const onPathChange = vi.fn();
    const renamed = items.slice();
    const Probe = () => {
      const { index } = useCascaderActions();
      index.byValue.set('a', { value: 'zzz', label: 'Renamed' });
      return null;
    };
    render(
      <Cascader inline items={renamed} path={['a', 'b']} onPathChange={onPathChange}>
        <Probe />
        <CascaderBreadcrumb />
      </Cascader>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Renamed' }));
    expect(onPathChange).not.toHaveBeenCalled();
  });
});

describe('input level keys', () => {
  it('opens a branch forward and leaves with the back key or Backspace', async () => {
    const onPathChange = vi.fn();
    render(<Harness onPathChange={onPathChange} />);
    await start();
    await press('{ArrowDown}{ArrowRight}');
    expect(onPathChange).toHaveBeenLastCalledWith(['a'], { reason: 'drill' });
    await press('{Backspace}');
    expect(onPathChange).toHaveBeenLastCalledWith([], { reason: 'back' });
    onPathChange.mockClear();
    await press('{ArrowLeft}{Backspace}{ArrowRight}');
    expect(onPathChange).not.toHaveBeenCalled();
    await press('{ArrowDown}{ArrowDown}{ArrowRight}');
    expect(onPathChange).not.toHaveBeenCalled();
  });

  it('keeps the level keys for the caret while editing, and honours a consumer veto', async () => {
    const onPathChange = vi.fn();
    const onKeyDown = vi.fn();
    const { unmount } = render(
      <Harness onPathChange={onPathChange} defaultInputValue="al" input={{ onKeyDown }} />,
    );
    focus();
    await press('{ArrowDown}');
    field().setSelectionRange(1, 1);
    fireEvent.keyDown(field(), { key: 'ArrowRight' });
    fireEvent.keyDown(field(), { key: 'ArrowLeft' });
    expect(onPathChange).not.toHaveBeenCalled();
    expect(onKeyDown).toHaveBeenCalled();
    unmount();
    render(
      <Harness
        onPathChange={onPathChange}
        input={{ onKeyDown: (event) => event.preventDefault() }}
      />,
    );
    focus();
    await press('{ArrowDown}{ArrowRight}');
    expect(onPathChange).not.toHaveBeenCalled();
  });

  it('mirrors the keys and the hint in right-to-left', async () => {
    const onPathChange = vi.fn();
    render(
      <DirectionProvider direction="rtl">
        <Harness onPathChange={onPathChange} />
      </DirectionProvider>,
    );
    expect(screen.getByText(/Left Arrow key to open a branch/)).toBeInTheDocument();
    await start();
    await press('{ArrowDown}{ArrowLeft}');
    expect(onPathChange).toHaveBeenLastCalledWith(['a'], { reason: 'drill' });
    await press('{ArrowRight}');
    expect(onPathChange).toHaveBeenLastCalledWith([], { reason: 'back' });
  });

  it('hands ArrowDown past the last row to the footer', async () => {
    render(<Harness footer />);
    await start();
    await press('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}');
    expect(highlighted()).toContain('Empty');
    await press('{ArrowDown}');
    expect(screen.getByRole('button', { name: 'Create' })).toHaveFocus();
  });

  it.each<CascaderMode>(['drill', 'tree'])(
    'hands an empty %s list straight to the footer',
    async (mode) => {
      render(<Harness footer mode={mode} items={[]} />);
      await start();
      await press('{ArrowDown}');
      expect(screen.getByRole('button', { name: 'Create' })).toHaveFocus();
    },
  );

  it('stays in the list at the end with no footer, or with no panel at all', async () => {
    const { unmount } = render(<Harness items={[]} />);
    await start();
    await press('{ArrowDown}');
    expect(field()).toHaveFocus();
    unmount();
    render(
      <Cascader inline items={[]}>
        <CascaderInput showBack={false} />
      </Cascader>,
    );
    await start();
    await press('{ArrowDown}{Alt>}{ArrowDown}{/Alt}');
    expect(field()).toHaveFocus();
  });

  it('words the field for the level, the whole tree, a tree and an invalid value', () => {
    const { unmount } = render(<Harness defaultPath={['a']} />);
    expect(field()).toHaveAttribute('placeholder', 'Search Alpha...');
    expect(field()).toHaveAttribute('aria-controls', expect.stringContaining('-column-0'));
    unmount();
    const second = render(
      <Harness defaultPath={['a']} searchScope="global" input={{ 'aria-describedby': 'help' }} />,
    );
    expect(field()).toHaveAttribute('placeholder', 'Search...');
    expect(field().getAttribute('aria-describedby')).toMatch(/^help /);
    second.unmount();
    const third = render(<Harness mode="tree" invalid input={{ placeholder: 'Mine' }} />);
    expect(field()).toHaveAttribute('aria-haspopup', 'tree');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(field()).toHaveAttribute('placeholder', 'Mine');
    third.unmount();
    render(<Harness mode="columns" defaultPath={['a']} />);
    expect(field()).toHaveAttribute('aria-controls', expect.stringContaining('-column-1'));
  });
});

describe('tree keys', () => {
  const treeItem = (name: RegExp) => screen.getByRole('treeitem', { name });

  it('expands, steps into the first child, climbs back and collapses', async () => {
    render(<Harness mode="tree" />);
    await start();
    await press('{ArrowRight}{ArrowLeft}');
    await press('{ArrowDown}{ArrowRight}');
    expect(treeItem(/alpha/i)).toHaveAttribute('aria-expanded', 'true');
    await press('{ArrowRight}');
    expect(highlighted()).toContain('Bravo');
    await press('{ArrowDown}');
    expect(highlighted()).toContain('Echo');
    await press('{ArrowRight}');
    expect(highlighted()).toContain('Echo');
    await press('{ArrowLeft}');
    expect(highlighted()).toContain('Alpha');
    await press('{ArrowLeft}');
    expect(treeItem(/alpha/i)).toHaveAttribute('aria-expanded', 'false');
    await press('{ArrowLeft}a');
  });

  it('climbs over several rows and moves down to a later first child', async () => {
    render(<Harness mode="tree" defaultExpanded={['a', 'b', 'c']} />);
    await start();
    await press('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}');
    expect(highlighted()).toContain('Echo');
    await press('{ArrowLeft}');
    expect(highlighted()).toContain('Alpha');
    await press('{ArrowDown}');
    expect(highlighted()).toContain('Bravo');
  });

  it('does nothing under an empty expanded branch, or with a modified caret', async () => {
    render(<Harness mode="tree" defaultExpanded={['lazy']} defaultInputValue="" />);
    await start();
    await press('{ArrowUp}');
    expect(highlighted()).toContain('Empty');
    await press('{ArrowRight}');
    expect(highlighted()).toContain('Empty');
  });

  it('leaves the caret keys alone inside a query and at root rows', async () => {
    render(<Harness mode="tree" defaultInputValue="hot" />);
    focus();
    field().setSelectionRange(1, 1);
    await press('{ArrowDown}');
    field().setSelectionRange(1, 1);
    fireEvent.keyDown(field(), { key: 'ArrowRight' });
    fireEvent.keyDown(field(), { key: 'ArrowLeft' });
    expect(highlighted()).toContain('Golf');
    field().setSelectionRange(0, 0);
    // A disabled branch held open by the query must not be toggled into `expanded`.
    await press('{ArrowLeft}');
    expect(treeItem(/golf/i)).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('tree keys against a consumer veto', () => {
  it('gives up climbing when a press no longer moves the highlight', async () => {
    let frozen = false;
    render(
      <Harness
        mode="tree"
        defaultExpanded={['a']}
        input={{
          onKeyDown: (event) => {
            if (frozen && event.key === 'ArrowUp') event.preventBaseUIHandler();
          },
        }}
      />,
    );
    await start();
    await press('{ArrowDown}{ArrowDown}{ArrowDown}');
    expect(highlighted()).toContain('Echo');
    frozen = true;
    await press('{ArrowLeft}');
    expect(highlighted()).toContain('Echo');
  });

  it('marks only the current crumb in a read-only trail', () => {
    render(
      <Cascader inline items={items} defaultPath={['a', 'b']}>
        <CascaderBreadcrumb interactive={false} />
      </Cascader>,
    );
    const [first, last] = slots('cascader-breadcrumb-item');
    expect(first).not.toHaveAttribute('aria-current');
    expect(last).toHaveAttribute('aria-current', 'page');
  });
});

describe('value', () => {
  const value = (props: ComponentProps<typeof CascaderValue>, root: RootProps = {}) => {
    const view = render(
      <Cascader items={items} {...root}>
        <CascaderValue data-testid="value" {...props} />
      </Cascader>,
    );
    return { ...view, text: screen.getByTestId('value') };
  };

  it('shows the placeholder, the collapsed path with its icon, or only the leaf', () => {
    expect(value({ placeholder: 'Pick' }).text).toHaveTextContent('Pick');
    document.body.innerHTML = '';
    const full = value({}, { defaultValue: 'd' }).text;
    expect(full).toHaveTextContent('D-iconAlpha…CharlieDelta');
    expect(full.querySelector('[data-slot="cascader-value-ellipsis"]')).toHaveAttribute(
      'title',
      'Bravo',
    );
    document.body.innerHTML = '';
    expect(
      value({ display: 'leaf', showIcon: false }, { defaultValue: 'd' }).text,
    ).toHaveTextContent(/^Delta$/);
    document.body.innerHTML = '';
    expect(
      value({ separator: '>', collapse: 'none' }, { defaultValue: 'e' }).text,
    ).toHaveTextContent('Alpha>Echo');
  });

  it('counts, falls back to the raw value, or hands over to the caller', () => {
    expect(value({ display: 'count' }, { defaultValue: 'e' }).text).toHaveTextContent('1 selected');
    document.body.innerHTML = '';
    expect(value({}, { defaultValue: 'unknown' }).text).toHaveTextContent('unknown');
    document.body.innerHTML = '';
    const custom = value(
      { children: (selected, path) => `${selected.length}/${path.length}` },
      { defaultValue: 'd' },
    );
    expect(custom.text).toHaveTextContent('1/4');
    custom.unmount();
    render(
      <Cascader multiple items={items} defaultValue={['e', 'f']}>
        <CascaderValue data-testid="value" />
      </Cascader>,
    );
    expect(screen.getByTestId('value')).toHaveTextContent('2 selected');
  });

  it('counts an array handed to a single select by untyped code', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const many = () => Object.assign({ defaultValue: 'e' }, { defaultValue: ['e', 'f'] });
    const { text, unmount } = value({ display: 'leaf' }, many());
    expect(text).toHaveTextContent('Echo');
    unmount();
    expect(value({}, many()).text).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});
