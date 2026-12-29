import { Spinner } from "@repo/ui/components/spinner";
import { useNearViewport } from "@repo/ui/hooks/use-near-viewport";
import { CatchBoundary, type ErrorComponentProps } from "@tanstack/react-router";
import { startTransition, Suspense, useEffect, useState, type ReactElement } from "react";

/** Names the failure of one example; a thrown value need not be an `Error`. */
function RenderError({ error }: ErrorComponentProps): ReactElement {
  const message = error instanceof Error ? error.message : String(error);

  return <p className="text-sm text-destructive">Failed to render: {message}</p>;
}

export interface FeaturePreviewProps {
  /** Renders the live example. */
  readonly render: () => ReactElement;
  /** Tells one example's error boundary from another's. */
  readonly name: string;
}

function Example({ render }: Pick<FeaturePreviewProps, "render">): ReactElement {
  return render();
}

/**
 * The server's drawing of an example, which the browser keeps as it is and never hydrates. An example may depend on
 * the visitor's date, time zone or screen, which the server cannot know, so hydrating it could not be relied on. In the
 * browser this renders an empty element whose content React leaves alone: the server's HTML stays on a first load, and
 * there is none after a client-side navigation.
 */
function ServerSnapshot({ render }: Pick<FeaturePreviewProps, "render">): ReactElement {
  if (import.meta.env.SSR) {
    return (
      <div className="contents" data-slot="preview-snapshot">
        <Example render={render} />
      </div>
    );
  }

  // The empty string is never written: React does not patch `dangerouslySetInnerHTML` while hydrating.
  return (
    <div className="contents" data-slot="preview-snapshot" dangerouslySetInnerHTML={{ __html: "" }} suppressHydrationWarning />
  );
}

/**
 * One example of the showcase. The server puts it in the page's HTML, where crawlers read it; the browser draws it
 * afresh, and only once it nears the viewport, so that a page of dozens of examples runs the ones being looked at.
 * The boundaries stay the same for both drawings and the change is a transition, so React keeps the server's drawing
 * on screen while a live example is still loading, and nothing on the page moves.
 */
export function FeaturePreview({ render, name }: FeaturePreviewProps): ReactElement {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const near = useNearViewport(box);
  const [live, setLive] = useState(false);
  useEffect((): void => {
    if (near) startTransition((): void => setLive(true));
  }, [near]);

  return (
    <div ref={setBox} data-slot="feature-preview" className="flex min-h-40 w-full items-center justify-center">
      <CatchBoundary getResetKey={() => name} errorComponent={RenderError}>
        <Suspense fallback={<Spinner />}>{live ? <Example render={render} /> : <ServerSnapshot render={render} />}</Suspense>
      </CatchBoundary>
    </div>
  );
}
