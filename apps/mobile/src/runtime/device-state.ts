// What the offline client asks of the phone, in the form it asks for it (`@repo/query/offline`).

import { addEventListener } from "@react-native-community/netinfo";
import type { StateAdapter } from "@repo/query/offline";
import { AppState } from "react-native";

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
