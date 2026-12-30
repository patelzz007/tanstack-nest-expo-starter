/**
 * Where a session is kept between visits: a cookie on the web, secure storage on a phone. It holds one opaque string,
 * which the gateway encodes and validates, so a store knows nothing about what is in it. Anything a store cannot read
 * back counts as no session.
 */
export interface SessionStore {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  clear(): Promise<void>;
}
