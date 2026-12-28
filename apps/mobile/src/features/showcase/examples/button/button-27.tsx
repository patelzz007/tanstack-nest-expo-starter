import { Button } from "@repo/ui-native/components/button";
import { useRouter } from "expo-router";
import * as React from "react";

export function Button27Example(): React.JSX.Element {
  const router = useRouter();
  const goHome = React.useCallback((): void => {
    router.navigate("/");
  }, [router]);
  return <Button label="Home" onPress={goHome} />;
}
