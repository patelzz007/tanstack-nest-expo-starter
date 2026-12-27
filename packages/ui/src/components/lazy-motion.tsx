"use client";

import { LazyMotion, type domAnimation } from "motion/react";
import * as React from "react";

/** motion's DOM animation features (animate, exit, gestures — no layout animations), fetched on first use. */
export function loadDomAnimation(): Promise<typeof domAnimation> {
  return import("motion/react").then((module) => module.domAnimation);
}

/**
 * The animation features for the `m.*` components inside, loaded lazily so they stay out of the first
 * bundle. `strict`: a leftover `motion.*` component throws in development, so the full
 * bundle cannot slip back in. Same props, same timing, same visuals as `motion.*`.
 */
export function LazyMotionProvider({ children }: { readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <LazyMotion features={loadDomAnimation} strict>
      {children}
    </LazyMotion>
  );
}
