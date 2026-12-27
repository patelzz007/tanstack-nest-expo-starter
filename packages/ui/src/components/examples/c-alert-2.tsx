import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { CircleCheckIcon } from "lucide-react";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
  return (
    <Alert>
      <CircleCheckIcon />
      <AlertTitle>Alert!</AlertTitle>
      <AlertDescription>This is an alert with icon, title and description.</AlertDescription>
    </Alert>
  );
}
