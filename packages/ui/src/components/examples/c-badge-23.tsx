import { Badge } from "@repo/ui/components/badge";

export function Pattern(): React.JSX.Element {
  return (
    <Badge variant="outline" render={<a href="#" />}>
      Badge
    </Badge>
  );
}
