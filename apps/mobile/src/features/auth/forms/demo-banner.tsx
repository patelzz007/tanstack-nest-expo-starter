// The notice that the phone signs in against the demo gateway, not a server (#26 review R1): accounts are not real and
// no email is sent. Every auth and account screen shows it while the mode is `mock`, and it stays: it has no close
// button, so a demo can never pass for the real thing. When the API answers (#41) the mode is `live` and it goes.
//
// It looks like the kit's warning Alert but is not one: an Alert is a live region with the `summary` role, which
// screen readers announce when it appears. This notice is the same on every screen, so it is read where it sits
// instead, and the `summary` role stays free for the screen's own news ("We sent the link again").
import { alertIconVariants, alertTextVariants, alertVariants } from "@repo/ui-native/components/alert";
import { Icon } from "@repo/ui-native/components/icon";
import { BodyText } from "@repo/ui-native/components/text";
import FlaskConicalIcon from "lucide-react-native/icons/flask-conical";
import type { ReactElement } from "react";
import { View } from "react-native";

import { useAuthMode } from "../application/auth-queries";

/** What the notice says, the same words as on web and admin. */
export const DEMO_BANNER_MESSAGE = "Demo sign-in: accounts are not real and no email is sent.";

/** The demo notice while the mock gateway answers, or nothing against a real API. */
export function DemoBanner(): ReactElement | null {
  if (useAuthMode() !== "mock") return null;
  return (
    <View accessible className={alertVariants({ tone: "warning" })} testID="demo-banner">
      <Icon icon={FlaskConicalIcon} size="md" colorClassName={alertIconVariants({ tone: "warning" })} />
      <BodyText className={`flex-1 ${alertTextVariants({ tone: "warning" })}`}>{DEMO_BANNER_MESSAGE}</BodyText>
    </View>
  );
}
