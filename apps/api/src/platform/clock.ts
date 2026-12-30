import { Injectable } from "@nestjs/common";

/** The current time as a dependency, so that tests can choose it. */
@Injectable()
export class Clock {
  /** Now, in epoch milliseconds. */
  public now(): number {
    return Date.now();
  }
}
