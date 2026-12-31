/** The profile is always the stack's first screen, even when a link opens another: going back lands on it. */
const ACCOUNT_STACK_SETTINGS = { anchor: "index" };

// Expo Router reads the stack's settings from this exact export name.
export { ACCOUNT_STACK_SETTINGS as unstable_settings };

// The account screens' stack, and its guard: features/auth/components/account-stack.tsx.
export { AccountStack as default } from "../../features/auth";
