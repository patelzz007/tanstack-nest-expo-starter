import {
  CodeBlock,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockDownloadButton,
  CodeBlockExpandButton,
  CodeBlockHeader,
  CodeBlockLanguage,
  CodeBlockLineActions,
  CodeBlockWrapToggle,
  useCodeBlockConfig,
  useCodeBlockFolding,
  useCodeBlockSelection,
  type CodeBlockLine,
  type CodeBlockTransformer,
} from '@repo/ui/components/code-block/code-block';
import {
  resetCodeBlockHighlighter,
  toPlainLines,
} from '@repo/ui/components/code-block/code-block-highlight';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { lazy, Suspense, type ReactElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';

const NESTED = ['a', '  b', '    c', '', '  d', 'e'].join('\n');

const element = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`No element matches ${selector}`);
  return found;
};
const elements = (selector: string): HTMLElement[] => [
  ...document.querySelectorAll<HTMLElement>(selector),
];
const rowTexts = (): (string | null)[] =>
  elements('[data-slot="code-block-line-content"]').map((row) => row.textContent);
const row = (line: number): HTMLElement => element(`[data-code-line="${line}"]`);
const viewport = (): HTMLElement => element('[data-slot="code-block-viewport"]');

/** jsdom lays nothing out, so a test states the sizes it needs. */
const size = (target: Element, scrollHeight: number, clientHeight: number): void => {
  Object.defineProperty(target, 'scrollHeight', { configurable: true, value: scrollHeight });
  Object.defineProperty(target, 'clientHeight', { configurable: true, value: clientHeight });
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Probe(): ReactElement {
  const config = useCodeBlockConfig('Probe');
  const folding = useCodeBlockFolding();
  const selection = useCodeBlockSelection();
  return (
    <div>
      <output data-testid="probe">
        {JSON.stringify({
          code: config.code,
          regions: folding.regions.map((region) => [region.start, region.end]),
          folded: folding.foldedStarts,
          selected: selection.selectedLines,
        })}
      </output>
      <button type="button" onClick={folding.foldAll}>
        fold all
      </button>
      <button type="button" onClick={folding.unfoldAll}>
        unfold all
      </button>
      <button type="button" onClick={selection.clearSelection}>
        clear
      </button>
      <button type="button" onClick={() => selection.toggleLine(2, true)}>
        extend
      </button>
    </div>
  );
}

const probe = (): string | null => screen.getByTestId('probe').textContent;
const press = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};

describe('parts outside a block', () => {
  function Folding(): null {
    useCodeBlockFolding();
    return null;
  }
  function Selection(): null {
    useCodeBlockSelection();
    return null;
  }
  function Config(): null {
    useCodeBlockConfig('Config');
    return null;
  }

  it.each([
    ['CodeBlockContent', <CodeBlockContent key="content" />],
    ['CodeBlockLanguage', <CodeBlockLanguage key="language" />],
    ['useCodeBlockFolding', <Folding key="folding" />],
    ['useCodeBlockSelection', <Selection key="selection" />],
    ['Config', <Config key="config" />],
  ])('%s throws', (name, node) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(node)).toThrow(`${name} must be used within a CodeBlock`);
  });

  it('lets line actions render nothing', () => {
    const { container } = render(<CodeBlockLineActions>{() => 'x'}</CodeBlockLineActions>);

    expect(container).toBeEmptyDOMElement();
  });

  it('copies and downloads an explicit value, and ignores an empty one', async () => {
    const user = userEvent.setup();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: () => 'blob:x' });
    const revoke = vi.fn();
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const onDownload = vi.fn();
    const onCopy = vi.fn();
    render(
      <>
        <CodeBlockCopyButton value="given" onCopy={onCopy} />
        <CodeBlockCopyButton labels={{ copy: 'Copy nothing' }} />
        <CodeBlockDownloadButton value="given" onDownload={onDownload} />
        <CodeBlockDownloadButton label="Download nothing" onDownload={onDownload} />
      </>,
    );

    await user.click(screen.getByRole('button', { name: 'Copy code' }));
    await user.click(screen.getByRole('button', { name: 'Copy nothing' }));
    vi.useFakeTimers();
    press('Download code');
    press('Download nothing');
    act(() => vi.advanceTimersByTime(1000));

    expect(onCopy).toHaveBeenCalledExactlyOnceWith('given');
    expect(screen.getByRole('button', { name: 'Copy nothing' })).toBeInTheDocument();
    expect(onDownload).toHaveBeenCalledExactlyOnceWith('code.txt');
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });
});

describe('copy and download', () => {
  const settle = (): Promise<void> => act(async () => {});

  it('resets the copied state after the timeout, unless it is zero', async () => {
    userEvent.setup();
    vi.useFakeTimers();
    render(
      <CodeBlock code="x" highlight={false}>
        <CodeBlockCopyButton />
        <CodeBlockCopyButton
          timeout={0}
          labels={{ copy: 'Keep', copied: 'Kept' }}
          position="pinned"
          alwaysVisible
        >
          go
        </CodeBlockCopyButton>
      </CodeBlock>,
    );

    press('Copy code');
    fireEvent.click(screen.getByText('go'));
    await settle();
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(2000));

    expect(screen.getByRole('button', { name: 'Copy code' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kept' })).toBeInTheDocument();
  });

  it('reports a rejected write and recovers', async () => {
    userEvent.setup();
    vi.useFakeTimers();
    const denied = new Error('denied');
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(denied);
    const onCopyError = vi.fn();
    render(
      <CodeBlock code="x" highlight={false}>
        <CodeBlockHeader>
          <CodeBlockCopyButton onCopyError={onCopyError} />
          <CodeBlockDownloadButton />
        </CodeBlockHeader>
      </CodeBlock>,
    );
    const copy = screen.getByRole('button', { name: 'Copy code' });

    fireEvent.click(copy);
    await settle();
    expect(onCopyError).toHaveBeenCalledWith(denied);
    expect(copy).toHaveAttribute('data-copy-failed', 'true');
    expect(copy).toHaveAttribute('data-position', 'inline');
    expect(screen.getByRole('button', { name: 'Download code' })).toHaveAttribute(
      'data-position',
      'inline',
    );
    act(() => vi.advanceTimersByTime(2000));

    expect(copy).not.toHaveAttribute('data-copy-failed');
  });

  it('does nothing without a clipboard', () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    const onCopy = vi.fn();
    render(<CodeBlockCopyButton value="x" onCopy={onCopy} />);

    press('Copy code');

    expect(onCopy).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Copy code' })).not.toHaveAttribute('data-copied');
  });

  it('falls back to the text of server-provided lines', async () => {
    const user = userEvent.setup();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: () => 'blob:x' });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => {} });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const onDownload = vi.fn();
    render(
      <CodeBlock lines={toPlainLines('a\nb')}>
        <CodeBlockCopyButton />
        <CodeBlockDownloadButton
          filename="mine.log"
          onDownload={onDownload}
          position="pinned"
          alwaysVisible
        />
      </CodeBlock>,
    );

    await user.click(screen.getByRole('button', { name: 'Copy code' }));
    await user.click(screen.getByRole('button', { name: 'Download code' }));

    expect(await navigator.clipboard.readText()).toBe('a\nb');
    expect(onDownload).toHaveBeenCalledWith('mine.log');
  });

  it.each([
    ['shell', 'code.sh'],
    ['scss', 'code.scss'],
    ['vue', 'code.vue'],
  ])('downloads %s under its own extension', (language, filename) => {
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: () => 'blob:x' });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.useFakeTimers();
    const onDownload = vi.fn();
    render(
      <CodeBlock code="x" language={language} highlight={false}>
        <CodeBlockDownloadButton onDownload={onDownload}>save</CodeBlockDownloadButton>
      </CodeBlock>,
    );

    fireEvent.click(screen.getByText('save'));

    expect(onDownload).toHaveBeenCalledWith(filename);
  });
});

describe('chrome', () => {
  it('labels an unsupported language, a custom child, or nothing', () => {
    render(
      <>
        <CodeBlock code="x" language="klingon">
          <CodeBlockLanguage />
        </CodeBlock>
        <CodeBlock code="x">
          <CodeBlockLanguage />
        </CodeBlock>
        <CodeBlock code="x" variant="ghost" label="Snippet">
          <CodeBlockLanguage>text</CodeBlockLanguage>
        </CodeBlock>
      </>,
    );

    expect(screen.getByText('klingon')).toHaveAttribute('data-unsupported', 'true');
    expect(elements('[data-slot="code-block-language"]')).toHaveLength(2);
    expect(screen.getByRole('region', { name: 'Snippet' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Code' })).toBeInTheDocument();
  });

  it('lets a consumer handler cancel wrapping and expanding', () => {
    const onClick = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(
      <CodeBlock code={'1\n2\n3'} maxLines={1} highlight={false}>
        <CodeBlockWrapToggle onClick={onClick}>W</CodeBlockWrapToggle>
        <CodeBlockExpandButton onClick={onClick}>E</CodeBlockExpandButton>
      </CodeBlock>,
    );

    fireEvent.click(screen.getByText('W'));
    fireEvent.click(screen.getByText('E'));

    expect(onClick).toHaveBeenCalledTimes(2);
    expect(screen.getByText('W')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('E')).toHaveAttribute('aria-expanded', 'false');
  });

  it('leaves controlled wrap and expanded state to the owner', () => {
    const onWrapChange = vi.fn();
    const onExpandedChange = vi.fn();
    render(
      <CodeBlock
        code={'1\n2\n3'}
        maxLines={1}
        highlight={false}
        wrap
        onWrapChange={onWrapChange}
        expanded={false}
        onExpandedChange={onExpandedChange}
      >
        <CodeBlockWrapToggle />
        <CodeBlockExpandButton />
      </CodeBlock>,
    );

    press('No wrap');
    press('Show more');

    expect(onWrapChange).toHaveBeenCalledWith(false);
    expect(onExpandedChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole('button', { name: 'No wrap' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show more' })).toBeInTheDocument();
    expect(viewport().style.getPropertyValue('--cb-max-height')).toContain('calc(1 *');
  });

  it('omits the expand button when the code fits', () => {
    render(
      <CodeBlock code="1" maxLines={3}>
        <CodeBlockExpandButton />
      </CodeBlock>,
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('composed surface', () => {
  it('renders once inside a plain wrapper', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <CodeBlock code="only" highlight={false}>
        text
        <div>
          <CodeBlockContent className="mine" />
        </div>
      </CodeBlock>,
    );

    expect(rowTexts()).toEqual(['only']);
    expect(viewport()).toHaveClass('mine');
    expect(viewport()).not.toHaveClass('overflow-auto');
    expect(error).not.toHaveBeenCalled();
  });

  function Wrapper(): ReactElement {
    return <CodeBlockContent />;
  }

  it('reports content hidden behind a component boundary', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <CodeBlock code="x" highlight={false}>
        <Wrapper />
      </CodeBlock>,
    );

    expect(error).toHaveBeenCalledWith(expect.stringContaining('appears twice'));
  });

  it('stays quiet about it in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <CodeBlock code="x" highlight={false}>
        <Wrapper />
      </CodeBlock>,
    );

    expect(error).not.toHaveBeenCalled();
  });

  it('sees through a lazy wrapper once it has loaded, and not before', async () => {
    const Loaded = lazy(async () => ({ default: CodeBlockHeader }));
    const Pending = lazy(() => new Promise<{ default: typeof CodeBlockHeader }>(() => {}));
    const block = (child: ReactNode): ReactElement => (
      <Suspense>
        <CodeBlock code="x" highlight={false}>
          {child}
        </CodeBlock>
      </Suspense>
    );
    const header = (): HTMLElement => element('[data-slot="code-block"]');
    const first = render(block(<Loaded>title</Loaded>));
    await screen.findByText('title');
    first.unmount();

    const second = render(block(<Loaded>title</Loaded>));
    await screen.findByText('title');
    expect(header()).toHaveAttribute('data-has-header', 'true');
    second.unmount();

    render(
      <CodeBlock code="x" highlight={false}>
        <Suspense>
          <Pending />
        </Suspense>
      </CodeBlock>,
    );
    expect(header()).not.toHaveAttribute('data-has-header');
  });
});

describe('highlighting lifecycle', () => {
  const coloured = (): number => elements('[data-slot="code-block-token"]').length;

  it('drops the result when highlighting is switched off and skips stale passes', async () => {
    const view = render(<CodeBlock code="const a = 1" language="ts" />);
    await waitFor(() => expect(coloured()).toBeGreaterThan(0));

    view.rerender(<CodeBlock code="const a = 1" language="ts" highlight={false} />);
    expect(coloured()).toBe(0);

    view.rerender(<CodeBlock code="const b = 2" language="ts" />);
    view.unmount();
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
    expect(rowTexts()).toEqual([]);
  });

  it('appends plain text behind a highlighted prefix, and never shows another document', async () => {
    resetCodeBlockHighlighter();
    const view = render(<CodeBlock code="const a = 1" language="ts" />);
    await waitFor(() => expect(coloured()).toBeGreaterThan(0));

    view.rerender(<CodeBlock code={'const a = 1\nlet b'} language="ts" />);
    expect(rowTexts()).toEqual(['const a = 1', 'let b']);
    expect(coloured()).toBeGreaterThan(0);

    view.rerender(<CodeBlock code="other" language="ts" />);
    expect(rowTexts()).toEqual(['other']);

    view.rerender(<CodeBlock code="other" language="ts" startLine={5} />);
    expect(row(5)).toHaveTextContent('other');
    await waitFor(() => expect(coloured()).toBeGreaterThan(0));
  });

  it('warns once when transformers change identity during a stream', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const block = (transformers: CodeBlockTransformer[]): ReactElement => (
      <CodeBlock code="x" streaming transformers={transformers} />
    );
    const view = render(block([]));

    view.rerender(block([]));
    view.rerender(block([]));

    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('changed identity'));
  });

  it('renders unstyled, styled and word tokens from server lines', () => {
    const lines: CodeBlockLine[] = [
      {
        number: 1,
        text: 'abcdef',
        state: { focused: true },
        tokens: [
          { content: 'a' },
          { content: 'b', word: true },
          { content: 'c', color: 'red' },
          { content: 'd', colorDark: 'blue' },
          { content: 'e', fontStyle: 'italic' },
          { content: 'f', fontStyle: 'bold' },
          { content: 'g', fontStyle: 'underline' },
        ],
      },
      { number: 2, text: '', tokens: [], state: { diff: 'add' }, gutter: '1234567' },
    ];
    render(<CodeBlock lines={lines} />);
    const style = (content: string): CSSStyleDeclaration => screen.getByText(content).style;

    expect(screen.getByText('b')).toHaveAttribute('data-word', 'true');
    expect(style('c').getPropertyValue('--cb-c')).toBe('red');
    expect(style('d').getPropertyValue('--cb-cd')).toBe('blue');
    expect(style('e').fontStyle).toBe('italic');
    expect(style('f').fontWeight).toBe('700');
    expect(style('g').textDecoration).toBe('underline');
    expect(row(2)).toHaveAttribute('data-blurred', 'true');
    expect(element('pre').style.getPropertyValue('--code-block-gutter-width')).toContain('7ch');
  });
});

describe('folding', () => {
  it('derives nested regions from indentation, tabs included', () => {
    render(
      <CodeBlock code={'a\n\tb\n\t\tc\nd\n e\nf\n'} highlight={false} foldable>
        <Probe />
      </CodeBlock>,
    );

    expect(probe()).toContain('"regions":[[1,3],[2,3],[4,5]]');
  });

  it('closes the regions still open at the end', () => {
    render(
      <CodeBlock code={'a\n  b\n    c'} highlight={false} foldable>
        <Probe />
      </CodeBlock>,
    );

    expect(probe()).toContain('"regions":[[1,3],[2,3]]');
  });

  it('folds everything, nests, and unfolds', () => {
    const onFoldedChange = vi.fn();
    render(
      <CodeBlock code={NESTED} highlight={false} foldable onFoldedChange={onFoldedChange}>
        <Probe />
      </CodeBlock>,
    );

    press('fold all');
    expect(onFoldedChange).toHaveBeenLastCalledWith([1, 2]);
    expect(rowTexts()).toEqual(['a... 4 lines', 'e']);
    press('unfold all');

    expect(rowTexts()).toHaveLength(6);
  });

  it('keeps folds sorted and removes one on the second toggle', () => {
    const onFoldedChange = vi.fn();
    render(<CodeBlock code={NESTED} highlight={false} foldable onFoldedChange={onFoldedChange} />);

    press('Fold lines 2 to 3');
    press('Fold lines 1 to 5');
    expect(onFoldedChange).toHaveBeenLastCalledWith([1, 2]);
    press('Unfold lines 1 to 5');

    expect(onFoldedChange).toHaveBeenLastCalledWith([2]);
  });

  it('unfolds the right region from the marker when lines start elsewhere', () => {
    const onFoldedChange = vi.fn();
    render(
      <CodeBlock
        code={NESTED}
        highlight={false}
        foldable
        startLine={10}
        defaultFolded={[1]}
        onFoldedChange={onFoldedChange}
      />,
    );

    press('Unfold 4 hidden lines');

    expect(onFoldedChange).toHaveBeenCalledExactlyOnceWith([]);
    expect(rowTexts()).toHaveLength(6);
  });

  it('honours custom, controlled regions and ignores unknown starts', () => {
    render(
      <CodeBlock
        code={'a\nb\nc'}
        highlight={false}
        foldable
        foldRegions={[
          { start: 1, end: 1 },
          { start: 2, end: 3 },
        ]}
        folded={[1, 2, 99]}
      />,
    );

    expect(rowTexts()).toEqual(['a', 'b... 1 lines']);
    press('Unfold 1 hidden lines');

    expect(rowTexts()).toEqual(['a', 'b... 1 lines']);
  });
});

describe('selection', () => {
  it('takes fold controls out of the tab order in a selectable block', () => {
    render(
      <CodeBlock
        code={NESTED}
        highlight={false}
        selectable
        foldable
        defaultFolded={[2]}
        showLineNumbers
      />,
    );

    expect(screen.getByRole('button', { name: 'Fold lines 1 to 5' })).toHaveAttribute(
      'tabindex',
      '-1',
    );
    expect(screen.getByRole('button', { name: 'Unfold 1 hidden lines' })).toHaveAttribute(
      'tabindex',
      '-1',
    );
    expect(element('pre')).toHaveAttribute('data-code-line-numbers', 'true');
  });

  it('toggles, extends, clears and reports sorted lines', () => {
    render(
      <CodeBlock code={'a\n\nc'} highlight={false} selectable defaultSelectedLines={[3]}>
        <Probe />
      </CodeBlock>,
    );

    fireEvent.click(row(1));
    expect(probe()).toContain('"selected":[1,3]');
    press('extend');
    expect(probe()).toContain('"selected":[1,2]');
    fireEvent.click(row(1));
    expect(probe()).toContain('"selected":[2]');
    press('clear');

    expect(probe()).toContain('"selected":[]');
    expect(row(2)).toHaveAttribute('aria-label', 'Blank line');
  });

  it('does not own controlled selection, and only blocks the shift highlight', () => {
    const onSelectedLinesChange = vi.fn();
    render(
      <CodeBlock
        code={'a\nb'}
        highlight={false}
        selectable
        selectedLines={[2]}
        onSelectedLinesChange={onSelectedLinesChange}
      />,
    );

    expect(fireEvent.mouseDown(row(1), { shiftKey: true })).toBe(false);
    expect(fireEvent.mouseDown(row(1))).toBe(true);
    fireEvent.click(row(1));

    expect(onSelectedLinesChange).toHaveBeenCalledWith([1, 2]);
    expect(row(1)).toHaveAttribute('aria-selected', 'false');
  });

  it('moves, selects and escapes with the keyboard', () => {
    const onSelectedLinesChange = vi.fn();
    render(
      <CodeBlock
        code={'a\nb\nc'}
        highlight={false}
        selectable
        startLine={5}
        onSelectedLinesChange={onSelectedLinesChange}
      />,
    );
    const list = screen.getByRole('listbox');
    const key = (name: string, shiftKey = false): void => {
      fireEvent.keyDown(list, { key: name, shiftKey });
    };
    const active = (): string | null => list.getAttribute('aria-activedescendant');
    const at = (line: number): string => `${list.id}-L${line}`;

    key('Enter');
    key('x');
    expect(active()).toBeNull();
    key('ArrowDown');
    expect(active()).toBe(at(5));
    key('Escape');
    key('ArrowUp');
    expect(active()).toBe(at(7));
    key('ArrowUp');
    expect(active()).toBe(at(6));
    key('Home');
    expect(active()).toBe(at(5));
    key('ArrowUp');
    expect(active()).toBe(at(5));
    key('End');
    expect(active()).toBe(at(7));
    key(' ');
    expect(onSelectedLinesChange).toHaveBeenLastCalledWith([3]);
    key('ArrowUp', true);

    expect(onSelectedLinesChange).toHaveBeenLastCalledWith([2, 3]);
  });

  it('survives keys on an empty selectable block', () => {
    render(<CodeBlock lines={[]} selectable startLine={4} />);
    const list = screen.getByRole('listbox');

    for (const key of ['Home', 'End', 'ArrowDown']) {
      fireEvent.keyDown(list, { key });
      expect(list.getAttribute('aria-activedescendant')).toBe(`${list.id}-L4`);
    }
  });

  it('ignores keys when the block is not selectable', () => {
    render(<CodeBlock code="a" highlight={false} />);

    fireEvent.keyDown(viewport(), { key: 'ArrowDown' });
    fireEvent.pointerOver(row(1));

    expect(row(1)).not.toHaveAttribute('data-active');
  });
});

describe('line actions', () => {
  it('follows the pointer, keeps the last row over the gutter and clears on leave', () => {
    const onSelectedLinesChange = vi.fn();
    render(
      <CodeBlock
        code={'a\nb'}
        highlight={false}
        selectable
        onSelectedLinesChange={onSelectedLinesChange}
      >
        <CodeBlockLineActions>
          {({ line, text }) => <button type="button">{`add ${line} ${text}`}</button>}
        </CodeBlockLineActions>
      </CodeBlock>,
    );
    const pre = element('pre');

    fireEvent.pointerOver(element('[data-code-line="2"] [data-slot="code-block-line-content"]'));
    fireEvent.pointerOver(pre);
    press('add 2 b');
    expect(onSelectedLinesChange).not.toHaveBeenCalled();
    expect(element('[data-slot="code-block-line-actions"]')).toHaveAttribute('data-side', 'end');
    fireEvent.pointerLeave(pre);

    expect(screen.queryByRole('button', { name: 'add 2 b' })).not.toBeInTheDocument();
  });

  it('tracks focus and uses the gutter except on a fold-start row', () => {
    render(
      <CodeBlock code={'a\n  b\nc'} highlight={false} foldable>
        <CodeBlockLineActions side="gutter">{() => 'act'}</CodeBlockLineActions>
      </CodeBlock>,
    );
    const actions = (): HTMLElement => element('[data-slot="code-block-line-actions"]');

    fireEvent.focus(row(3));
    expect(actions()).toHaveAttribute('data-side', 'gutter');
    fireEvent.focus(row(1));
    expect(actions()).toHaveAttribute('data-side', 'end');
  });

  it('warns about a second group and ignores the replaced one unmounting', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const block = (first: boolean, second: boolean): ReactElement => (
      <CodeBlock code="a" highlight={false}>
        {first ? <CodeBlockLineActions>{() => 'one'}</CodeBlockLineActions> : null}
        {second ? <CodeBlockLineActions>{() => 'two'}</CodeBlockLineActions> : null}
      </CodeBlock>
    );
    const actions = '[data-slot="code-block-line-actions"]';
    const view = render(block(true, true));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Two CodeBlockLineActions'));

    fireEvent.focus(element('pre'));
    view.rerender(block(true, false));
    view.rerender(block(true, true));
    view.rerender(block(false, true));
    // Not selectable, but the actions make rows trackable.
    fireEvent.pointerOver(row(1));
    expect(element(actions)).toHaveTextContent('two');
    view.rerender(block(false, false));

    expect(document.querySelector(actions)).toBeNull();
  });

  it('stays quiet about a second group in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <CodeBlock code="a" highlight={false}>
        <CodeBlockLineActions>{() => 'one'}</CodeBlockLineActions>
        <CodeBlockLineActions>{() => 'two'}</CodeBlockLineActions>
      </CodeBlock>,
    );

    expect(warn).not.toHaveBeenCalled();
  });
});

describe('streaming', () => {
  const block = (code: string, streaming = true, extra: ReactNode = null): ReactElement => (
    <div data-testid="scroller">
      <CodeBlock code={code} highlight={false} streaming={streaming}>
        {extra}
      </CodeBlock>
    </div>
  );

  it('announces completion once, with a custom message if given', () => {
    const view = render(block('a'));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(element('[data-slot="code-block-caret"]')).toBeInTheDocument();

    view.rerender(block('a', false));
    expect(screen.getByRole('status')).toHaveTextContent('Code generation complete, 1 lines.');
    view.unmount();

    const custom = render(<CodeBlock code="a" streaming completeAnnouncement="Fini" />);
    custom.rerender(<CodeBlock code="a" completeAnnouncement="Fini" />);
    expect(screen.getByRole('status')).toHaveTextContent('Fini');
  });

  it('sticks its own viewport to the bottom until the reader scrolls up', () => {
    const view = render(block('a'));
    size(viewport(), 500, 100);

    view.rerender(block('a\nb'));
    expect(viewport().scrollTop).toBe(500);

    viewport().scrollTop = 0;
    fireEvent.scroll(viewport());
    view.rerender(block('a\nb\nc'));

    expect(viewport().scrollTop).toBe(0);
  });

  it.each(['auto', 'scroll', 'overlay'])(
    'follows a scrolling ancestor with overflow %s',
    (overflow) => {
      const view = render(block('a'));
      const scroller = screen.getByTestId('scroller');
      scroller.style.overflowY = overflow;
      size(scroller, 400, 100);
      const remove = vi.spyOn(scroller, 'removeEventListener');

      view.rerender(block('a\nb'));
      expect(scroller.scrollTop).toBe(400);
      scroller.scrollTop = 10;
      fireEvent.scroll(scroller);
      view.rerender(block('a\nb\nc'));
      expect(scroller.scrollTop).toBe(10);
      view.unmount();

      expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function));
    },
  );

  it('follows the page when nothing closer scrolls', () => {
    const page = document.documentElement;
    Object.defineProperty(document, 'scrollingElement', { configurable: true, value: page });
    const view = render(block('a'));
    screen.getByTestId('scroller').style.overflowY = 'auto';
    size(page, 900, 100);

    view.rerender(block('a\nb'));
    expect(page.scrollTop).toBe(900);
    page.scrollTop = 0;
    fireEvent.scroll(window);
    view.rerender(block('a\nb\nc'));

    expect(page.scrollTop).toBe(0);
    Reflect.deleteProperty(document, 'scrollingElement');
    Reflect.deleteProperty(page, 'scrollHeight');
    Reflect.deleteProperty(page, 'clientHeight');
  });
});

describe('server rendering', () => {
  it('uses a passive effect where there is no window', async () => {
    vi.resetModules();
    vi.stubGlobal('window', undefined);
    const server = await import('@repo/ui/components/code-block/code-block');

    const html = renderToString(<server.CodeBlock code="a" highlight={false} />);

    expect(html).toContain('data-slot="code-block-line"');
  });
});
