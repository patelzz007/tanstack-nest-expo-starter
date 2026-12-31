// The pieces every auth screen is built from: the frame with its heading, its fields and "Check your email".

import { fireEvent, render, screen, within } from "@testing-library/react-native";
import KeyRoundIcon from "lucide-react-native/icons/key-round";
import type { ReactElement, ReactNode } from "react";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { AuthStep } from "../../../src/features/auth/application/auth-commands";
import type { AuthRuntime } from "../../../src/features/auth/application/auth-runtime";
import { AuthRuntimeProvider } from "../../../src/features/auth/application/auth-runtime-provider";
import { PasswordField } from "../../../src/features/auth/components/auth-fields";
import { AuthFrame, PRODUCT_NAME } from "../../../src/features/auth/components/auth-frame";
import { EmailSent } from "../../../src/features/auth/components/email-sent";
import { instantRuntime } from "../auth-harness";

/** A phone's window, so that the safe area renders at once. */
const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };

/** Renders `children` as the app's root would. */
async function renderInApp(children: ReactNode, runtime: AuthRuntime = instantRuntime()): Promise<void> {
  const wrapper = ({ children: content }: { readonly children: ReactNode }): ReactElement => (
    <SafeAreaProvider initialMetrics={METRICS}>
      <AuthRuntimeProvider runtime={runtime}>{content}</AuthRuntimeProvider>
    </SafeAreaProvider>
  );
  await render(<>{children}</>, { wrapper });
}

describe("the auth frame", () => {
  it("names the product in the header, and the screen in a heading", async () => {
    await renderInApp(
      <AuthFrame tagline="Almost there." title="Choose a new password" description="Pick one." testID="frame">
        <Text>Form</Text>
      </AuthFrame>,
    );

    expect(within(screen.getByTestId("frame-header")).getByText(PRODUCT_NAME)).toBeOnTheScreen();
    expect(screen.getByText("Almost there.")).toBeOnTheScreen();
    expect(within(screen.getByTestId("frame-sheet")).getByRole("header", { name: "Choose a new password" })).toBeOnTheScreen();
    expect(screen.getByText("Form")).toBeOnTheScreen();
  });

  it("centres the heading under an icon for a screen about one moment", async () => {
    await renderInApp(
      <AuthFrame
        tagline="Let us get you back in."
        title="Forgot your password?"
        description="We will send a link."
        badge={{ icon: KeyRoundIcon, tone: "warning" }}
        testID="frame"
      >
        <Text>Form</Text>
      </AuthFrame>,
    );

    expect(screen.getByRole("header", { name: "Forgot your password?" })).toHaveProp(
      "className",
      expect.stringContaining("text-center"),
    );
  });
});

describe("the fields", () => {
  it("ask the password manager for the saved password, or to suggest a new one", async () => {
    const field = { value: "", onChange: jest.fn(), onBlur: jest.fn(), error: undefined, inputRef: jest.fn() };
    await renderInApp(
      <>
        <PasswordField {...field} label="Password" purpose="current" />
        <PasswordField {...field} label="New password" purpose="new" error="Use at least 15 characters" />
      </>,
    );

    expect(screen.getByLabelText("Password")).toHaveProp("autoComplete", "current-password");
    expect(screen.getByLabelText("New password")).toHaveProp("autoComplete", "new-password");
    expect(screen.getByRole("button", { name: "Show new password" })).toBeOnTheScreen();
    expect(screen.getByRole("alert")).toHaveTextContent("Use at least 15 characters");
  });
});

describe("the check-your-email screen", () => {
  it("says when sending again fails, and offers nothing it cannot do", async () => {
    const resend = jest.fn(async (): Promise<AuthStep> => ({ kind: "error", message: "Too many attempts." }));
    await renderInApp(
      <EmailSent
        tagline="One more step."
        message="Sent."
        resentMessage="Sent again."
        resend={resend}
        footer={null}
        testID="sent"
      />,
    );

    await fireEvent.press(screen.getByRole("button", { name: "Send it again" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts.");
    expect(screen.queryByRole("button", { name: "Open the link" })).toBeNull();
  });

  it("offers no resend without an address", async () => {
    await renderInApp(
      <EmailSent
        tagline="One more step."
        message="Sent."
        resentMessage="Sent again."
        resend={undefined}
        footer={null}
        testID="sent"
      />,
    );

    expect(screen.queryByRole("button", { name: "Send it again" })).toBeNull();
  });
});
