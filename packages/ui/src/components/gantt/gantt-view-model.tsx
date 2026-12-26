/**
 * The bridge between a typed Gantt and its shared views. The views reach the
 * Gantt through a context, which cannot carry the consumer's data type, so they
 * see `object` data. Whenever a view hands an event back, the binder finds the
 * typed event again, so consumer callbacks only ever get what the typed store
 * holds. Nothing here asserts a type.
 */
import type { GanttInstance, GanttRenderEventProps, GanttViewConfig, GanttViewModel } from "@repo/ui/components/gantt/gantt";
import type { GanttEvent, GanttOccurrence, GanttProposedUpdate, GanttState } from "@repo/ui/components/gantt/gantt-types";

interface GanttEventBinder<TData extends object> {
  /** The store's state, after noting which typed events it holds. */
  read: () => GanttState<TData>;
  /** The typed event behind one a view holds. */
  event: (seen: GanttEvent<object>) => GanttEvent<TData> | undefined;
  /** The same occurrence, carrying its typed event. */
  occurrence: (seen: GanttOccurrence<object>) => GanttOccurrence<TData> | undefined;
}

/**
 * Remembers each typed event by identity, so a gesture still gets the event it
 * started with after the store has replaced it. An event a view built itself is
 * found by id instead.
 */
function createEventBinder<TData extends object>(instance: GanttInstance<TData>): GanttEventBinder<TData> {
  const known = new WeakMap<object, GanttEvent<TData>>();
  const noted = new WeakSet<GanttEvent<TData>[]>();

  const read = (): GanttState<TData> => {
    const state = instance.getState();
    if (!noted.has(state.events)) {
      noted.add(state.events);
      for (const event of state.events) known.set(event, event);
    }
    return state;
  };

  const event = (seen: GanttEvent<object>): GanttEvent<TData> | undefined => known.get(seen) ?? instance.api.getEvent(seen.id);

  return {
    read,
    event,
    occurrence: (seen) => {
      const found = event(seen.event);
      return found && { ...seen, event: found };
    },
  };
}

/** The settings a view may use, with data-taking callbacks bound. */
function createViewSettings<TData extends object>(
  instance: GanttInstance<TData>,
  binder: GanttEventBinder<TData>,
): GanttViewModel["settings"] {
  const {
    onEventUpdate: _onEventUpdate,
    onEventsChange: _onEventsChange,
    getEventPriority: _getEventPriority,
    eventOrder: _eventOrder,
    getOccurrences: _getOccurrences,
    onEventClick,
    onEventDoubleClick,
    canDropEvent,
    ...shared
  } = instance.settings;

  return {
    ...shared,
    onEventClick:
      onEventClick &&
      ((seen, e) => {
        const occurrence = binder.occurrence(seen);
        if (occurrence) onEventClick(occurrence, e);
      }),
    onEventDoubleClick:
      onEventDoubleClick &&
      ((seen, e) => {
        const occurrence = binder.occurrence(seen);
        if (occurrence) onEventDoubleClick(occurrence, e);
      }),
    // an event the store does not have cannot be dropped anywhere
    canDropEvent:
      canDropEvent &&
      ((update) => {
        const bound = bindUpdate(update, binder);
        return bound ? canDropEvent(bound) : false;
      }),
  };
}

/** A view's proposal, carrying the typed event it is about. */
function bindUpdate<TData extends object>(
  update: GanttProposedUpdate<object>,
  binder: GanttEventBinder<TData>,
): GanttProposedUpdate<TData> | undefined {
  const event = binder.event(update.event);
  return (
    event && {
      ...update,
      event,
      occurrence: update.occurrence && { ...update.occurrence, event },
    }
  );
}

/** What the shared views see of a typed instance. */
function createViewModel<TData extends object>(instance: GanttInstance<TData>, binder: GanttEventBinder<TData>): GanttViewModel {
  const { api, internals } = instance;
  let source: GanttInstance<TData>["settings"] | null = null;
  let settings: GanttViewModel["settings"];

  return {
    getState: binder.read,
    subscribe: instance.subscribe,
    get settings() {
      // the instance replaces its settings when options change
      if (source !== instance.settings) {
        source = instance.settings;
        settings = createViewSettings(instance, binder);
      }
      return settings;
    },
    api: {
      ...api,
      getOccurrences: (range) => {
        binder.read();
        return api.getOccurrences(range);
      },
    },
    internals: {
      setSlotDraft: internals.setSlotDraft,
      getSettingsVersion: internals.getSettingsVersion,
      extendRange: internals.extendRange,
      didAnchorSlide: internals.didAnchorSlide,
      setViewportCenter: internals.setViewportCenter,
      setDrag: (drag) => {
        if (!drag) {
          internals.setDrag(null);
          return;
        }
        const occurrence = binder.occurrence(drag.occurrence);
        if (occurrence) internals.setDrag({ ...drag, occurrence });
      },
      applyProposedUpdate: (update) => {
        const bound = bindUpdate(update, binder);
        return bound ? internals.applyProposedUpdate(bound) : null;
      },
    },
  };
}

/** The view config with its data-taking render props bound. */
function createViewModelConfig<TData extends object>(
  config: GanttViewConfig<TData>,
  binder: GanttEventBinder<TData>,
): GanttViewConfig<object> {
  const {
    renderEvent,
    renderEventMenu,
    renderDragPreview,
    renderResizeIndicator,
    renderBaseline,
    getSummaryProgress,
    ...shared
  } = config;

  const bindProps = (props: GanttRenderEventProps<object>): GanttRenderEventProps<TData> | undefined => {
    const occurrence = binder.occurrence(props.occurrence);
    return (
      occurrence && {
        ...props,
        occurrence,
        segment: { ...props.segment, occurrence },
      }
    );
  };

  return {
    ...shared,
    renderEvent:
      renderEvent &&
      ((props) => {
        const bound = bindProps(props);
        return bound ? renderEvent(bound) : null;
      }),
    renderEventMenu:
      renderEventMenu &&
      ((props) => {
        const bound = bindProps(props);
        return bound ? renderEventMenu(bound) : null;
      }),
    renderDragPreview:
      renderDragPreview &&
      ((props) => {
        const occurrence = binder.occurrence(props.occurrence);
        return occurrence ? renderDragPreview({ ...props, occurrence }) : null;
      }),
    renderResizeIndicator:
      renderResizeIndicator &&
      ((props) => {
        const occurrence = binder.occurrence(props.occurrence);
        return occurrence ? renderResizeIndicator({ ...props, occurrence }) : null;
      }),
    renderBaseline:
      renderBaseline &&
      ((props) => {
        const event = binder.event(props.event);
        return event ? renderBaseline({ ...props, event }) : null;
      }),
    getSummaryProgress:
      getSummaryProgress &&
      (({ resource, events }) =>
        getSummaryProgress({
          resource,
          events: events.flatMap((seen) => binder.event(seen) ?? []),
        })),
  };
}

export { createEventBinder, createViewModel, createViewModelConfig };
export type { GanttEventBinder };
