import { Empty, EmptyHeader, EmptyTitle } from "@repo/ui/components/empty";
import * as React from "react";

export function EmptyDont1Example(): React.JSX.Element {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>No data.</EmptyTitle>
      </EmptyHeader>
    </Empty>
  );
}
