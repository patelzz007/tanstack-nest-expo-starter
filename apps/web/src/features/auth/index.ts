// The public entry of the auth feature: what the routes, the root route and the router use. Its application layer,
// hooks and components stay inside; a route renders a screen, and hands its loader's context to a query.
export { readPasskeys, readSession } from "./application/auth-queries";
export { AccountSecurityScreen, type AccountSecurityScreenProps } from "./account-security-screen";
export { AccountScreen, type AccountScreenProps } from "./account-screen";
export { AccountShell } from "./components/account-shell";
export { AuthFrame } from "./components/auth-frame";
export { ForgotPasswordScreen, type ForgotPasswordScreenProps } from "./forgot-password-screen";
export { startAuthGateway } from "./infrastructure/auth-gateway";
export { MagicLinkScreen, type MagicLinkScreenProps } from "./magic-link-screen";
export {
  type AuthSearch,
  AuthSearchSchema,
  ChallengeSearchSchema,
  EmailLinkSearchSchema,
  TokenSearchSchema,
} from "./models/auth-search";
export { RegisterScreen, type RegisterScreenProps } from "./register-screen";
export { ResetPasswordScreen, type ResetPasswordScreenProps } from "./reset-password-screen";
export { SignInScreen, type SignInScreenProps } from "./sign-in-screen";
export { TwoFactorScreen, type TwoFactorScreenProps } from "./two-factor-screen";
export { requireAccount, requireSignedIn, requireSignedOut } from "./utils/route-guards";
export { VerifyEmailScreen, type VerifyEmailScreenProps } from "./verify-email-screen";
