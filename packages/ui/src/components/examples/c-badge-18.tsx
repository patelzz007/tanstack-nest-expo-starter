import { Badge } from "@repo/ui/components/badge";

export function Pattern(): React.JSX.Element {
  return (
    <div className="flex items-center gap-2.5">
      <Badge size="sm">Small</Badge>
      <Badge size="default">Default</Badge>
      <Badge size="lg">Large</Badge>
    </div>
  );
}
