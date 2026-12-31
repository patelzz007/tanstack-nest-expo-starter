// @repo/auth: what every app's auth screens share, free of React, the DOM and React Native, so that it runs on a server,
// in a browser and on a phone. The React context is `@repo/auth/react`, the web form kit `@repo/auth/web/*`, and the
// tests' fake gateway `@repo/auth/testing`.
export * from "./adapters/local-auth-gateway";
export * from "./adapters/unconnected-auth-gateway";
export * from "./outcomes";
export type * from "./ports/account-gateway";
export type * from "./ports/auth-gateway";
export type * from "./ports/recovery-gateway";
export type * from "./ports/registration-gateway";
export type * from "./ports/session-reader";
export type * from "./ports/session-store";
export type * from "./ports/sign-in-gateway";
export * from "./application/session-state";
export * from "./application/accept-invite";
export * from "./application/account";
export * from "./application/auth-step";
export * from "./application/magic-link";
export * from "./application/messages";
export * from "./application/passkey";
export * from "./application/password-strength";
export * from "./application/provider";
export * from "./application/recovery";
export * from "./application/register";
export * from "./application/return-to";
export * from "./application/sign-in";
export * from "./application/two-factor";
export * from "./providers";
