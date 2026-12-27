import { Avatar } from "@repo/ui-native/components/avatar";
import { AvatarGroup } from "@repo/ui-native/components/avatar-group";
import * as React from "react";

export function AvatarDo2Example(): React.JSX.Element {
  return (
    <AvatarGroup label="Ada, Alan and 9 others" extra={9}>
      <Avatar name="Ada Lovelace" imageUrl={null} size="md" />
      <Avatar name="Alan Turing" imageUrl={null} size="md" />
    </AvatarGroup>
  );
}
