import type { RequestError } from "@repo/query";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import type { JSX } from "react";

interface LoadErrorProps {
  /** What could not be loaded, as a sentence. */
  readonly title: string;
  readonly error: RequestError;
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}

/** Says why something could not be loaded, and tries again. */
export function LoadError({ title, error, isRetrying, onRetry }: LoadErrorProps): JSX.Element {
  return (
    <Alert variant="destructive">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{error.message}.</AlertDescription>
      <AlertAction>
        <Button variant="outline" size="sm" loading={isRetrying} onClick={onRetry}>
          Try again
        </Button>
      </AlertAction>
    </Alert>
  );
}
