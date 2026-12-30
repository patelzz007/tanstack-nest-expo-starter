// The frame of the admin app's sign-in pages: the shared auth layout, with the admin app's own brand panel copy.
import { PROJECT_DISPLAY_NAME } from "@repo/tokens/project-identity";
import { AuthLayout, type AuthLayoutPoint } from "@repo/ui/components/auth-layout";
import { ThemeToggleButton, type ThemeToggleButtonLabels } from "@repo/ui/components/theme-toggle-button";
import { KeyRoundIcon, ShieldCheckIcon, ZapIcon } from "lucide-react";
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
const THEME_TOGGLE_LABELS: ThemeToggleButtonLabels = {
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
  readonly title: string;
  /** One line under the title, saying what the page is for. */
  readonly description: ReactNode;
}

/** The page's one `h1`, centred over its form, with the line that explains it. */
export function AuthHeading({ title, description }: AuthHeadingProps): ReactElement {
  return (
    <div className="flex flex-col gap-2 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
