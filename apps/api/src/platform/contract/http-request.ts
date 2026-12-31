import type { JsonValue } from "@repo/contracts";
import type { Request } from "express";

/** A request as Express hands it over: parsed from text, but not checked against any contract yet. */
export type ApiRequest = Request<Record<string, string>, JsonValue, JsonValue | undefined>;
