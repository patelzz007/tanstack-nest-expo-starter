// The frame of a gallery screen: safe areas, the theme background and scrolling, with an optional part pinned to the top.

import * as React from "react";
import { ScrollView, View, type ScrollViewInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";

export interface ScreenProps {
  readonly children: React.ReactNode;
  /** Drawn above the content and pinned to the top while it scrolls (a search field). */
  readonly stickyHeader?: React.ReactNode;
  /** The scroll view, for a screen that scrolls to a part of itself (a linked section). */
  readonly scrollRef?: React.Ref<ScrollViewInstance>;
  readonly testID?: string;
}

/** Uniwind maps `className` to `style` only on React Native's own components; a third-party view must be wrapped. */
const StyledSafeAreaView = withUniwind(SafeAreaView);

const STICKY_FIRST_CHILD: number[] = [0];

export function Screen({ children, stickyHeader, scrollRef, testID }: ScreenProps): React.JSX.Element {
  return (
    <StyledSafeAreaView edges={["top", "left", "right", "bottom"]} className="flex-1 bg-background" testID={testID}>
      <ScrollView
        ref={scrollRef}
        stickyHeaderIndices={stickyHeader === undefined ? undefined : STICKY_FIRST_CHILD}
        keyboardShouldPersistTaps="handled"
        testID={testID === undefined ? undefined : `${testID}-content`}
        contentContainerClassName="grow"
      >
        {stickyHeader === undefined ? null : <View className="bg-background px-5 py-3">{stickyHeader}</View>}
        <View className="grow gap-6 px-5 py-6">{children}</View>
      </ScrollView>
    </StyledSafeAreaView>
  );
}
