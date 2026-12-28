"use client";

import * as React from "react";

type TriggeredEffect<TTrigger> = (trigger: TTrigger) => ReturnType<React.EffectCallback>;

/**
 * An effect that runs on mount and whenever `trigger` changes, and at no other time. The callback always sees the
 * latest render's values, so only `trigger` decides when it runs; what it returns cleans up before the next run.
 *
 * **How to use:** for work that follows a change the callback does not otherwise read ("scroll to the end when the
 * messages change"). Several triggers go in one memoized object.
 * **Where to use:** not for values the effect reads: those are ordinary `useEffect` dependencies.
 */
export function useTriggeredEffect<TTrigger>(trigger: TTrigger, effect: TriggeredEffect<TTrigger>): void {
  const run = React.useEffectEvent(effect);
  React.useEffect((): ReturnType<React.EffectCallback> => run(trigger), [trigger]);
}

/** {@link useTriggeredEffect} before the browser paints. */
export function useTriggeredLayoutEffect<TTrigger>(trigger: TTrigger, effect: TriggeredEffect<TTrigger>): void {
  const run = React.useEffectEvent(effect);
  React.useLayoutEffect((): ReturnType<React.EffectCallback> => run(trigger), [trigger]);
}
