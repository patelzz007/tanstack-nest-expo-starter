import { randomUUID } from "node:crypto";

import type { IdGenerator } from "../application/ports/id-generator.js";

/** Random UUIDs, which no todo has had. */
export class RandomTodoIds implements IdGenerator {
  /** A new random UUID. */
  public next(): string {
    return randomUUID();
  }
}
