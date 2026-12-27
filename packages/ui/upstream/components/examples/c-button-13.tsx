import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";

export function Pattern() {
  return (
    <Button disabled>
      <Spinner aria-hidden="true" />
      Please wait
    </Button>
  );
}
