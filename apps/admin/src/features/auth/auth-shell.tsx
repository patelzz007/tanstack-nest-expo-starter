// The frame of the admin app's sign-in pages: the shared auth layout, with the admin app's own brand panel copy.
import { PROJECT_DISPLAY_NAME } from "@repo/tokens/project-identity";
import { AuthLayout, type AuthLayoutPoint } from "@repo/ui/components/auth-layout";
import { ThemeToggleButton, type ThemeToggleButtonLabels } from "@repo/ui/components/theme-toggle-button";
import { Link } from "@tanstack/react-router";
import { ArrowLeftIcon, KeyRoundIcon, ShieldCheckIcon, ZapIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

/** The year of the copyright line. Fixed, as on the web app, so the server and the browser never render different years. */
const COPYRIGHT_YEAR = 2026;

/** What the brand panel says about the admin app: who gets in, and how. */
const ADMIN_POINTS: readonly AuthLayoutPoint[] = [
  {
    icon: <ShieldCheckIcon />,
    tone: "success",
    title: "Invitation only",
    description: "Admins are invited, never self-registered.",
  },
  { icon: <KeyRoundIcon />, tone: "warning", title: "Two-factor", description: "Add a second step to your sign-in." },
  { icon: <ZapIcon />, tone: "info", title: "One workspace", description: "Components, content and settings together." },
];

/** The theme toggle's names: each says which theme a press moves to. */
export const THEME_TOGGLE_LABELS: ThemeToggleButtonLabels = {
  unresolved: "Change the theme",
  switchTo: { light: "Switch to the light theme", dark: "Switch to the dark theme", nord: "Switch to the Nord theme" },
};

/** Wraps every admin sign-in page. */
export function AdminAuthLayout({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <AuthLayout
      brandName={PROJECT_DISPLAY_NAME}
      headline="Run your product from one place."
      points={ADMIN_POINTS}
      footer={`© ${COPYRIGHT_YEAR} ${PROJECT_DISPLAY_NAME}`}
      themeToggle={<ThemeToggleButton labels={THEME_TOGGLE_LABELS} />}
    >
      {children}
    </AuthLayout>
  );
}

export interface AuthHeadingProps {
  /** The page's `h1`, such as "Sign in to admin". */
  readonly title: string;
  /** One line under the title, saying what the page is for. */
  readonly description: ReactNode;
  /** A decorative icon above the title, for the pages of a step such as "Two-factor authentication". */
  readonly icon?: ReactNode;
}

/** The page's one `h1`, centred over its form, with the line that explains it. */
export function AuthHeading({ title, description, icon }: AuthHeadingProps): ReactElement {
  return (
    <header className="flex flex-col items-center gap-2 text-center">
      {icon === undefined ? null : (
        <span aria-hidden="true" className="mb-2 flex [&_svg]:size-10">
          {icon}
        </span>
      )}
      <h1 className="text-2xl font-medium tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </header>
  );
}

/** The way back from a step of signing in to its first page, keeping the page to return to. */
export function BackToSignIn({ returnTo }: { readonly returnTo: string | undefined }): ReactElement {
  return (
    <Link
      to="/auth/login"
      search={{ returnTo }}
      className="inline-flex items-center justify-center gap-2 self-center text-sm font-medium text-link underline-offset-4 hover:underline"
    >
      <ArrowLeftIcon aria-hidden="true" className="size-4" />
      Back to sign in
    </Link>
  );
}
