import type { StateAdapter, StorageAdapter } from "../../src/offline/adapters.js";

/** A phone's storage that outlives the app. */
export class FakeStorage implements StorageAdapter {
  public readonly values = new Map<string, string>();
  /** How many characters fit. A longer write fails, as it does when the storage is full. */
  public capacity = Number.POSITIVE_INFINITY;

  public async getItem(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  public async setItem(key: string, value: string): Promise<void> {
    if (value.length > this.capacity) throw new Error("Full");
    this.values.set(key, value);
  }

  public async removeItem(key: string): Promise<void> {
    this.values.delete(key);
  }

  /** Everything that is stored, as text. */
  public get text(): string {
    return [...this.values.values()].join();
  }
}

/** Something that is so or not, such as the connection, which the test switches. */
export class FakeState implements StateAdapter {
  private readonly listeners = new Set<(state: boolean) => void>();

  public constructor(private state = true) {}

  /** Whether anyone listens. A listener that stays is a leak. */
  public get isWatched(): boolean {
    return this.listeners.size > 0;
  }

  public subscribe(listener: (state: boolean) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return (): void => void this.listeners.delete(listener);
  }

  public set(state: boolean): void {
    this.state = state;
    for (const listener of this.listeners) listener(state);
  }
}
