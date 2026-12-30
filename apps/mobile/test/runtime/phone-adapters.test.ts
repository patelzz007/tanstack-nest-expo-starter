import { AppState, type AppStateStatus } from "react-native";

import { appState, connectivity } from "../../src/runtime/phone-adapters";
import { setConnected } from "../fake-phone";

describe("the connection", () => {
  it("counts as online until the phone says that it is not", () => {
    const seen: boolean[] = [];
    const stop = connectivity.subscribe((isOnline): void => void seen.push(isOnline));

    setConnected(null);
    setConnected(false);
    stop();
    setConnected(true);

    expect(seen).toEqual([true, true, false]);
  });
});

describe("the app's state", () => {
  it("is in the foreground unless it is in the background", () => {
    let change: (status: AppStateStatus) => void = (): void => undefined;
    const remove = jest.fn<void, []>();
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
      change = listener;
      return { remove };
    });
    const seen: boolean[] = [];

    const stop = appState.subscribe((isActive): void => void seen.push(isActive));
    change("inactive");
    change("background");
    change("active");
    stop();

    expect(seen).toEqual([true, true, false, true]);
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
