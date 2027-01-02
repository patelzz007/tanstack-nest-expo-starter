import { applyDecorators } from "@nestjs/common";
import {
  ApiBody,
  ApiConsumes,
  ApiHeader,
  ApiParam,
  ApiProduces,
  ApiQuery,
  ApiResponse,
  type StandardSchemaObject,
} from "@nestjs/swagger";
import { type Endpoint, ErrorEnvelopeSchema, IDEMPOTENCY_KEY_HEADER, UPLOAD_FIELD } from "@repo/contracts";
import type { z } from "zod";

/**
 * A Zod schema for Swagger, described as the JSON on the wire. Swagger would otherwise ask for the output side of a
 * response's schema, which is the value without its envelope, and for OpenAPI 3.0's older dialect of JSON Schema.
 */
function wireSchema(schema: z.ZodType): StandardSchemaObject {
  const { "~standard": standard } = schema;
  /** Serves both directions, because only the wire format is of interest. */
  const describe = (): ReturnType<typeof standard.jsonSchema.input> => standard.jsonSchema.input({ target: "draft-2020-12" });

  return { "~standard": { version: 1, vendor: standard.vendor, jsonSchema: { input: describe, output: describe } } };
}

/**
 * Options for Swagger's parameter decorators. They read `standardSchema` just as `@ApiResponse` does, but their types do
 * not name it, so a test compares the resulting document with the contract.
 */
function describedBy(
  schema: z.ZodType,
  required: boolean,
): { name: string; required: boolean; standardSchema: StandardSchemaObject } {
  return { name: "", required, standardSchema: wireSchema(schema) };
}

/** Describes the parts of a request. */
function documentInput({ kind, input }: Endpoint): MethodDecorator[] {
  const { params, query, body } = input.shape;
  const decorators: MethodDecorator[] = [];

  if (params !== undefined) decorators.push(ApiParam(describedBy(params, true)));
  if (query !== undefined) decorators.push(ApiQuery(describedBy(query, false)));
  if (body !== undefined) decorators.push(ApiBody(describedBy(body, true)));
  if (kind === "upload") {
    decorators.push(
      ApiConsumes("multipart/form-data"),
      ApiBody({
        required: true,
        schema: {
          type: "object",
          properties: { [UPLOAD_FIELD]: { type: "string", format: "binary" } },
          required: [UPLOAD_FIELD],
        },
      }),
    );
  }

  return decorators;
}

/** Documents an endpoint in Swagger from its contract, so that the documentation cannot differ from the validation. */
export function documentEndpoint(endpoint: Endpoint, options: { status: number; keyed: boolean }): MethodDecorator {
  const decorators = documentInput(endpoint);

  if (options.keyed) {
    decorators.push(
      ApiHeader({
        name: IDEMPOTENCY_KEY_HEADER,
        required: false,
        description: "The same on every attempt at one change. A repeated key returns the first response again.",
        schema: { type: "string", format: "uuid" },
      }),
    );
  }
  if (endpoint.kind === "stream") decorators.push(ApiProduces("text/event-stream"));
  if (endpoint.kind === "download") decorators.push(ApiProduces(...endpoint.mediaTypes));

  return applyDecorators(
    ...decorators,
    ApiResponse({ status: options.status, description: "Success", standardSchema: wireSchema(endpoint.output) }),
    ApiResponse({
      status: "default",
      description: "Failure, always as application/json",
      standardSchema: wireSchema(ErrorEnvelopeSchema),
    }),
  );
}
