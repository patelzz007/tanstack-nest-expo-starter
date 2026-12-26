import {
  DEFAULT_VIEW_CONFIG,
  describeNodeSchedules,
  GanttRoot,
  useGanttSelector as useViewSelector,
  useGanttSettingsVersion,
  useGanttState,
  useInstanceOccurrences,
  type GanttInstance,
  type GanttNodeSchedules,
  type GanttProps,
  type GanttSettings,
  type GanttViewConfig,
  type UseGanttStateOptions,
} from "@repo/ui/components/gantt/gantt";
import { useGanttBarContext as useViewBarContext, type GanttBarContextValue } from "@repo/ui/components/gantt/gantt-bar";
import type { GanttDateRange, GanttEvent, GanttOccurrence, GanttState } from "@repo/ui/components/gantt/gantt-types";
import type { DataObject, DataValue } from "@repo/ui/lib/types";
/**
 * A Gantt whose hooks know the event data type. Call it once, at module level:
 *
 *   const { Gantt, useGantt } = createGantt<Task>()
 *
 * The kit has its own contexts, typed by TData, so nothing is asserted when a
 * hook reads them. GanttView, GanttNav and GanttToolbar work inside its Gantt
 * exactly as inside the plain one.
 */
import type { ReactElement, ReactNode } from "react";
import { createContext, useContext } from "react";

interface GanttKit<TData extends object> {
  Gantt: (props: GanttProps<TData>) => ReactElement;
  useGantt: () => GanttInstance<TData>;
  useGanttState: (options?: UseGanttStateOptions<TData>) => GanttInstance<TData>;
  useGanttSelector: <TSelected = DataValue>(
    selector: (state: GanttState<TData>) => TSelected,
    options?: { isEqual?: (a: TSelected, b: TSelected) => boolean },
  ) => TSelected;
  useGanttSettings: () => GanttSettings<TData>;
  useGanttViewConfig: () => GanttViewConfig<TData>;
  useGanttOccurrences: (range?: GanttDateRange) => GanttOccurrence<TData>[];
  useGanttNodeSchedules: (nodeId: string) => GanttNodeSchedules<TData>;
  useGanttBarContext: () => GanttBarContextValue<TData>;
}

/** Builds a Gantt and the hooks that read it back with the same TData. */
function createGantt<TData extends object = DataObject>(): GanttKit<TData> {
  const InstanceContext = createContext<GanttInstance<TData> | null>(null);
  const ViewConfigContext = createContext<GanttViewConfig<TData>>(DEFAULT_VIEW_CONFIG);

  const provide = (instance: GanttInstance<TData>, viewConfig: GanttViewConfig<TData>, children: ReactNode): ReactElement => (
    <InstanceContext.Provider value={instance}>
      <ViewConfigContext.Provider value={viewConfig}>{children}</ViewConfigContext.Provider>
    </InstanceContext.Provider>
  );

  const Gantt = (props: GanttProps<TData>): ReactElement => <GanttRoot<TData> {...props} provide={provide} />;

  const useGantt = (): GanttInstance<TData> => {
    const instance = useContext(InstanceContext);
    if (!instance) {
      throw new Error("useGantt must be used within this createGantt's <Gantt>");
    }
    return instance;
  };

  const useOccurrences = (range?: GanttDateRange): GanttOccurrence<TData>[] => useInstanceOccurrences(useGantt(), range);

  /** The typed event behind an id the shared views reported. */
  const typedEvent = (instance: GanttInstance<TData>, id: string): GanttEvent<TData> => {
    const event = instance.api.getEvent(id);
    if (!event) throw new Error(`Gantt has no event "${id}"`);
    return event;
  };

  return {
    Gantt,
    useGantt,
    useGanttState,
    useGanttSelector: (selector, options) => {
      const instance = useGantt();
      // the plain selector does the subscribing; it only needs a snapshot
      return useViewSelector(() => selector(instance.getState()), {
        isEqual: options?.isEqual,
        calendar: instance,
      });
    },
    useGanttSettings: () => {
      const instance = useGantt();
      useGanttSettingsVersion(instance);
      return instance.settings;
    },
    useGanttViewConfig: () => useContext(ViewConfigContext),
    useGanttOccurrences: useOccurrences,
    useGanttNodeSchedules: (nodeId) => {
      const instance = useGantt();
      useGanttSettingsVersion(instance);
      return describeNodeSchedules(
        instance.settings.resources,
        useContext(ViewConfigContext).scheduleMode,
        useOccurrences(),
        nodeId,
      );
    },
    useGanttBarContext: () => {
      const instance = useGantt();
      const { occurrence: seen, segment, ...flags } = useViewBarContext();
      // the bar reports which occurrence; the data comes from the typed store
      const occurrence = { ...seen, event: typedEvent(instance, seen.eventId) };
      return { ...flags, occurrence, segment: { ...segment, occurrence } };
    },
  };
}

export { createGantt };
export type { GanttKit };
