import { Button } from "@repo/ui-native/components/button";
import { Drawer } from "@repo/ui-native/components/sheet";
import * as React from "react";
import { View } from "react-native";

export function DrawerDont1Example(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  const show = React.useCallback((): void => {
    setOpen(true);
  }, []);
  const hide = React.useCallback((): void => {
    setOpen(false);
  }, []);
  return (
    <>
      <Button label="Share" variant="outline" onPress={show} />
      <Drawer open={open} onOpenChange={setOpen} title="Share" showHandle={false}>
        <View className="gap-2">
          <Button label="Copy link" variant="outline" onPress={hide} />
        </View>
      </Drawer>
    </>
  );
}
