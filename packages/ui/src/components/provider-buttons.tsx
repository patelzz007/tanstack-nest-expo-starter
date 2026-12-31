// The "Or continue with" block of the sign-in screens: a labelled divider, then one outline button per provider, two to a
// row, each with its logo and its name written out (a logo alone is not a label). It goes below the form's main action.
// It knows no provider: the app passes the list, the copy and what a press does.
import { Button } from "@repo/ui/components/button";
import { FieldSeparator } from "@repo/ui/components/field";
import { ProviderLogo, type SvgGlyph } from "@repo/ui/components/provider-logo";
import { cn } from "cn";
import * as React from "react";

/** One provider a person can continue with. */
export interface ProviderButtonItem<Id extends string> {
  /** What `onSelect` receives, such as `"google"`. Also the button's key. */
  readonly id: Id;
  /** The provider's name, written on its button, such as "Google". */
  readonly label: string;
  /** The provider's logo as glyph data. */
  readonly glyph: SvgGlyph;
}

export interface ProviderButtonsProps<Id extends string> extends Omit<React.ComponentProps<"div">, "children" | "onSelect"> {
  /** The divider's text, such as "Or continue with". It also names the group of buttons. */
  readonly label: string;
  /** The providers, in the order they are shown: left to right, then down. */
  readonly providers: readonly ProviderButtonItem<Id>[];
  /** Called with a provider's `id` when its button is pressed. */
  readonly onSelect: (id: Id) => void;
  /** The provider whose sign-in is under way: its button shows a spinner and the others wait. */
  readonly pendingId?: Id | null;
  /** Turns every button off, such as while the form above is being sent. */
  readonly disabled?: boolean;
}

/**
 * A labelled divider over the providers' buttons, two per row (a lone last one takes the whole row). Each button is named by
 * the provider's written name, inside a group named by the divider.
 */
export function ProviderButtons<Id extends string>({
  label,
  providers,
  onSelect,
  pendingId = null,
  disabled = false,
  className,
  ...props
}: ProviderButtonsProps<Id>): React.JSX.Element {
  const labelId = React.useId();
  const busy = pendingId !== null;
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      data-slot="provider-buttons"
      className={cn("flex flex-col gap-6", className)}
      {...props}
    >
      <FieldSeparator>
        <span id={labelId}>{label}</span>
      </FieldSeparator>
      <ul className="grid grid-cols-2 gap-2">
        {providers.map((provider: ProviderButtonItem<Id>): React.JSX.Element => {
          const pending = provider.id === pendingId;
          return (
            <li key={provider.id} className="flex last:odd:col-span-2">
              <Button
                variant="outline"
                size="lg"
                className="w-full bg-card"
                loading={pending}
                disabled={disabled || (busy && !pending)}
                onClick={(): void => {
                  onSelect(provider.id);
                }}
              >
                {pending ? null : <ProviderLogo glyph={provider.glyph} />}
                {provider.label}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
