import { Button } from "@repo/ui-native/components/button";
import { useRouter } from "expo-router";
import ChevronLeftIcon from "lucide-react-native/icons/chevron-left";
import * as React from "react";

export function Button49Example(): React.JSX.Element {
  const router = useRouter();
  const goBack = React.useCallback((): void => {
    if (router.canGoBack()) {
      router.back();
    }
  }, [router]);
  return <Button label="Go back" variant="link" icon={ChevronLeftIcon} onPress={goBack} />;
}
