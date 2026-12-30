// The sign-in form of web and admin: email and password, then "Email me a link" and "Use a passkey", then the providers.
// It is presentation only. What each button does comes in as `actions` (the app's application layer, which calls the
// gateway), and where to go next goes out through `onNextStep`: the form never navigates and knows no router. Its heading,
// its links and the page around it are the app's.
import { type AuthProvider, type MagicLinkInput, MagicLinkSchema, type SignInInput, SignInSchema } from "@repo/contracts";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { FieldGroup } from "@repo/ui/components/field";
import { FormShell } from "@repo/ui/components/form-shell";
import { PasswordField } from "@repo/ui/components/password-field";
import { ProviderButtons } from "@repo/ui/components/provider-buttons";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { FingerprintIcon, MailIcon } from "lucide-react";
import type { JSX, ReactNode } from "react";

import type { AuthStep } from "../application/auth-step";
import { AUTH_PROVIDERS, type AuthProviderInfo } from "../providers";
import { useAuthCommand } from "./auth-command";
import { useFormFeedback } from "./form-feedback";
import { TextField } from "./text-field";

/** What the sign-in form can ask the app to do. Each answers with the next step; none navigates. */
export interface SignInActions {
  readonly signIn: (input: SignInInput) => Promise<AuthStep>;
  readonly requestMagicLink: (input: MagicLinkInput) => Promise<AuthStep>;
  readonly signInWithPasskey: () => Promise<AuthStep>;
  readonly signInWithProvider: (provider: AuthProvider) => Promise<AuthStep>;
}

/** The form's own words. Outcome messages come from `AUTH_MESSAGES` through the actions' steps. */
export interface SignInFormCopy {
  readonly email: string;
  readonly emailPlaceholder: string;
  readonly password: string;
  readonly submit: string;
  readonly submitting: string;
  readonly emailLink: string;
  readonly passkey: string;
  /** The divider over the provider buttons, which also names their group. */
  readonly providers: string;
}

export const SIGN_IN_FORM_COPY: SignInFormCopy = {
  email: "Email",
  emailPlaceholder: "name@example.com",
  password: "Password",
  submit: "Sign in",
  submitting: "Signing in…",
  emailLink: "Email me a link",
  passkey: "Use a passkey",
  providers: "Or continue with",
};

export interface SignInFormProps {
  readonly actions: SignInActions;
  /** Every step but `error`, which the form shows itself: the app navigates or redirects. */
  readonly onNextStep: (step: AuthStep) => void;
  /** At the end of the password label's row: the app's "Forgot password?" link. */
  readonly forgotPassword?: ReactNode;
  /** A calm message above the form, such as "Your password is changed. Sign in with the new one." */
  readonly notice?: string;
  /** The email to start with, such as the one a person just reset the password of. */
  readonly defaultEmail?: string;
  /** The providers to offer, in order; none hides the divider and the buttons. All six by default. */
  readonly providers?: readonly AuthProviderInfo[];
  readonly copy?: Partial<SignInFormCopy>;
}

type SignInField = "email" | "password";
const FIELDS: readonly SignInField[] = ["email", "password"];

/** What is under way. Only one thing at a time: a second press waits for the first to answer. */
type Pending =
  | { readonly action: "password" | "link" | "passkey" }
  | { readonly action: "provider"; readonly provider: AuthProvider };

/**
 * Signs in with a password, an emailed link, a passkey or a provider. Errors appear beside their field, or above the form
 * when they concern it all (a wrong password never says which of the two was wrong). What was typed stays.
 */
export function SignInForm({
  actions,
  onNextStep,
  forgotPassword,
  notice,
  defaultEmail = "",
  providers = AUTH_PROVIDERS,
  copy,
}: SignInFormProps): JSX.Element {
  const text: SignInFormCopy = { ...SIGN_IN_FORM_COPY, ...copy };
  const feedback = useFormFeedback(FIELDS);
  const { pending, run } = useAuthCommand<Pending>(feedback, onNextStep);

  const form = useForm({
    defaultValues: { email: defaultEmail, password: "" },
    // Complains when the form is sent, and from then on while typing.
    validationLogic: revalidateLogic(),
    validators: { onDynamic: SignInSchema },
    onSubmitInvalid: ({ formApi }): void =>
      feedback.focusFirst((name: SignInField): boolean => Boolean(formApi.getFieldMeta(name)?.errors.length)),
    onSubmit: async ({ value }): Promise<void> => {
      await run({ action: "password" }, () => actions.signIn(SignInSchema.parse(value)));
    },
  });

  /** Emails a sign-in link to the address typed, which is all it needs. */
  const emailLink = (): void => {
    const parsed = MagicLinkSchema.safeParse({ email: form.getFieldValue("email") });
    if (parsed.success) {
      void run({ action: "link" }, () => actions.requestMagicLink(parsed.data));
      return;
    }
    for (const issue of parsed.error.issues.slice(0, 1)) feedback.show({ message: issue.message, field: "email" });
  };

  return (
    <div className="flex flex-col gap-6">
      {notice === undefined ? null : (
        <Alert variant="info" role="status" size="sm">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}
      <FormShell
        error={feedback.formError}
        isLoading={pending?.action === "password"}
        submitLabel={text.submit}
        loadingLabel={text.submitting}
        submitClassName="h-11 text-base"
        onSubmit={(event): void => {
          event.preventDefault();
          if (form.state.isSubmitting) return;
          void form.handleSubmit();
        }}
      >
        <FieldGroup className="gap-5">
          <form.Field name="email">
            {(field): JSX.Element => (
              <TextField
                ref={feedback.inputRef("email")}
                label={text.email}
                name="email"
                type="text"
                inputMode="email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={text.emailPlaceholder}
                value={field.state.value}
                errors={[...field.state.meta.errors, ...feedback.fieldErrors("email")]}
                onBlur={field.handleBlur}
                onChange={(event): void => {
                  field.handleChange(event.target.value);
                  feedback.clearField("email");
                }}
              />
            )}
          </form.Field>
          <form.Field name="password">
            {(field): JSX.Element => (
              <PasswordField
                ref={feedback.inputRef("password")}
                label={text.password}
                labelAction={forgotPassword}
                name="password"
                autoComplete="current-password"
                value={field.state.value}
                errors={[...field.state.meta.errors, ...feedback.fieldErrors("password")]}
                onBlur={field.handleBlur}
                onChange={(event): void => {
                  field.handleChange(event.target.value);
                  feedback.clearField("password");
                }}
              />
            )}
          </form.Field>
        </FieldGroup>
      </FormShell>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          size="lg"
          loading={pending?.action === "link"}
          disabled={pending !== null}
          onClick={emailLink}
        >
          {pending?.action === "link" ? null : <MailIcon aria-hidden className="text-info" />}
          {text.emailLink}
        </Button>
        <Button
          variant="secondary"
          size="lg"
          loading={pending?.action === "passkey"}
          disabled={pending !== null}
          onClick={(): void => void run({ action: "passkey" }, actions.signInWithPasskey)}
        >
          {pending?.action === "passkey" ? null : <FingerprintIcon aria-hidden className="text-success" />}
          {text.passkey}
        </Button>
      </div>
      {providers.length === 0 ? null : (
        <ProviderButtons
          label={text.providers}
          providers={providers}
          pendingId={pending?.action === "provider" ? pending.provider : null}
          disabled={pending !== null}
          onSelect={(provider: AuthProvider): void =>
            void run({ action: "provider", provider }, () => actions.signInWithProvider(provider))
          }
        />
      )}
    </div>
  );
}
