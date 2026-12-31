// The public entry of the auth feature: what the routes, the root route, the router and the showcase use. Its
// application layer, hooks and components stay inside; a route renders a screen, and hands its loader's context to a
// query.
export { AcceptInviteScreen, type AcceptInviteScreenProps } from "./accept-invite-screen";
export { AccountSecurityScreen, type AccountSecurityScreenProps } from "./account-security-screen";
export { AccountScreen, type AccountScreenProps } from "./account-screen";
export { loadInvite, loadPasskeys, readSession } from "./application/auth-queries";
export { AccountShell } from "./components/account-shell";
export { AdminAuthLayout } from "./components/auth-shell";
export { CopyCodeButton, type CopyCodeButtonProps } from "./components/copy-code-button";
export { ForgotPasswordScreen, type ForgotPasswordScreenProps } from "./forgot-password-screen";
export { startAuthGateway } from "./infrastructure/auth-gateway";
export { MagicLinkScreen, type MagicLinkScreenProps } from "./magic-link-screen";
export {
  type AuthSearch,
  AuthSearchSchema,
  ChallengeSearchSchema,
  ForgotPasswordSearchSchema,
  MagicLinkSearchSchema,
  TokenSearchSchema,
} from "./models/auth-search";
export { NoAccessScreen, type NoAccessScreenProps } from "./no-access-screen";
export { ResetPasswordScreen, type ResetPasswordScreenProps } from "./reset-password-screen";
export { SignInScreen, type SignInScreenProps } from "./sign-in-screen";
export { TwoFactorScreen, type TwoFactorScreenProps } from "./two-factor-screen";
export { requireAdmin, requireChallenge, requireNoAdmin, requireRefusedAccount } from "./utils/guards";
