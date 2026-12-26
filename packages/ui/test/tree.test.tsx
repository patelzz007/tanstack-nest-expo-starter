import { hotkeysCoreFeature, selectionFeature, syncDataLoaderFeature } from '@headless-tree/core';
import { useTree } from '@headless-tree/react';
import { Tree, TreeDragLine, TreeItem, TreeItemLabel } from '@repo/ui/components/tree';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

interface Node {
  name: string;
  children?: string[];
}

const NODES: Record<string, Node> = {
  root: { name: 'Root', children: ['src', 'readme'] },
  src: { name: 'src', children: ['app'] },
  app: { name: 'app.tsx' },
  readme: { name: 'README' },
};

const Files = ({ toggleIconType }: { toggleIconType?: 'chevron' | 'plus-minus' }) => {
  const tree = useTree<Node>({
    rootItemId: 'root',
    getItemName: (item) => item.getItemData().name,
    isItemFolder: (item) => Boolean(item.getItemData().children),
    dataLoader: {
      getItem: (id) => NODES[id] ?? { name: id },
      getChildren: (id) => NODES[id]?.children ?? [],
    },
    features: [syncDataLoaderFeature, selectionFeature, hotkeysCoreFeature],
  });

  return (
    <Tree tree={tree} indent={16} toggleIconType={toggleIconType}>
      {tree.getItems().map((item) => (
        <TreeItem key={item.getId()} item={item}>
          <TreeItemLabel />
        </TreeItem>
      ))}
    </Tree>
  );
};

const row = (name: string) => screen.getByRole('treeitem', { name });

describe('Tree', () => {
  it('shows only top level items until a folder is opened', async () => {
    render(<Files />);

    expect(screen.getByRole('tree')).toHaveStyle({ '--tree-indent': '16px' });
    expect(screen.getAllByRole('treeitem')).toHaveLength(2);
    expect(row('src')).toHaveAttribute('aria-expanded', 'false');
    expect(row('src')).toHaveAttribute('data-folder', 'true');

    await userEvent.click(row('src'));

    expect(row('src')).toHaveAttribute('aria-expanded', 'true');
    expect(row('app.tsx')).toHaveStyle({ '--tree-padding': '16px' });
    expect(row('app.tsx')).toHaveAttribute('data-folder', 'false');
  });

  it('marks the clicked item selected and collapses on a second click', async () => {
    render(<Files />);

    await userEvent.click(row('src'));
    expect(row('src')).toHaveAttribute('data-selected', 'true');
    await userEvent.click(row('src'));

    expect(screen.queryByRole('treeitem', { name: 'app.tsx' })).not.toBeInTheDocument();
  });

  it.each<['chevron' | 'plus-minus', string, string]>([
    ['chevron', 'lucide-chevron-down', 'lucide-chevron-down'],
    ['plus-minus', 'lucide-plus', 'lucide-minus'],
  ])('draws the %s toggle icon on folders only', async (type, closed, open) => {
    render(<Files toggleIconType={type} />);

    expect(row('src').querySelector('svg')).toHaveClass(closed);
    expect(row('README').querySelector('svg')).toBeNull();
    await userEvent.click(row('src'));
    expect(row('src').querySelector('svg')).toHaveClass(open);
  });

  it('renders nothing and warns for a label or drag line without context', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const { container } = render(
      <>
        <TreeItemLabel />
        <TreeDragLine />
      </>,
    );

    expect(container).toBeEmptyDOMElement();
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('positions the drag line from the tree instance', () => {
    const { container } = render(
      <Tree tree={{ getDragLineStyle: () => ({ top: '12px' }) }}>
        <TreeDragLine />
      </Tree>,
    );

    expect(container.querySelector('[data-slot="tree"] > div')).toHaveStyle({ top: '12px' });
  });

  it('renders an item that has only the core methods, without optional state', () => {
    const core = {
      getItemMeta: () => ({
        itemId: 'a',
        parentId: 'root',
        index: 0,
        level: 2,
        setSize: 1,
        posInSet: 0,
      }),
    };

    render(
      <Tree indent={10}>
        <TreeItem item={{ ...core, isExpanded: () => false }}>
          <TreeItemLabel>plain</TreeItemLabel>
        </TreeItem>
      </Tree>,
    );

    const item = screen.getByRole('button', { name: 'plain' });
    expect(item).toHaveStyle({ '--tree-padding': '20px' });
    expect(item).toHaveAttribute('aria-expanded', 'false');
    expect(item).not.toHaveAttribute('data-folder');
    expect(item).not.toHaveAttribute('data-selected');
    expect(item.querySelector('svg')).toBeNull();
  });
});
