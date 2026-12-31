import { z } from "zod";

import { PageMetaSchema, type PageMeta } from "./pagination.js";

/** What every successful response looks like on the wire. */
export interface SuccessEnvelope<TData, TMeta> {
  readonly success: true;
  readonly data: TData;
  readonly meta: TMeta;
}

/** One page of a list, as a handler returns it and as a caller receives it. */
export interface Page<TItem> {
  data: TItem[];
  meta: PageMeta;
}

/** `meta` of a single item. It says nothing yet; it is there so that adding a field later breaks no client. */
export type ItemMeta = Record<string, z.core.util.JSONType>;

/** How an endpoint answers: with one item, one page of a list, a series of events, or a file. */
export type OutputShape = "item" | "page" | "event" | "file";

/** An output schema together with the shape it describes. */
export interface Output<TShape extends OutputShape, TSchema extends z.ZodType> {
  readonly shape: TShape;
  readonly schema: TSchema;
}

/**
 * An endpoint that answers with one value. The schema translates both ways: `parse` takes the envelope off a response,
 * `encode` puts it on, so that client and server cannot disagree about it. Encoding also drops fields the schema does
 * not name, which keeps internal fields from leaking.
 *
 * The value must have the same type before and after parsing, because the server cannot undo a transform.
 */
export function item<TValue>(
  schema: z.ZodType<TValue, TValue>,
): Output<"item", z.ZodType<TValue, SuccessEnvelope<TValue, ItemMeta>>> {
  const envelope: z.ZodType<SuccessEnvelope<TValue, ItemMeta>, SuccessEnvelope<TValue, ItemMeta>> = z.object({
    success: z.literal(true),
    data: schema,
    meta: z.record(z.string(), z.json()),
  });

  return {
    shape: "item",
    schema: z.codec(envelope, schema, {
      decode: ({ data }): TValue => data,
      encode: (data): SuccessEnvelope<TValue, ItemMeta> => ({ success: true, data, meta: {} }),
    }),
  };
}

/** An endpoint that answers with one page of a list. Translates both ways, as `item` does. */
export function page<TItem>(
  itemSchema: z.ZodType<TItem, TItem>,
): Output<"page", z.ZodType<Page<TItem>, SuccessEnvelope<TItem[], PageMeta>>> {
  const content = z.object({ data: z.array(itemSchema), meta: PageMetaSchema });

  return {
    shape: "page",
    schema: z.codec(content.extend({ success: z.literal(true) }), content, {
      decode: ({ data, meta }): Page<TItem> => ({ data, meta }),
      encode: ({ data, meta }): SuccessEnvelope<TItem[], PageMeta> => ({ success: true, data, meta }),
    }),
  };
}
