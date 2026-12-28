import { THEME_NAMES } from "@repo/tokens";
import { useThemeToggle } from "@repo/ui/hooks/use-theme-toggle";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import * as React from "react";
import { z } from "zod";

/** Pressing this key (no modifiers, outside a text field) moves to the next theme: light → dark → Nord. */
const THEME_TOGGLE_HOTKEY = "d";

/** The themes next-themes may put on `<html>` (one class each), plus `system` (it resolves to light or dark). */
const THEMES: string[] = [...THEME_NAMES];

/**
 * Light, dark and Nord (`@repo/tokens`), or following the system. Each theme is one class on
 * `<html>`; the `dark:` variant and `color-scheme` are set in CSS rather than by next-themes.
 *
 * `next-themes` injects a blocking inline `<script>` against a theme flash, which React 19 warns
 * about if it re-renders on the client.
 */
function ThemeProvider({ children, ...props }: React.ComponentProps<typeof NextThemesProvider>): React.JSX.Element {
  return (
    <NextThemesProvider
      attribute="class"
      themes={THEMES}
      defaultTheme="system"
      enableSystem
      enableColorScheme={false}
      disableTransitionOnChange
      {...props}
    >
      <ThemeHotkey />
      {children}
    </NextThemesProvider>
  );
}

const TYPING_TAGS: ReadonlySet<string> = new Set(["INPUT", "TEXTAREA", "SELECT"]);

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || TYPING_TAGS.has(target.tagName));
}

/** Some synthetic or polyfilled events reach the listener without a `key`. */
const KeyedEventSchema = z.object({ key: z.string() });

function ThemeHotkey(): null {
  const { toggleTheme } = useThemeToggle();

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.defaultPrevented || event.repeat) {
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const keyed = KeyedEventSchema.safeParse(event);
      if (!keyed.success || keyed.data.key.toLowerCase() !== THEME_TOGGLE_HOTKEY) {
        return;
      }

      if (isTypingTarget(event.target)) {
        return;
      }

      toggleTheme();
    }

    window.addEventListener("keydown", onKeyDown);
    return (): void => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [toggleTheme]);

  return null;
}

export { ThemeProvider };
