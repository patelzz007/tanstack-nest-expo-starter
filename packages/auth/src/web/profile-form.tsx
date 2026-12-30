// The profile on the account page: the name, and the email address used to sign in. A new address does not replace the
// old one at once: the person must open the link sent to it first, so the form goes back to the address in use and says
// where the link went.
import { ProfileSchema, type ProfileInput, type Session, type SessionUser } from "@repo/contracts";
import { Button } from "@repo/ui/components/button";
import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { type JSX, useState } from "react";

import { type AccountCommand, AccountSection, FormAlert, isFieldInvalid, settle, StatusMessage } from "./account-parts";
import { useFormFeedback } from "./form-feedback";
import { TextField } from "./text-field";

/** The words of the profile form. */
export interface ProfileFormLabels {
  readonly title: string;
  readonly description: string;
  readonly name: string;
  readonly email: string;
  /** Under the email address: what changing it involves. */
  readonly emailHint: string;
  /** Under the email address when it cannot be changed here: who changes it instead. */
  readonly emailReadOnlyHint: string;
  readonly submit: string;
  readonly pending: string;
}

/** The profile form's words in English. */
export const PROFILE_FORM_LABELS: ProfileFormLabels = {
  title: "Profile",
  description: "Your name, and the email address you sign in with.",
  name: "Full name",
  email: "Email",
  emailHint: "A new address takes effect once you open the link we send to it.",
  emailReadOnlyHint: "Your email address is changed for you elsewhere.",
  submit: "Save changes",
  pending: "Saving…",
};

export interface ProfileFormProps {
  /** Who is signed in, as the form starts. */
  readonly user: Pick<SessionUser, "name" | "email">;
  /** `updateProfile` from `@repo/auth`, with the app's gateway. */
  readonly updateProfile: AccountCommand<ProfileInput, Session>;
  /** After a save, with the session as it is now, so that the app can show the new name elsewhere. */
  readonly onDone?: (session: Session) => void;
  /** The session ended meanwhile: the app sends the person to sign in, with this message. */
  readonly onSignedOut: (message: string) => void;
  /**
   * Shows the email address without letting it be changed here, for an app that has no page to open the link a new
   * address is sent: the name is all a save changes.
   */
  readonly emailReadOnly?: boolean;
  readonly labels?: Partial<ProfileFormLabels>;
}

type ProfileField = keyof ProfileInput;

/** How a field that cannot be changed here looks, set by its `readonly` attribute in both themes. */
const READ_ONLY_FIELD = "read-only:cursor-default read-only:bg-muted read-only:text-muted-foreground dark:read-only:bg-muted";

/** The fields in the order they appear, which is the order the focus looks in. */
const FIELDS: readonly ProfileField[] = ["name", "email"];

/** Changes the name and the email address. Errors appear when the form is sent, then while typing. */
export function ProfileForm({
  user,
  updateProfile,
  onDone,
  onSignedOut,
  emailReadOnly = false,
  labels,
}: ProfileFormProps): JSX.Element {
  const text: ProfileFormLabels = { ...PROFILE_FORM_LABELS, ...labels };
  const feedback = useFormFeedback(FIELDS);
  const [status, setStatus] = useState<string | null>(null);
  // What is saved, which the form starts from and goes back to; kept here so that a save shows at once, before the app
  // hands in the new session, if it ever does.
  const [saved, setSaved] = useState<ProfileInput>({ name: user.name, email: user.email });

  const form = useForm({
    defaultValues: saved,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ProfileSchema },
    onSubmitInvalid: ({ formApi }): void => {
      feedback.focusFirst((name: ProfileField): boolean => isFieldInvalid(formApi.getFieldMeta(name)));
    },
    onSubmit: async ({ value, formApi }): Promise<void> => {
      feedback.clear();
      setStatus(null);
      // A read-only address is sent as saved, whatever the field holds, so that no change of address can start here.
      const input: ProfileInput = emailReadOnly ? { ...value, email: saved.email } : value;
      settle(await updateProfile(ProfileSchema.parse(input)), {
        onDone: (session: Session, message: string): void => {
          // The address in use: a new one only takes over once its link is opened.
          const values: ProfileInput = { name: session.user.name, email: session.user.email };
          setSaved(values);
          formApi.reset(values);
          setStatus(message);
          onDone?.(session);
        },
        onError: feedback.show,
        onSignedOut,
      });
    },
  });
  const isSubmitting = useStore(form.store, (state): boolean => state.isSubmitting);

  return (
    <AccountSection title={text.title} description={text.description}>
      <FormAlert message={feedback.formError} />
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event): void => {
          event.preventDefault();
          // Enter in a field while a save is on its way sends nothing more.
          if (!form.state.isSubmitting) void form.handleSubmit();
        }}
      >
        <form.Field name="name">
          {({ state, handleChange, handleBlur }): JSX.Element => (
            <TextField
              ref={feedback.inputRef("name")}
              label={text.name}
              name="name"
              autoComplete="name"
              value={state.value}
              errors={state.meta.errors}
              onBlur={handleBlur}
              onChange={(event): void => handleChange(event.target.value)}
            />
          )}
        </form.Field>
        <form.Field name="email">
          {({ state, handleChange, handleBlur }): JSX.Element => (
            <TextField
              ref={feedback.inputRef("email")}
              label={text.email}
              description={emailReadOnly ? text.emailReadOnlyHint : text.emailHint}
              readOnly={emailReadOnly}
              // Styled from the attribute itself, so the look cannot drift from the behaviour: muted, with no caret, yet
              // still focusable and read out with its label and hint, which a disabled field may not be.
              className={emailReadOnly ? READ_ONLY_FIELD : undefined}
              name="email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              value={state.value}
              errors={state.meta.errors}
              onBlur={handleBlur}
              onChange={(event): void => handleChange(event.target.value)}
            />
          )}
        </form.Field>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={isSubmitting}>
            {isSubmitting ? text.pending : text.submit}
          </Button>
          <StatusMessage message={status} />
        </div>
      </form>
    </AccountSection>
  );
}
