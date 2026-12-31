import { IconButton } from "@repo/ui-native/components/icon-button";
import { Heading } from "@repo/ui-native/components/text";
import { type Href, useRouter } from "expo-router";
import ArrowLeftIcon from "lucide-react-native/icons/arrow-left";
import { type ReactElement, type ReactNode, useCallback } from "react";
import { View } from "react-native";

export interface ScreenTitleProps {
  readonly title: string;
  /** Where back leads when nothing is behind this screen, because a link opened it. */
  readonly parent: Href;
  /** Beside the title: a status. */
  readonly children?: ReactNode;
}

/** The name of a screen, with the way back, because the app draws no native header. */
export function ScreenTitle({ title, parent, children }: ScreenTitleProps): ReactElement {
  const router = useRouter();
  const goBack = useCallback((): void => {
    if (router.canGoBack()) router.back();
    else router.replace(parent);
  }, [parent, router]);

  return (
    <View className="flex-row items-center gap-2">
      <IconButton icon={ArrowLeftIcon} label="Back" variant="ghost" onPress={goBack} className="-ml-3" />
      <Heading className="flex-1">{title}</Heading>
      {children}
    </View>
  );
}
