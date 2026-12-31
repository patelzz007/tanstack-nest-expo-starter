/** Where the use cases learn the time, so that a test can choose it. */
export const Clock = Symbol("Clock");
export interface Clock {
  /** Now, in epoch milliseconds. */
  now(): number;
}
