import { createHash, timingSafeEqual } from "node:crypto";

import { type CanActivate, type ExecutionContext, Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ADMIN_KEY_HEADER } from "@repo/contracts/admin";

import type { Env } from "../../config/env.js";
import type { ApiRequest } from "../contract/http-request.js";
import { ApiException } from "../errors/api-exception.js";

/** Compares two texts in a time that says nothing about where they differ. Hashing gives both the same length. */
function isSameSecret(received: string, expected: string): boolean {
  const [left, right] = [received, expected].map((text): Buffer => createHash("sha256").update(text).digest());

  return timingSafeEqual(left, right);
}

/**
 * Lets only the admin app's server through, which knows the key. This is the one place that decides who is an
 * administrator: authentication will replace the key here.
 *
 * It says nothing about the person behind the request. Whoever can open the admin app can do all it does.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  public constructor(@Inject(ConfigService) private readonly config: ConfigService<Env, true>) {}

  /** Refuses a request without the right key. Without a configured key, only development and tests are let through. */
  public canActivate(context: ExecutionContext): boolean {
    const key = this.config.get("ADMIN_API_KEY", { infer: true });
    if (key === "") {
      if (this.config.get("NODE_ENV", { infer: true }) !== "production") return true;
      throw new ApiException("FORBIDDEN", "The admin features are turned off, because no key is configured");
    }

    const received = context.switchToHttp().getRequest<ApiRequest>().get(ADMIN_KEY_HEADER) ?? "";
    if (!isSameSecret(received, key)) throw new ApiException("UNAUTHENTICATED", "This needs the key of the admin app");

    return true;
  }
}
