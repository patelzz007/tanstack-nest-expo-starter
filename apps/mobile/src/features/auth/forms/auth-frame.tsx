// The frame of every auth screen on the phone: the kit's AuthSheet with the product's tile and name in the dark header,
// one line about the screen under it, and the screen's heading at the top of the sheet. Screens that stand for one
// moment (a sent link, a code to type) put a round, tinted icon above a centred heading; the forms that start a visit
// (sign in, register) keep the heading at the start, as in the mockups.
import { AuthSheet } from "@repo/ui-native/components/auth-sheet";
import { BrandMark } from "@repo/ui-native/components/brand-mark";
import { Icon, type LucideIcon } from "@repo/ui-native/components/icon";
import { Heading, MutedText } from "@repo/ui-native/components/text";
import type { ReactElement, ReactNode } from "react";
import { View } from "react-native";

import { DemoBanner } from "./demo-banner";

/** The product's name, in the header of every auth screen. */
export const PRODUCT_NAME = "TanStack Nest Expo";

/** The colour of a heading's icon: the tint behind it and the icon's own colour. */
export type BadgeTone = "info" | "success" | "warning" | "destructive";

const BADGE_TINTS: Readonly<Record<BadgeTone, { readonly tint: string; readonly color: string }>> = {
  info: { tint: "bg-info/15", color: "accent-info" },
  success: { tint: "bg-success/15", color: "accent-success" },
  warning: { tint: "bg-warning/15", color: "accent-warning" },
  destructive: { tint: "bg-destructive/15", color: "accent-destructive" },
};

/** An icon above a centred heading. */
export interface HeadingBadge {
  readonly icon: LucideIcon;
  readonly tone: BadgeTone;
}

export interface AuthFrameProps {
  /** One line about the screen, in the header ("Sign in to pick up where you left off."). */
  readonly tagline: string;
  /** The screen's heading, which screen readers announce as one. */
  readonly title: string;
  /** One line under the heading. */
  readonly description: string;
  /** An icon above the heading, which centres it. */
  readonly badge?: HeadingBadge | undefined;
  readonly children: ReactNode;
  /** The sheet's; its parts get `<testID>-scroll`, `-header` and `-sheet`. */
  readonly testID: string;
}

/** An auth screen: the brand header, the demo notice while the mock answers, the heading, and the screen's content. */
export function AuthFrame({ tagline, title, description, badge, children, testID }: AuthFrameProps): ReactElement {
  return (
    <AuthSheet
      title={PRODUCT_NAME}
      tagline={tagline}
      mark={<BrandMark variant="tile" size="lg" live />}
      className="gap-5"
      testID={testID}
    >
      <DemoBanner />
      <AuthHeading title={title} description={description} badge={badge} />
      {children}
    </AuthSheet>
  );
}

interface AuthHeadingProps {
  readonly title: string;
  readonly description: string;
  readonly badge: HeadingBadge | undefined;
}

/** The heading at the top of the sheet, with its line of description. */
function AuthHeading({ title, description, badge }: AuthHeadingProps): ReactElement {
  if (badge === undefined) {
    return (
      <View className="gap-1">
        <Heading>{title}</Heading>
        <MutedText>{description}</MutedText>
      </View>
    );
  }
  const { tint, color } = BADGE_TINTS[badge.tone];
  return (
    <View className="items-center gap-1 pt-2">
      <View className={`mb-2 size-16 items-center justify-center rounded-full ${tint}`}>
        <Icon icon={badge.icon} size="lg" colorClassName={color} />
      </View>
      <Heading className="text-center">{title}</Heading>
      <MutedText className="text-center">{description}</MutedText>
    </View>
  );
}

/** A row of content centred under the form, such as "New here? Create an account". */
export function FrameFooter({ children }: { readonly children: ReactNode }): ReactElement {
  return <View className="items-center gap-2">{children}</View>;
}
