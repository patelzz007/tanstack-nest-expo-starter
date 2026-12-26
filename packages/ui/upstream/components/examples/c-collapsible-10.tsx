'use client';

import { Button } from '@repo/ui/components/button';
import { Card, CardContent, CardHeader } from '@repo/ui/components/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@repo/ui/components/collapsible';
import { Item, ItemActions, ItemMedia, ItemTitle } from '@repo/ui/components/item';
import { Tabs, TabsList, TabsTrigger } from '@repo/ui/components/tabs';
import { ChevronRightIcon, FolderIcon, FileIcon, DownloadIcon, TrashIcon } from 'lucide-react';
import { useState } from 'react';

type FileTreeItem = { name: string } | { name: string; items: FileTreeItem[] };

const fileTree: FileTreeItem[] = [
  {
    name: 'components',
    items: [
      {
        name: 'ui',
        items: [{ name: 'button.tsx' }, { name: 'card.tsx' }, { name: 'dialog.tsx' }],
      },
      { name: 'login-form.tsx' },
    ],
  },
  {
    name: 'lib',
    items: [{ name: 'utils.ts' }, { name: 'api.ts' }],
  },
  {
    name: 'hooks',
    items: [{ name: 'use-debounce.ts' }, { name: 'use-local-storage.ts' }],
  },
  { name: 'app.tsx' },
  { name: 'package.json' },
];

function TreeItem({
  item,
  level = 0,
  selectedId,
  onSelect,
}: {
  item: FileTreeItem;
  level?: number;
  selectedId?: string | null;
  onSelect?: (name: string) => void;
}) {
  const isFolder = 'items' in item;
  const isSelected = selectedId === item.name;

  if (isFolder) {
    return (
      <Collapsible>
        <CollapsibleTrigger
          render={
            <Item
              render={<button type="button" />}
              size="xs"
              className="cursor-pointer py-1.5 hover:bg-accent focus-visible:ring-inset aria-expanded:bg-accent"
              style={{ paddingLeft: `${level * 12 + 8}px` }}
            />
          }
        >
          <ItemMedia variant="icon">
            <ChevronRightIcon
              aria-hidden="true"
              className="size-3 text-muted-foreground transition-transform in-aria-expanded:rotate-90"
            />
            <FolderIcon
              aria-hidden="true"
              className="size-3.5 text-muted-foreground group-hover/item:text-foreground"
            />
          </ItemMedia>
          <ItemTitle className="text-sm">{item.name}</ItemTitle>
        </CollapsibleTrigger>
        <CollapsibleContent className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none">
          <div className="flex flex-col gap-0.5 ps-1.5 pt-0.5">
            {item.items.map((child) => (
              <TreeItem
                key={child.name}
                item={child}
                level={level + 1}
                selectedId={selectedId}
                onSelect={onSelect}
              />
            ))}
          </div>
        </CollapsibleContent>
      </Collapsible>
    );
  }

  return (
    <Item
      className="group/item cursor-pointer py-1.5 hover:bg-accent data-[active=true]:bg-accent"
      data-active={isSelected}
      style={{ paddingLeft: `${level * 12 + 9}px` }}
      onClick={() => onSelect?.(item.name)}
    >
      <ItemMedia variant="icon">
        <FileIcon
          aria-hidden="true"
          className="size-4 text-muted-foreground group-hover/item:text-foreground group-data-[active=true]/item:text-foreground"
        />
      </ItemMedia>
      <ItemTitle className="text-sm text-secondary-foreground group-hover/item:text-foreground group-data-[active=true]/item:text-foreground">
        {item.name}
      </ItemTitle>
      <ItemActions className="-mr-2 ml-auto gap-0 opacity-0 transition-opacity group-hover/item:opacity-100 group-data-[active=true]/item:opacity-100">
        <Button size="icon-xs" variant="ghost" aria-label="Download">
          <DownloadIcon aria-hidden="true" />
        </Button>
        <Button variant="ghost" size="icon-xs" aria-label="Delete">
          <TrashIcon aria-hidden="true" />
        </Button>
      </ItemActions>
    </Item>
  );
}

export function Pattern() {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <div className="min-h-64 w-72">
      <Card size="sm" className="gap-1 p-1">
        <CardHeader className="p-0">
          <Tabs defaultValue="explorer">
            <TabsList className="h-8 w-full bg-accent p-1">
              <TabsTrigger value="explorer" className="text-xs">
                Explorer
              </TabsTrigger>
              <TabsTrigger value="outline" className="text-xs">
                Outline
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent className="p-0">
          <div className="flex flex-col gap-0.5">
            {fileTree.map((item) => (
              <TreeItem
                key={item.name}
                item={item}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
