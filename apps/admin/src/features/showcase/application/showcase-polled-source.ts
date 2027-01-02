// A showcase table that keeps reading its page again while it is on screen (#51): a status board, say. The API holds
// the rows; every `everyMs` the table's watched read asks it again, in the background, so whatever changed there shows
// here. The browser never makes the rows up.
//
// This is the showcase's application layer: the examples call it, and only it knows how a read is polled.

import type { GridQuery } from "@repo/contracts";
import type { GridQueryPort, GridQuerySnapshot, GridQueryWatch } from "@repo/query";
import * as React from "react";

/** A watched read that also reads again every `everyMs` while `isOn` says so, until it is closed. */
function polledWatch<TRow>(watch: GridQueryWatch<TRow>, everyMs: number, isOn: () => boolean): GridQueryWatch<TRow> {
  const timer = setInterval((): void => {
    if (isOn()) watch.refresh();
  }, everyMs);
  return {
    current: (): GridQuerySnapshot<TRow> => watch.current(),
    update: (query: GridQuery): void => watch.update(query),
    refresh: (): void => watch.refresh(),
    close: (): void => {
      clearInterval(timer);
      watch.close();
    },
  };
}

/**
 * `port` whose watched reads read again every `everyMs` while `isOn()` is true. A port that cannot be watched is
 * given back as it is: there is nothing to read again into.
 */
export function pollShowcaseSource<TRow>(port: GridQueryPort<TRow>, everyMs: number, isOn: () => boolean): GridQueryPort<TRow> {
  const { watch } = port;
  if (watch === undefined) return port;
  return {
    ...port,
    watch: (query: GridQuery, listener: (snapshot: GridQuerySnapshot<TRow>) => void): GridQueryWatch<TRow> =>
      polledWatch(watch.call(port, query, listener), everyMs, isOn),
  };
}

/** Whether the timer reads: set after each render, read by the timer between them. */
class PollSwitch {
  private on: boolean;

  /** A switch that starts `on` or off. */
  public constructor(on: boolean) {
    this.on = on;
  }

  /** Turns the reads on or off. */
  public set(on: boolean): void {
    this.on = on;
  }

  /** Whether the timer reads now. */
  public readonly isOn = (): boolean => this.on;
}

/**
 * The polled read port, made again only when `port` or `everyMs` changes. Turning `on` off and on again keeps the same
 * port, so the table does not start over: the timer only skips its reads while `on` is false.
 */
export function usePolledShowcaseSource<TRow>(port: GridQueryPort<TRow>, everyMs: number, on: boolean): GridQueryPort<TRow> {
  const [polling] = React.useState((): PollSwitch => new PollSwitch(on));
  React.useEffect((): void => {
    polling.set(on);
  }, [polling, on]);
  return React.useMemo((): GridQueryPort<TRow> => pollShowcaseSource(port, everyMs, polling.isOn), [port, everyMs, polling]);
}
