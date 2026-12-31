// The phone's adapters for the ports of `@repo/query`, in the form the wrapper asks for them. The wrapper imports nothing
// from React Native or Expo; `app-client.ts` hands it these.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { addEventListener } from "@react-native-community/netinfo";
import type { CreateId, FetchFunction } from "@repo/query";
import type { StateAdapter, StorageAdapter } from "@repo/query/offline";
import { randomUUID } from "expo-crypto";
import { fetch } from "expo/fetch";
import { AppState } from "react-native";

/** The transport. Expo's `fetch`, because React Native's own cannot stream a response. */
export const phoneFetch: FetchFunction = fetch;

/** Makes a UUID. Hermes has no `crypto.randomUUID`. */
export const phoneIds: CreateId = randomUUID;

/** Where the cache and the waiting changes survive a restart. AsyncStorage fits the port as it is. */
export const phoneStorage: StorageAdapter = AsyncStorage;

/**
 * Whether the phone has a connection. Not whether the internet answers: the API can be on the local network. While
 * NetInfo does not know, the phone counts as online, because then a request finds out.
 */
export const connectivity: StateAdapter = {
  subscribe: (listener): (() => void) => addEventListener(({ isConnected }): void => listener(isConnected !== false)),
};

/**
 * Whether the app is in the foreground. iOS reports "inactive" when something covers the app for a moment, such as the
 * notification centre, and that is no reason to close the live stream.
 */
export const appState: StateAdapter = {
  subscribe: (listener): (() => void) => {
    const report = (status?: string | null): void => listener(status !== "background");
    const subscription = AppState.addEventListener("change", report);
    report(AppState.currentState);

    return (): void => subscription.remove();
  },
};
