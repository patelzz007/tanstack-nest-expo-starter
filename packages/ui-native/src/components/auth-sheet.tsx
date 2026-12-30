// The frame of every mobile sign-in screen (the web kit's `AuthLayout`, for a
// phone): the dark brand header with the product's name and one line about the
// screen, and a rounded sheet below it that holds the screen's content.
// Presentational and data-agnostic: the screen passes the mark, every string
// and the form; nothing here knows about accounts.
//
// Layout decisions:
// - Header and sheet scroll as one piece, so on a short phone with the keyboard
//   up the header gives its room to the form instead of pinning 200 pt above it.
// - The scroll view is react-native-keyboard-controller's
//   `KeyboardAwareScrollView`: when a field takes focus it scrolls that field
//   above the keyboard, in a sheet or a screen alike (the app mounts the
//   `KeyboardProvider` once). `KEYBOARD_GAP` keeps the field's lower edge and
//   its error line visible too, not only the caret.
// - Safe areas: the header starts below the status bar, the sheet ends above the
//   home indicator, and the content keeps clear of a landscape notch.
// - The header is dark in every theme, so the status bar draws light icons
//   over it while the screen is shown. Only when the header is under the
//   status bar, though (a top inset): in a window drawn below it, as in Expo Go
//   on Android, the bar sits over the window's own background, and the app's
//   status bar for its theme stays in charge.
// - Behind the scroll view the top half is the panel colour and the bottom half
//   the sheet's, so an overscroll at either end shows the colour it pulls from.
// - On a tablet the content keeps a phone-width measure (`max-w-lg`), centred.
//
// The panel's soft circles and outlined square are the auth mockups' brand
// decoration, an owner-approved exception to the no-glow rule for the auth
// brand panel and this header only (rules/project-profile.md). They are hidden
// from screen readers and never take a touch.

import * as React from "react";
import { StatusBar, Text, View, type ViewProps } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";

import { cn } from "../lib/cn";

/** keyboard-controller's scroll view, with Uniwind's `className` and `contentContainerClassName`. */
const StyledKeyboardAwareScrollView = withUniwind(KeyboardAwareScrollView);

/** What the ref points at: the scroll view (to scroll a form-level error back into sight). */
export type AuthSheetInstance = React.ComponentRef<typeof KeyboardAwareScrollView>;

/**
 * Space between the keyboard and a focused field's caret, in points: about half a field (24 pt) plus the error line
 * under it (20 pt) and a little air, so the whole field and its message stay in sight while typing.
 */
export const KEYBOARD_GAP = 56;

/**
 * Space above the mark, below the status bar, in points. It is added to the inset rather than standing in for it: with
 * no inset (a window drawn below the status bar) the mark's live dot, which pokes out above the tile, still shows.
 */
export const HEADER_TOP_PADDING = 16;

/** Space under the sheet's last control, above the home indicator, in points. */
export const SHEET_BOTTOM_PADDING = 24;

/** Decoration: hidden from screen readers, never the target of a touch. */
const DECORATIVE: ViewProps = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
  pointerEvents: "none",
};

export interface AuthSheetProps {
  /** The product's name, under the mark ("TanStack Nest Expo"). */
  readonly title: string;
  /** One line about this screen, under the name ("Sign in to pick up where you left off."). */
  readonly tagline?: string | undefined;
  /** Above the name: the product's mark, usually `<BrandMark variant="tile" size="lg" live />`. */
  readonly mark?: React.ReactNode;
  /** The screen's content, on the sheet: its heading, form and links. */
  readonly children: React.ReactNode;
  /** Extra classes for the sheet's content column, merged last (spacing: `gap-6`). */
  readonly className?: string | undefined;
  /** On the outer frame; the scroll view takes `<testID>-scroll`, the header `<testID>-header` and the sheet `<testID>-sheet`. */
  readonly testID?: string | undefined;
}

/** `<base>-<part>`, or nothing when the component has no test ID. */
function partTestId(base: string | undefined, part: string): string | undefined {
  return base === undefined ? undefined : `${base}-${part}`;
}

export const AuthSheet = React.memo(
  React.forwardRef<AuthSheetInstance, AuthSheetProps>(function AuthSheet(
    { title, tagline, mark, children, className, testID },
    ref,
  ): React.JSX.Element {
    const insets = useSafeAreaInsets();
    const belowStatusBar = React.useMemo(() => ({ paddingTop: insets.top + HEADER_TOP_PADDING }), [insets.top]);
    const aboveHomeIndicator = React.useMemo(() => ({ paddingBottom: insets.bottom + SHEET_BOTTOM_PADDING }), [insets.bottom]);
    const clearOfNotch = React.useMemo(
      () => ({ paddingLeft: insets.left, paddingRight: insets.right }),
      [insets.left, insets.right],
    );

    return (
      <View className="flex-1 bg-auth-panel" testID={testID}>
        {insets.top > 0 ? <StatusBar barStyle="light-content" /> : null}
        <View {...DECORATIVE} className="absolute inset-x-0 bottom-0 h-1/2 bg-background" />
        <StyledKeyboardAwareScrollView
          ref={ref}
          bottomOffset={KEYBOARD_GAP}
          keyboardShouldPersistTaps="handled"
          className="flex-1"
          contentContainerClassName="grow"
          testID={partTestId(testID, "scroll")}
        >
          <View
            className="items-center gap-1 overflow-hidden px-8 pb-11"
            style={belowStatusBar}
            testID={partTestId(testID, "header")}
          >
            <View {...DECORATIVE} className="absolute -top-16 -left-20 size-64 rounded-full bg-info/20" />
            <View {...DECORATIVE} className="absolute top-24 -right-16 size-48 rounded-full bg-success/15" />
            <View
              {...DECORATIVE}
              className="absolute top-12 -right-6 size-28 rotate-45 rounded-3xl border border-auth-panel-foreground/10"
            />
            {mark === undefined ? null : <View className="mb-2">{mark}</View>}
            <Text className="text-h3 text-center font-heading text-auth-panel-foreground">{title}</Text>
            {tagline === undefined ? null : (
              <Text className="text-body text-center font-sans text-auth-panel-muted">{tagline}</Text>
            )}
          </View>
          <View
            className="-mt-6 grow rounded-t-3xl bg-background px-5 pt-6"
            style={aboveHomeIndicator}
            testID={partTestId(testID, "sheet")}
          >
            <View style={clearOfNotch}>
              <View className={cn("w-full max-w-lg gap-4 self-center", className)}>{children}</View>
            </View>
          </View>
        </StyledKeyboardAwareScrollView>
      </View>
    );
  }),
);
