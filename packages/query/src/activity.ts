import { focusManager, onlineManager } from "@tanstack/react-query";
import { combineLatest, map, Observable } from "rxjs";

/** Whether the device is online, now and from now on. */
export const online = new Observable<boolean>((subscriber): (() => void) => {
  subscriber.next(onlineManager.isOnline());
  return onlineManager.subscribe((isOnline): void => subscriber.next(isOnline));
});

/** Whether the app is in the foreground, now and from now on. */
const focused = new Observable<boolean>((subscriber): (() => void) => {
  subscriber.next(focusManager.isFocused());
  return focusManager.subscribe((isFocused): void => subscriber.next(isFocused));
});

/** Whether the device is online and the app is in the foreground. A phone suspends connections in the background. */
export const onlineAndFocused = combineLatest([online, focused]).pipe(
  map(([isOnline, isFocused]): boolean => isOnline && isFocused),
);
