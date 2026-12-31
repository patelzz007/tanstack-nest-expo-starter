import { Button } from "@repo/ui-native/components/button";
import { EmptyState } from "@repo/ui-native/components/empty";
import { useRouter } from "expo-router";
import PackageSearchIcon from "lucide-react-native/icons/package-search";
import * as React from "react";

import { Screen } from "../../components/layouts/screen";
import { SHOWCASE_ROUTES } from "./showcase-routes";

/** A slug the showcase does not have, with the way back. */
export function ShowcaseNotFoundScreen(): React.JSX.Element {
  const router = useRouter();
  const openIndex = React.useCallback((): void => {
    router.replace(SHOWCASE_ROUTES.index);
  }, [router]);
  return (
    <Screen testID="showcase-not-found">
      <EmptyState icon={PackageSearchIcon} title="No such component" message="The showcase has no component at this address.">
        <Button label="Browse the showcase" variant="outline" onPress={openIndex} />
      </EmptyState>
    </Screen>
  );
}
