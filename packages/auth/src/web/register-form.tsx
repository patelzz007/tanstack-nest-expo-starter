// The register form of web: name, email, a new password with its strength meter, and the terms and privacy checkbox
// with the app's links in its label; then the providers. Presentation only, like the sign-in form: `actions` in, the next
// step out through `onNextStep`. The answer is the same for an address that already has an account (its owner is told by
// email), so the form never says whether one exists.
import { type AuthProvider, type RegisterInput, RegisterSchema } from "@repo/contracts";
import { Checkbox } from "@repo/ui/components/checkbox";
import { Field, FieldError, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { FormShell } from "@repo/ui/components/form-shell";
import { ProviderButtons } from "@repo/ui/components/provider-buttons";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { type JSX, type ReactNode, useId } from "react";

import type { AuthStep } from "../application/auth-step";
import { AUTH_PROVIDERS, type AuthProviderInfo } from "../providers";
import { useAuthCommand } from "./auth-command";
import { useFormFeedback } from "./form-feedback";
import { NewPasswordField } from "./new-password-field";
import { TextField } from "./text-field";

/** What the register form can ask the app to do. */
export interface RegisterActions {
  readonly register: (input: RegisterInput) => Promise<AuthStep>;
  readonly signInWithProvider: (provider: AuthProvider) => Promise<AuthStep>;
}

/** The app's links to its terms and privacy pages, which the checkbox's label reads around. */
export interface TermsLinks {
  readonly terms: ReactNode;
  readonly privacy: ReactNode;
}

/** The form's own words. */
export interface RegisterFormCopy {
  readonly name: string;
  readonly email: string;
  readonly emailPlaceholder: string;
  readonly password: string;
  readonly passwordStrength: string;
  /** The checkbox's label around the two links. */
  readonly acceptTerms: (links: TermsLinks) => ReactNode;
  readonly submit: string;
  readonly submitting: string;
  readonly providers: string;
}

export const REGISTER_FORM_COPY: RegisterFormCopy = {
  name: "Full name",
  email: "Email",
  emailPlaceholder: "name@example.com",
  password: "Password",
  passwordStrength: "Password strength",
  acceptTerms: ({ terms, privacy }: TermsLinks): ReactNode => (
    <span>
      I accept the {terms} and {privacy}
    </span>
  ),
  submit: "Create account",
  submitting: "Creating account…",
  providers: "Or continue with",
};

export interface RegisterFormProps {
  readonly actions: RegisterActions;
  /** Every step but `error`: `verifyEmail` after registering, or what a provider answers. */
  readonly onNextStep: (step: AuthStep) => void;
  /** The app's link to its terms, such as `<Link to="/terms">terms</Link>`. */
  readonly termsLink: ReactNode;
  /** The app's link to its privacy policy. */
  readonly privacyLink: ReactNode;
  /** The providers to offer; none hides them. All six by default. */
  readonly providers?: readonly AuthProviderInfo[];
  readonly copy?: Partial<RegisterFormCopy>;
}

type RegisterField = "name" | "email" | "password" | "acceptTerms";
const FIELDS: readonly RegisterField[] = ["name", "email", "password", "acceptTerms"];

type Pending = { readonly action: "register" } | { readonly action: "provider"; readonly provider: AuthProvider };

/** The values as typed; the box starts unticked, which the schema refuses. */
interface RegisterValues {
  readonly name: string;
  readonly email: string;
  readonly password: string;
  readonly acceptTerms: boolean;
}

const EMPTY: RegisterValues = { name: "", email: "", password: "", acceptTerms: false };

/** Creates an account, or continues with a provider. Errors appear beside their field; what was typed stays. */
export function RegisterForm({
  actions,
  onNextStep,
  termsLink,
  privacyLink,
  providers = AUTH_PROVIDERS,
  copy,
}: RegisterFormProps): JSX.Element {
  const text: RegisterFormCopy = { ...REGISTER_FORM_COPY, ...copy };
  const feedback = useFormFeedback(FIELDS);
  const { pending, run } = useAuthCommand<Pending>(feedback, onNextStep);
  const termsId = useId();

  const form = useForm({
    defaultValues: EMPTY,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: RegisterSchema },
    onSubmitInvalid: ({ formApi }): void =>
      feedback.focusFirst((name: RegisterField): boolean => Boolean(formApi.getFieldMeta(name)?.errors.length)),
    onSubmit: async ({ value }): Promise<void> => {
      await run({ action: "register" }, () => actions.register(RegisterSchema.parse(value)));
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <FormShell
        error={feedback.formError}
        isLoading={pending?.action === "register"}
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
          <form.Field name="name">
            {(field): JSX.Element => (
              <TextField
                ref={feedback.inputRef("name")}
                label={text.name}
                name="name"
                autoComplete="name"
                value={field.state.value}
                errors={[...field.state.meta.errors, ...feedback.fieldErrors("name")]}
                onBlur={field.handleBlur}
                onChange={(event): void => {
                  field.handleChange(event.target.value);
                  feedback.clearField("name");
                }}
              />
            )}
          </form.Field>
          <form.Field name="email">
            {(field): JSX.Element => (
              <TextField
                ref={feedback.inputRef("email")}
                label={text.email}
                name="email"
                type="text"
                inputMode="email"
                autoComplete="email"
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
              <NewPasswordField
                ref={feedback.inputRef("password")}
                label={text.password}
                meterTitle={text.passwordStrength}
                name="password"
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
          <form.Field name="acceptTerms">
            {(field): JSX.Element => {
              const errors = [...field.state.meta.errors, ...feedback.fieldErrors("acceptTerms")];
              const invalid = errors.some((error): boolean => Boolean(error?.message));
              return (
                <Field data-invalid={invalid} className="gap-2">
                  <div className="flex items-start gap-3">
                    <Checkbox
                      ref={feedback.inputRef("acceptTerms")}
                      id={termsId}
                      name="acceptTerms"
                      className="mt-0.5"
                      checked={field.state.value}
                      aria-invalid={invalid}
                      aria-describedby={invalid ? `${termsId}-error` : undefined}
                      onCheckedChange={(checked: boolean): void => {
                        field.handleChange(checked);
                        feedback.clearField("acceptTerms");
                      }}
                      onBlur={field.handleBlur}
                    />
                    <FieldLabel htmlFor={termsId} className="font-normal">
                      {text.acceptTerms({ terms: termsLink, privacy: privacyLink })}
                    </FieldLabel>
                  </div>
                  <FieldError id={`${termsId}-error`} errors={errors} />
                </Field>
              );
            }}
          </form.Field>
        </FieldGroup>
      </FormShell>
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
