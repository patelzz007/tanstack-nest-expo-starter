import { Badge } from "@repo/ui/components/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import type { JSX } from "react";

import { useOverview } from "./application/admin-queries";
import { useLiveTodos } from "./application/todo-queries";
import { ActivityPanel } from "./components/activity-panel";
import { ListPanel } from "./components/list-panel";
import { LiveStatus } from "./components/live-status";
import { OverviewPanel } from "./components/overview-panel";
import { TrashPanel } from "./components/trash-panel";
import { DEFAULT_TAB, type TodosSearch, type TodosTab, TodosTabSchema, withoutDefaults } from "./models/todos-search";

export interface TodosScreenProps {
  /** The open tab, and what narrows, sorts and pages the todos, as it stands in the address. */
  readonly filters: TodosSearch;
  /** Writes it to the address. `isTyping` is true for one of many changes, which are one step for the Back button. */
  readonly onFiltersChange: (filters: TodosSearch, isTyping: boolean) => void;
}

/** The todos page: how they are doing, the todos themselves, what happened to them, and the trash. All of it is live. */
export function TodosScreen({ filters, onFiltersChange }: TodosScreenProps): JSX.Element {
  const { status } = useLiveTodos();
  const overview = useOverview();
  const trashed = overview.data?.trashed ?? 0;
  // The search stays in the address, so that the list is as it was when the admin comes back to it.
  const openTab = (tab: TodosTab): void => onFiltersChange(withoutDefaults({ ...filters, tab }), false);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-2xl font-semibold">Todos</h1>
        <LiveStatus status={status} />
        <p className="basis-full text-sm text-muted-foreground">
          The list that the web and mobile apps share, with what only an admin can do. There is no sign-in yet, so anyone who can
          open this site can do it too.
        </p>
      </header>
      <Tabs
        value={filters.tab ?? DEFAULT_TAB}
        onValueChange={(tab): void => openTab(TodosTabSchema.parse(tab))}
        className="gap-6"
      >
        <TabsList className="w-full sm:w-fit" aria-label="Parts of this page">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="todos">Todos</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="trash">
            {/* The space parts the two for a screen reader. */}
            Trash {trashed === 0 ? null : <Badge variant="secondary">{trashed}</Badge>}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <OverviewPanel overview={overview} onShowActivity={(): void => openTab("activity")} />
        </TabsContent>
        <TabsContent value="todos">
          <ListPanel filters={filters} onFiltersChange={onFiltersChange} />
        </TabsContent>
        <TabsContent value="activity">
          <ActivityPanel />
        </TabsContent>
        <TabsContent value="trash">
          <TrashPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
