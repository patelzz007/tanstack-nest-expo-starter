// expo-secure-store under Jest (jest.setup.ts mocks "expo-secure-store" with this module): the phone's keychain or
// keystore, as a map from key to value. It is reset before every test and kept between two renders of one test, as a
// phone keeps it when the app is closed and opened again. A test can make the next call of one kind fail
// (`failNext`), as a keystore whose key was invalidated does, and read the options every call was made with (`calls`).

import type { KeychainAccessibilityConstant, SecureStoreOptions } from "expo-secure-store";

/** The kinds of call the app makes. */
export type SecureStoreCall = "get" | "set" | "delete";

/** One call, as the app made it. */
export interface RecordedCall {
  readonly kind: SecureStoreCall;
  readonly key: string;
  readonly options: SecureStoreOptions | undefined;
}

// The native module provides the real numbers. Any distinct ones do here: the app only passes them through.
export const AFTER_FIRST_UNLOCK: KeychainAccessibilityConstant = 0;
export const AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: KeychainAccessibilityConstant = 1;
export const WHEN_UNLOCKED: KeychainAccessibilityConstant = 2;
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY: KeychainAccessibilityConstant = 3;
export const WHEN_PASSCODE_SET_THIS_DEVICE_ONLY: KeychainAccessibilityConstant = 4;

const values = new Map<string, string>();
const failures = new Map<SecureStoreCall, Error>();
const recorded: RecordedCall[] = [];

/** Records a call, and rejects with the failure a test asked for, once. */
function enter(kind: SecureStoreCall, key: string, options: SecureStoreOptions | undefined): Error | undefined {
  recorded.push({ kind, key, options });
  const failure = failures.get(kind);
  failures.delete(kind);
  return failure;
}

/** In the place of `getItemAsync`. */
export async function getItemAsync(key: string, options?: SecureStoreOptions): Promise<string | null> {
  const failure = enter("get", key, options);
  if (failure !== undefined) throw failure;
  return values.get(key) ?? null;
}

/** In the place of `setItemAsync`. */
export async function setItemAsync(key: string, value: string, options?: SecureStoreOptions): Promise<void> {
  const failure = enter("set", key, options);
  if (failure !== undefined) throw failure;
  values.set(key, value);
}

/** In the place of `deleteItemAsync`. */
export async function deleteItemAsync(key: string, options?: SecureStoreOptions): Promise<void> {
  const failure = enter("delete", key, options);
  if (failure !== undefined) throw failure;
  values.delete(key);
}

/** The value stored under `key`, or `undefined`. */
export function stored(key: string): string | undefined {
  return values.get(key);
}

/** Stores a value as an earlier launch of the app would have. */
export function store(key: string, value: string): void {
  values.set(key, value);
}

/** The next call of `kind` fails with `error`. */
export function failNext(kind: SecureStoreCall, error: Error): void {
  failures.set(kind, error);
}

/** Every call since the last reset. */
export function calls(): readonly RecordedCall[] {
  return [...recorded];
}

/** An empty keychain, as on a phone that never had the app. */
export function reset(): void {
  values.clear();
  failures.clear();
  recorded.length = 0;
}
