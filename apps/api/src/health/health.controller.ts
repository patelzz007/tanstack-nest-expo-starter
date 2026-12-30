import { Controller } from "@nestjs/common";
import { contract, type Health } from "@repo/contracts";

import { HttpHandler } from "../platform/contract/http-handler.decorator.js";

@Controller()
export class HealthController {
  /** Reports that the process is up. It checks nothing else, because the API depends on nothing else yet. */
  @HttpHandler(contract.health.check)
  public check(): Health {
    return { status: "ok", uptime: process.uptime(), timestamp: Date.now() };
  }
}
