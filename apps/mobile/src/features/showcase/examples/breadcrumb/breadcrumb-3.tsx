import { Breadcrumb, type BreadcrumbItemData } from "@repo/ui-native/components/breadcrumb";
import { useRouter } from "expo-router";
import * as React from "react";

export function Breadcrumb3Example(): React.JSX.Element {
  const router = useRouter();
  const items = React.useMemo(
    (): readonly BreadcrumbItemData[] => [
      {
        key: "home",
        label: "Home",
        onPress: (): void => {
          router.navigate("/");
        },
      },
      {
        key: "account",
        label: "Account",
        onPress: (): void => {
          router.navigate("/account");
        },
      },
      { key: "password", label: "Password" },
    ],
    [router],
  );
  return <Breadcrumb items={items} />;
}
