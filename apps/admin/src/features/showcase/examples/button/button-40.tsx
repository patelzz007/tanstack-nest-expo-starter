import { Button } from "@repo/ui/components/button";
import { Kbd, KbdGroup } from "@repo/ui/components/kbd";
import { SearchIcon } from "lucide-react";
import * as React from "react";

export function Button40Example(): React.JSX.Element {
  return (
    <Button variant="outline" aria-label="Search (Command K)">
      <SearchIcon aria-hidden="true" />
      <span>Search</span>
      <KbdGroup aria-hidden="true">
        <Kbd>⌘</Kbd>
        <Kbd>K</Kbd>
      </KbdGroup>
    </Button>
  );
}
