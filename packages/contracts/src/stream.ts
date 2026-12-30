/** The Server-Sent Event the API sends on a quiet stream. It carries no data; readers use it to know the stream is alive. */
export const STREAM_PING_EVENT = "ping";

/** How often the API sends a ping. Shorter than the 60 s after which nginx closes a silent stream. */
export const STREAM_PING_INTERVAL_MS = 15_000;
