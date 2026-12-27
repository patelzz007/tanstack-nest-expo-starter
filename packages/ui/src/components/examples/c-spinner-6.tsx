import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";

export function Pattern(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center gap-3">
      <Button disabled>
        <Spinner />
        Saving...
      </Button>
      <Button variant="outline" disabled>
        <Spinner />
        Loading
      </Button>
      <Button variant="secondary" disabled>
        <Spinner />
        Processing
      </Button>
    </div>
  );
}
