import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { CircleCheckIcon } from "lucide-react";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
  return (
    <Alert variant="success">
      <CircleCheckIcon />
      <AlertTitle>Success! All good</AlertTitle>
      <AlertDescription>Everything is working as expected. You can continue with your task.</AlertDescription>
    </Alert>
  );
}
