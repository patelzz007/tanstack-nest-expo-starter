/** Where a phone keeps the cache and the waiting changes. AsyncStorage fits as it is. */
export interface StorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** Reports something that is either so or not. It must report the current state too, soon after the subscription. */
export interface StateAdapter {
  /** Returns the function that ends the subscription. */
  subscribe(listener: (state: boolean) => void): () => void;
}
