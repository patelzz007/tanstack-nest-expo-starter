import {
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
  HttpCode,
  HttpStatus,
  Post,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  type EndpointOutput,
  type EndpointRequestInput,
  type FileInfo,
  fileInfoSchema,
  toFieldErrors,
  UPLOAD_FIELD,
  type UploadEndpoint,
  type UploadRules,
} from "@repo/contracts";

import { ApiException } from "../errors/api-exception.js";
import { IdempotencyInterceptor } from "../idempotency/idempotency.interceptor.js";
import { documentEndpoint } from "./endpoint-docs.js";
import { EndpointInput } from "./endpoint-input.decorator.js";
import { EnvelopeInterceptor } from "./envelope.interceptor.js";
import type { ApiRequest } from "./http-request.js";

/** A file that is within its endpoint's rules. `name` and `type` are what the sender claims: never use either as a path. */
export interface UploadedFile extends FileInfo {
  readonly content: Buffer;
}

/** A method that takes an upload's checked input and its file, and returns its output. */
export type UploadHandlerMethod<TEndpoint extends UploadEndpoint> = (
  input: EndpointRequestInput<TEndpoint>,
  file: UploadedFile,
) => EndpointOutput<TEndpoint> | Promise<EndpointOutput<TEndpoint>>;

/** Checks the file that was received, or reports what is wrong with it in the form a client can show at the field. */
export function readFile(rules: UploadRules, request: ApiRequest): UploadedFile {
  if (request.is("multipart/form-data") === false) {
    throw new ApiException("UNSUPPORTED_MEDIA_TYPE", "Send the file as multipart/form-data");
  }

  const { file } = request;
  if (file === undefined) throw new ApiException("VALIDATION_FAILED", "Choose a file", { [UPLOAD_FIELD]: ["Choose a file"] });

  const checked = fileInfoSchema(rules).safeParse({ name: file.originalname, type: file.mimetype, size: file.size });
  if (!checked.success) throw new ApiException("VALIDATION_FAILED", "This file cannot be used", toFieldErrors(checked.error));

  return { ...checked.data, content: file.buffer };
}

/** Hands a handler its checked file. `UploadHandler` applies it to the second parameter. */
const EndpointFile = createParamDecorator((rules: UploadRules, context: ExecutionContext): UploadedFile =>
  readFile(rules, context.switchToHttp().getRequest<ApiRequest>()),
);

/**
 * Receives one file into memory and nothing else. A file of the wrong type is refused before it is read, and a file
 * that is too large as soon as it passes the limit.
 */
function receiveFile({ mimeTypes, maxBytes }: UploadRules): ReturnType<typeof FileInterceptor> {
  return FileInterceptor(UPLOAD_FIELD, {
    limits: { fileSize: maxBytes, files: 1, fields: 0, parts: 1 },
    defParamCharset: "utf8",
    fileFilter: (_request, { mimetype }, done): void => {
      if (mimeTypes.some((allowed): boolean => allowed === mimetype)) done(null, true);
      else done(new ApiException("UNSUPPORTED_MEDIA_TYPE", `File type must be one of: ${mimeTypes.join(", ")}`), false);
    },
  });
}

/**
 * Makes a controller method the implementation of an upload in the contract, as `HttpHandler` does for JSON. The file
 * is held in memory, so keep `maxBytes` small; files too large for that need storage that streams.
 */
export function UploadHandler<TEndpoint extends UploadEndpoint>(
  endpoint: TEndpoint,
): <TMethod extends UploadHandlerMethod<TEndpoint>>(
  target: object,
  name: string,
  descriptor: TypedPropertyDescriptor<TMethod>,
) => void {
  const { path, file } = endpoint;
  const envelope = new EnvelopeInterceptor(endpoint);

  return (target, name, descriptor): void => {
    EndpointInput(endpoint)(target, name, 0);
    EndpointFile(file)(target, name, 1);
    applyDecorators(
      Post(path),
      HttpCode(HttpStatus.CREATED),
      // In this order, because the idempotency check compares the file that was received.
      UseInterceptors(receiveFile(file), IdempotencyInterceptor, envelope),
      documentEndpoint(endpoint, { status: HttpStatus.CREATED, keyed: true }),
    )(target, name, descriptor);
  };
}
