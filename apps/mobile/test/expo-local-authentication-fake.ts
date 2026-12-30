// expo-local-authentication under Jest (jest.setup.ts mocks "expo-local-authentication" with this module): the phone's
// fingerprint or face sensor. A test says what the phone has (`setHardware`) and how the next prompts end
// (`answerNext`); a prompt nobody answered for is cancelled, as when the person closes it. Every prompt's options are
// recorded (`prompts`). Reset before every test, to a phone with an enrolled fingerprint.

import type { LocalAuthenticationError, LocalAuthenticationOptions, LocalAuthenticationResult } from "expo-local-authentication";

/** The values of the real enum, which the app passes through. */
export enum AuthenticationType {
  FINGERPRINT = 1,
  FACIAL_RECOGNITION = 2,
  IRIS = 3,
}

/** What the phone has. */
export interface Hardware {
  readonly hasSensor: boolean;
  readonly isEnrolled: boolean;
  readonly types: readonly AuthenticationType[];
}

const FINGERPRINT_PHONE: Hardware = { hasSensor: true, isEnrolled: true, types: [AuthenticationType.FINGERPRINT] };

let hardware: Hardware = FINGERPRINT_PHONE;
const answers: LocalAuthenticationResult[] = [];
const opened: (LocalAuthenticationOptions | undefined)[] = [];

/** In the place of `hasHardwareAsync`. */
export async function hasHardwareAsync(): Promise<boolean> {
  return hardware.hasSensor;
}

/** In the place of `isEnrolledAsync`. */
export async function isEnrolledAsync(): Promise<boolean> {
  return hardware.isEnrolled;
}

/** In the place of `supportedAuthenticationTypesAsync`. */
export async function supportedAuthenticationTypesAsync(): Promise<AuthenticationType[]> {
  return [...hardware.types];
}

/** In the place of `authenticateAsync`: the next answer a test gave, or a cancelled prompt. */
export async function authenticateAsync(options?: LocalAuthenticationOptions): Promise<LocalAuthenticationResult> {
  opened.push(options);
  return answers.shift() ?? { success: false, error: "user_cancel" };
}

/** The phone has `next` from now on. */
export function setHardware(next: Partial<Hardware>): void {
  hardware = { ...hardware, ...next };
}

/** The next prompts end with these, in order: `"success"`, or the error the OS reports. */
export function answerNext(...results: readonly ("success" | LocalAuthenticationError)[]): void {
  for (const result of results) answers.push(result === "success" ? { success: true } : { success: false, error: result });
}

/** The options of every prompt since the last reset. */
export function prompts(): readonly (LocalAuthenticationOptions | undefined)[] {
  return [...opened];
}

/** A phone with an enrolled fingerprint, and no answers waiting. */
export function reset(): void {
  hardware = FINGERPRINT_PHONE;
  answers.length = 0;
  opened.length = 0;
}
