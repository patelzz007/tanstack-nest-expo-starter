"use client";

// One icon button that moves to the next theme (light → dark → Nord → light) through `useThemeToggle`, so it animates and
// cycles exactly like the `D` hotkey. The icon shows the theme on screen; the accessible name says the theme a press moves
// to, because that is what the button does. The copy comes from the app.
import { THEME_NAMES, nextThemeName, type ThemeName } from "@repo/tokens";
import { Button, type ButtonProps } from "@repo/ui/components/button";
import { useIsClient } from "@repo/ui/hooks/use-is-client";
import { useThemeToggle } from "@repo/ui/hooks/use-theme-toggle";
import { cn } from "cn";
import { MoonIcon, SnowflakeIcon, SunIcon, SunMoonIcon, type LucideIcon } from "lucide-react";
import * as React from "react";

/** The button's names. */
export interface ThemeToggleButtonLabels {
  /** The name while the theme is not known yet (the server render and hydration), such as "Change theme". */
  readonly unresolved: string;
  /** The name for each theme a press can move to, such as `{ light: "Switch to light theme", dark: …, nord: … }`. */
  readonly switchTo: Readonly<Record<ThemeName, string>>;
}

export interface ThemeToggleButtonProps extends Omit<ButtonProps, "children" | "onClick" | "aria-label"> {
  readonly labels: ThemeToggleButtonLabels;
}

/** The icon for each theme on screen, in a tone that reads on the form's surface. */
const THEME_ICONS: Readonly<Record<ThemeName, { readonly Icon: LucideIcon; readonly tone: string }>> = {
  light: { Icon: SunIcon, tone: "text-warning" },
  dark: { Icon: MoonIcon, tone: "text-info" },
  nord: { Icon: SnowflakeIcon, tone: "text-info" },
};

/** The theme on screen as one of the token themes, or `undefined` before it is known. */
function knownTheme(resolvedTheme: string | undefined): ThemeName | undefined {
  return THEME_NAMES.find((name: ThemeName): boolean => name === resolvedTheme);
}

/**
 * A ghost icon button that moves to the next theme with the theme reveal, starting from itself. It renders the same neutral
 * button on the server and during hydration, so the markup never mismatches, then shows the theme on screen.
 */
export const ThemeToggleButton = React.forwardRef<HTMLElement, ThemeToggleButtonProps>(function ThemeToggleButton(
  { labels, variant = "ghost", size = "icon", className, ...props },
  ref,
): React.JSX.Element {
  const isClient = useIsClient();
  const { resolvedTheme, toggleTheme } = useThemeToggle();
  const theme = isClient ? knownTheme(resolvedTheme) : undefined;
  const name = theme === undefined ? labels.unresolved : labels.switchTo[nextThemeName(theme)];
  const icon = theme === undefined ? { Icon: SunMoonIcon, tone: "text-muted-foreground" } : THEME_ICONS[theme];

  return (
    <Button
      ref={ref}
      data-slot="theme-toggle-button"
      data-theme={theme}
      variant={variant}
      size={size}
      aria-label={name}
      title={name}
      className={className}
      onClick={(event: React.MouseEvent<HTMLElement>): void => {
        toggleTheme(event.currentTarget);
      }}
      {...props}
    >
      <icon.Icon aria-hidden="true" className={cn("size-5", icon.tone)} />
    </Button>
  );
});
