import { useNearViewport } from "@repo/ui/hooks/use-near-viewport";
import { CatchBoundary, type ErrorComponentProps } from "@tanstack/react-router";
import { useState, type ReactElement } from "react";

/** Names the failure of one example; a thrown value need not be an `Error`. */
function RenderError({ error }: ErrorComponentProps): ReactElement {
  const message = error instanceof Error ? error.message : String(error);

  return <p className="text-sm text-destructive">Failed to render: {message}</p>;
}

export interface LazyPreviewProps {
  /** Renders the live example. */
  readonly render: () => ReactElement;
  /** Tells one example's error boundary from another's. */
  readonly name: string;
}

function Example({ render }: Pick<LazyPreviewProps, "render">): ReactElement {
  return render();
}

/**
 * Runs an example once it nears the viewport, behind its own error boundary. The server draws an empty box, so an
 * example that needs a browser never runs there, and a page of dozens of examples only runs the ones being looked at.
 */
export function LazyPreview({ render, name }: LazyPreviewProps): ReactElement {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const near = useNearViewport(box);

  return (
    <div ref={setBox} data-slot="feature-preview" className="flex min-h-40 w-full items-center justify-center">
      {near ? (
        <CatchBoundary getResetKey={() => name} errorComponent={RenderError}>
          <Example render={render} />
        </CatchBoundary>
      ) : null}
    </div>
  );
}
