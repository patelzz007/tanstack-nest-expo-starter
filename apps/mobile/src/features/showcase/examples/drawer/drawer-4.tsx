import { Button } from "@repo/ui-native/components/button";
import { Drawer } from "@repo/ui-native/components/sheet";
import * as React from "react";
import { Text } from "react-native";

const BODY = "Swipe up to close. A tap outside closes it too.";

export function Drawer4Example(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  const show = React.useCallback((): void => {
    setOpen(true);
  }, []);
  return (
    <>
      <Button label="Open from the top" variant="outline" onPress={show} />
      <Drawer open={open} onOpenChange={setOpen} side="top" title="Notifications">
        <Text className="text-body font-sans text-muted-foreground">{BODY}</Text>
      </Drawer>
    </>
  );
}
