// What the auth screens show that needs no gateway: the sign-in providers with their logos, and the password meter's
// reading. Both come from @repo/auth, so the phone shows what web and admin show; the screens take them from here, as
// they take everything else of the feature.
export {
  AUTH_PROVIDERS,
  type AuthProviderInfo,
  type PasswordStrength,
  type PasswordStrengthLevel,
  passwordStrength,
} from "@repo/auth";
