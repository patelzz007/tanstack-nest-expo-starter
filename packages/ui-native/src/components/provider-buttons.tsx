// The "Or continue with" block of the mobile sign-in screens (the web kit's
// `ProviderButtons`): a labelled divider, then one outline button per provider,
// two to a row, each with its logo and its name written out (a logo alone is
// not a label). A lone last button takes the whole row. It goes below the
// form's main action.
//
// Data-agnostic and controlled: the app passes the providers (id, name and
// glyph data), the divider's copy, what a press does and which sign-in is
// under way. Nothing here knows a provider.
//
// While one provider's sign-in is under way (`pendingId`), its button shows a
// spinner in place of its logo and announces busy, and the others wait, so a
// second press cannot start a second sign-in. `disabled` turns every button off
// (while the form above is being sent).

import * as React from "react";
import { View, type ViewInstance } from "react-native";

import { cn } from "../lib/cn";
import type { ValueHandler } from "../lib/value-handler";
import { Button } from "./button";
import { ProviderLogo, type SvgGlyph } from "./provider-logo";
import { Separator } from "./separator";
import { MutedText } from "./text";

/** Buttons side by side in one row. */
const BUTTONS_PER_ROW = 2;

/** One provider a person can continue with. */
export interface ProviderButtonItem<TId extends string> {
  /** What `onSelect` receives ("google"). Also the button's key. */
  readonly id: TId;
  /** The provider's name, written on its button ("Google"). */
  readonly label: string;
  /** The provider's logo as glyph data. */
  readonly glyph: SvgGlyph;
}

export interface ProviderButtonsProps<TId extends string> {
  /** The divider's text ("Or continue with"). */
  readonly label: string;
  /** The providers, in the order they are shown: left to right, then down. */
  readonly providers: readonly ProviderButtonItem<TId>[];
  /** Called with a provider's `id` when its button is pressed. */
  readonly onSelect: ValueHandler<TId>;
  /** The provider whose sign-in is under way: its button shows a spinner and the others wait. */
  readonly pendingId?: NoInfer<TId> | null | undefined;
  /** Turns every button off (while the form above is being sent). */
  readonly disabled?: boolean | undefined;
  /** Extra classes for the block, merged last (spacing: `mt-2`). */
  readonly className?: string | undefined;
  /** On the block; each button takes `<testID>-<id>`. */
  readonly testID?: string | undefined;
}

/** `ProviderButtons` keeps its provider id type through `memo` and `forwardRef`. */
export interface ProviderButtonsComponent {
  <TId extends string>(props: ProviderButtonsProps<TId> & React.RefAttributes<ViewInstance>): React.ReactNode;
  displayName?: string | undefined;
}

/** The providers in rows of `BUTTONS_PER_ROW`, in order; the last row may hold fewer. */
export function providerRows<TItem>(items: readonly TItem[]): TItem[][] {
  const rows: TItem[][] = [];
  for (const item of items) {
    const row = rows.at(-1);
    if (row === undefined || row.length === BUTTONS_PER_ROW) {
      rows.push([item]);
    } else {
      row.push(item);
    }
  }
  return rows;
}

export const ProviderButtons: ProviderButtonsComponent = React.memo(
  React.forwardRef(function ProviderButtons(
    { label, providers, onSelect, pendingId = null, disabled = false, className, testID }: ProviderButtonsProps<string>,
    ref: React.ForwardedRef<ViewInstance>,
  ): React.JSX.Element {
    const busy = pendingId !== null;
    return (
      <View ref={ref} testID={testID} className={cn("gap-4", className)}>
        <View className="flex-row items-center gap-3">
          <Separator className="w-auto flex-1" />
          <MutedText>{label}</MutedText>
          <Separator className="w-auto flex-1" />
        </View>
        <View className="gap-2">
          {providerRows(providers).map((row: ProviderButtonItem<string>[]): React.JSX.Element => (
            <View
              key={row.map((provider: ProviderButtonItem<string>): string => provider.id).join(" ")}
              className="flex-row gap-2"
            >
              {row.map((provider: ProviderButtonItem<string>): React.JSX.Element => {
                const pending = provider.id === pendingId;
                return (
                  <Button
                    key={provider.id}
                    label={provider.label}
                    variant="outline"
                    className="flex-1"
                    loading={pending}
                    disabled={disabled || (busy && !pending)}
                    leading={pending ? null : <ProviderLogo glyph={provider.glyph} />}
                    onPress={(): void => {
                      onSelect(provider.id);
                    }}
                    testID={testID === undefined ? undefined : `${testID}-${provider.id}`}
                  />
                );
              })}
            </View>
          ))}
        </View>
      </View>
    );
  }),
);
