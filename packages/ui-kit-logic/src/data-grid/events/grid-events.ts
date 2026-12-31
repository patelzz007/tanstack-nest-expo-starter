// The grid's typed event bus (CORE-012). Events are a discriminated union on `type`; a listener subscribes to one type
// and receives that member of the union. Features publish on it and consumers listen through the grid's handle.

import type { GridChangeSource } from "../state/grid-state";
import type { GridWarning } from "../types/grid-warning";

/** The events the core publishes. Features add their own union members. */
export type GridCoreEvent =
  | { readonly type: "state-change"; readonly slice: string; readonly source: GridChangeSource }
  | { readonly type: "feature-setup"; readonly featureId: string }
  | { readonly type: "feature-cleanup"; readonly featureId: string }
  | { readonly type: "warning"; readonly warning: GridWarning };

/** Any event: something with a `type`. */
export interface GridEventShape {
  readonly type: string;
}

/** The member of `TEvent` whose type is `TType`. */
export type GridEventOf<TEvent extends GridEventShape, TType extends TEvent["type"]> = Extract<TEvent, { readonly type: TType }>;

/** A typed publish and subscribe channel. */
export interface GridEventBus<TEvent extends GridEventShape> {
  /** Subscribes to one type of event; returns the unsubscribe function, which is safe to call twice. */
  on<TType extends TEvent["type"]>(type: TType, listener: (event: GridEventOf<TEvent, TType>) => void): () => void;
  /** Delivers an event to the listeners of its type. */
  emit(event: TEvent): void;
  /** How many listeners are subscribed, so a test can prove cleanup. */
  listenerCount(): number;
  /** Unsubscribes everyone. */
  clear(): void;
}

/** Whether `event` is of `type`, narrowing it to that member of the union. */
function isEventOf<TEvent extends GridEventShape, TType extends TEvent["type"]>(
  event: TEvent,
  type: TType,
): event is GridEventOf<TEvent, TType> {
  return event.type === type;
}

/** An event bus with no listeners. */
export function createGridEventBus<TEvent extends GridEventShape>(): GridEventBus<TEvent> {
  const listeners = new Set<(event: TEvent) => void>();
  return {
    on: <TType extends TEvent["type"]>(type: TType, listener: (event: GridEventOf<TEvent, TType>) => void): (() => void) => {
      const deliver = (event: TEvent): void => {
        if (isEventOf(event, type)) listener(event);
      };
      listeners.add(deliver);
      return (): void => {
        listeners.delete(deliver);
      };
    },
    emit: (event: TEvent): void => {
      for (const deliver of listeners) deliver(event);
    },
    listenerCount: (): number => listeners.size,
    clear: (): void => {
      listeners.clear();
    },
  };
}
