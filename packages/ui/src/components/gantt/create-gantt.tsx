/**
 * A Gantt whose hooks know the event data type. Call it once, at module level:
 *
 *   const { Gantt, useGantt } = createGantt<Task>()
 *
 * Its `Gantt` owns a typed store (or adopts yours through `calendar`) and hands the same instance to the kit's
 * `<Gantt>`, so `GanttView`, `GanttNav` and `GanttToolbar` work inside it exactly as inside the plain one.
 * The typed instance travels through this factory's own context, so nothing is asserted when a hook reads it.
 */
import {
  describeNodeSchedules,
  Gantt as BaseGantt,
  isSameOccurrenceList,
  useGanttSelector as useInstanceSelector,
  useGanttSettingsVersion,
  useGanttState as useTypedState,
  useGanttViewConfig,
  type GanttInstance,
  type GanttNodeSchedules,
  type GanttSettings,
  type GanttViewConfig,
  type UseGanttStateOptions,
} from "@repo/ui/components/gantt/gantt";
import { useGanttBarContext, type GanttBarContextValue } from "@repo/ui/components/gantt/gantt-bar";
import type {
  GanttDateRange,
  GanttEvent,
  GanttOccurrence,
  GanttSegment,
  GanttState,
} from "@repo/ui/components/gantt/gantt-types";
import * as React from "react";

/** The plain `<Gantt>` props, with the store options typed by the event data. */
type TypedGanttProps<TData extends object> = Omit<
  React.ComponentProps<typeof BaseGantt>,
  keyof UseGanttStateOptions | "calendar"
> &
  UseGanttStateOptions<TData> & {
    /** Adopt a hoisted instance from this factory's `useGanttState`; option props are then ignored. */
    readonly calendar?: GanttInstance<TData> | undefined;
  };

interface TypedGanttBarContextValue<TData extends object> extends Omit<GanttBarContextValue, "occurrence" | "segment"> {
  readonly occurrence: GanttOccurrence<TData>;
  readonly segment: GanttSegment<TData>;
}

interface GanttKit<TData extends object> {
  readonly Gantt: (props: TypedGanttProps<TData>) => React.JSX.Element;
  readonly useGantt: () => GanttInstance<TData>;
  readonly useGanttState: (options?: UseGanttStateOptions<TData>) => GanttInstance<TData>;
  readonly useGanttSelector: <TSelected>(
    selector: (state: GanttState<TData>) => TSelected,
    options?: { readonly isEqual?: (a: TSelected, b: TSelected) => boolean },
  ) => TSelected;
  readonly useGanttSettings: () => GanttSettings<TData>;
  readonly useGanttViewConfig: () => GanttViewConfig;
  readonly useGanttOccurrences: (range?: GanttDateRange) => readonly GanttOccurrence<TData>[];
  readonly useGanttNodeSchedules: (nodeId: string) => GanttNodeSchedules<TData>;
  readonly useGanttBarContext: () => TypedGanttBarContextValue<TData>;
}

const NO_OPTIONS = {};

/** Builds a Gantt and the hooks that read it back with the same TData. */
function createGantt<TData extends object>(): GanttKit<TData> {
  const InstanceContext = React.createContext<GanttInstance<TData> | null>(null);

  function Gantt({ calendar, ...props }: TypedGanttProps<TData>): React.JSX.Element {
    const own = useTypedState<TData>(calendar === undefined ? props : NO_OPTIONS);
    const instance = calendar ?? own;
    return (
      <InstanceContext.Provider value={instance}>
        <BaseGantt {...props} calendar={instance} />
      </InstanceContext.Provider>
    );
  }

  function useGantt(): GanttInstance<TData> {
    const instance = React.useContext(InstanceContext);
    if (instance === null) {
      throw new Error("useGantt must be used within this createGantt's <Gantt>");
    }
    return instance;
  }

  function useGanttSelector<TSelected>(
    selector: (state: GanttState<TData>) => TSelected,
    options?: { readonly isEqual?: (a: TSelected, b: TSelected) => boolean },
  ): TSelected {
    const instance = useGantt();
    return useInstanceSelector<TData, TSelected>(selector, { calendar: instance, isEqual: options?.isEqual });
  }

  function useGanttSettings(): GanttSettings<TData> {
    const instance = useGantt();
    useGanttSettingsVersion(instance);
    return instance.settings;
  }

  function useGanttOccurrences(range?: GanttDateRange): readonly GanttOccurrence<TData>[] {
    const instance = useGantt();
    return useGanttSelector((): readonly GanttOccurrence<TData>[] => instance.api.getOccurrences(range), {
      isEqual: isSameOccurrenceList,
    });
  }

  function useGanttNodeSchedules(nodeId: string): GanttNodeSchedules<TData> {
    const settings = useGanttSettings();
    const viewConfig = useGanttViewConfig();
    const occurrences = useGanttOccurrences();
    return describeNodeSchedules(settings.resources, viewConfig.scheduleMode, occurrences, nodeId);
  }

  function useTypedBarContext(): TypedGanttBarContextValue<TData> {
    const instance = useGantt();
    const { occurrence: seen, segment, ...flags } = useGanttBarContext();
    // The bar says which occurrence; the typed data comes from the typed store.
    const event: GanttEvent<TData> | undefined = instance.api.getEvent(seen.eventId);
    if (event === undefined) {
      throw new Error(`Gantt has no event "${seen.eventId}"`);
    }
    const occurrence: GanttOccurrence<TData> = { ...seen, event };
    return { ...flags, occurrence, segment: { ...segment, occurrence } };
  }

  return {
    Gantt,
    useGantt,
    useGanttState: useTypedState,
    useGanttSelector,
    useGanttSettings,
    useGanttViewConfig,
    useGanttOccurrences,
    useGanttNodeSchedules,
    useGanttBarContext: useTypedBarContext,
  };
}

export { createGantt };
export type { GanttKit, TypedGanttBarContextValue, TypedGanttProps };
