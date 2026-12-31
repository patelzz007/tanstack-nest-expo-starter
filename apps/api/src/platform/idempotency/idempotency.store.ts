import { Inject, Injectable } from "@nestjs/common";
import type { JsonValue } from "@repo/contracts";

import { Clock } from "../clock.js";
import { ApiException } from "../errors/api-exception.js";

/** How long a response is kept. Long enough for a phone that lost its connection to come back and try again. */
export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
/** How many responses are kept. */
export const MAX_IDEMPOTENCY_ENTRIES = 10_000;

interface Entry {
  readonly fingerprint: string;
  readonly startedAt: number;
  readonly response: Promise<JsonValue>;
  isSettled: boolean;
}

/**
 * Remembers the responses to changes by their idempotency key, so that a repeated request does not repeat the change.
 *
 * Kept in the memory of one process: a restart forgets the keys, and a second instance would not know them. Keys are
 * random UUIDs, but they are not tied to a user yet. Add the user to the key together with authentication.
 */
@Injectable()
export class IdempotencyStore {
  /** In order of arrival, so the oldest entries come first. */
  private readonly entries = new Map<string, Entry>();

  public constructor(@Inject(Clock) private readonly clock: Clock) {}

  /**
   * Does the work once per key. A repeated request gets the same response, also when it arrives while the first is
   * still being handled. A failure is forgotten, so that the request can be tried again with the same key.
   */
  public run(key: string, fingerprint: string, work: () => Promise<JsonValue>): Promise<JsonValue> {
    this.dropExpired();

    const known = this.entries.get(key);
    if (known !== undefined) {
      if (known.fingerprint === fingerprint) return known.response;
      throw new ApiException("IDEMPOTENCY_KEY_REUSED", "This idempotency key was used for a different request");
    }

    this.makeRoom();
    const entry: Entry = { fingerprint, startedAt: this.clock.now(), response: work(), isSettled: false };
    this.entries.set(key, entry);
    entry.response.then(
      (): void => {
        entry.isSettled = true;
      },
      (): void => {
        this.entries.delete(key);
      },
    );

    return entry.response;
  }

  /** Forgets responses that are too old. Requests still being handled stay, because forgetting one would allow it twice. */
  private dropExpired(): void {
    const oldest = this.clock.now() - IDEMPOTENCY_TTL_MS;

    for (const [key, { startedAt, isSettled }] of this.entries) {
      if (startedAt > oldest) return;
      if (isSettled) this.entries.delete(key);
    }
  }

  /** Forgets the oldest response when the store is full, or refuses the request when all of them are still in progress. */
  private makeRoom(): void {
    if (this.entries.size < MAX_IDEMPOTENCY_ENTRIES) return;

    for (const [key, { isSettled }] of this.entries) {
      if (!isSettled) continue;
      this.entries.delete(key);
      return;
    }

    throw new ApiException("SERVICE_UNAVAILABLE", "Too many changes at once. Try again later");
  }
}
