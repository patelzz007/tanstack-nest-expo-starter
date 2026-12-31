// The frames of the app's screens: safe areas and the theme background, with or without scrolling.

import { KEYBOARD_GAP } from "@repo/ui-native/components/auth-sheet";
import * as React from "react";
import { ScrollView, View, type ScrollViewInstance } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";

/** Uniwind maps `className` to `style` only on React Native's own components; a third-party view must be wrapped. */
const StyledSafeAreaView = withUniwind(SafeAreaView);

const STICKY_FIRST_CHILD: number[] = [0];

export interface ScreenFrameProps {
  readonly children: React.ReactNode;
  readonly testID?: string | undefined;
}

/** A screen that scrolls by itself, such as one with a virtualised list, which must not be inside a scroll view. */
export function ScreenFrame({ children, testID }: ScreenFrameProps): React.JSX.Element {
  return (
    <StyledSafeAreaView edges={["top", "left", "right", "bottom"]} className="flex-1 bg-background" testID={testID}>
      {children}
    </StyledSafeAreaView>
  );
}

export interface ScreenProps extends ScreenFrameProps {
  /** Drawn above the content and pinned to the top while it scrolls (a search field). */
  readonly stickyHeader?: React.ReactNode;
  /** The scroll view, for a screen that scrolls to a part of itself (a linked section). */
  readonly scrollRef?: React.Ref<ScrollViewInstance>;
}

/** A screen whose content scrolls as one piece. */
export function Screen({ children, stickyHeader, scrollRef, testID }: ScreenProps): React.JSX.Element {
  return (
    <ScreenFrame testID={testID}>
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
    </ScreenFrame>
  );
}

export interface FormScreenProps {
  readonly children: React.ReactNode;
  /** The frame's; the scroll view gets `<testID>-content`. */
  readonly testID: string;
}

/**
 * A screen of fields to type in, such as an account form. It scrolls as one piece, as `Screen` does, and when a field
 * takes focus it scrolls that field above the keyboard with the auth sheet's gap (react-native-keyboard-controller's
 * KeyboardAwareScrollView, as the auth screens use), so no field is typed into blind.
 */
export function FormScreen({ children, testID }: FormScreenProps): React.JSX.Element {
  return (
    <ScreenFrame testID={testID}>
      <KeyboardAwareScrollView
        bottomOffset={KEYBOARD_GAP}
        keyboardShouldPersistTaps="handled"
        testID={`${testID}-content`}
        contentContainerClassName="grow"
      >
        <View className="grow gap-6 px-5 py-6">{children}</View>
      </KeyboardAwareScrollView>
    </ScreenFrame>
  );
}
