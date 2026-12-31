import { Avatar } from "@repo/ui-native/components/avatar";
import { Button } from "@repo/ui-native/components/button";
import * as React from "react";
import { Text } from "react-native";

import { useToast } from "../../../../providers/toast";

const INVITER = <Avatar name="Sarah Chen" imageUrl={null} size="md" />;
const SENT = <Text className="text-caption font-sans text-invert-foreground opacity-70">Just now</Text>;

export function Sonner15Example(): React.JSX.Element {
  const toast = useToast();
  const close = toast.dismissCurrent;
  const accept = React.useCallback((): void => {
    toast.success("Invitation accepted");
  }, [toast]);
  const show = React.useCallback((): void => {
    toast.info('Invited you to collaborate on "Design System v2"', {
      title: "Sarah Chen",
      look: "invert",
      leading: INVITER,
      content: SENT,
      actions: (
        <>
          <Button label="Decline" size="xs" variant="secondary" onPress={close} />
          <Button label="Accept" size="xs" onPress={accept} />
        </>
      ),
    });
  }, [accept, close, toast]);
  return <Button label="Invite Toast" variant="outline" onPress={show} className="self-center" />;
}
