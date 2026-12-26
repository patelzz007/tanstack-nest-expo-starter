import { Spinner } from "@repo/ui/components/spinner";

export function Pattern(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center gap-6">
      <Spinner />
    </div>
  );
}
