import { Controller, Get } from "@nestjs/common";
import type { HealthResponse } from "@repo/contracts";

@Controller("health")
export class HealthController {
  @Get()
  /** Reports that the process is up, in the shape every client validates. */
  public check(): HealthResponse {
    return {
      status: "ok",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  }
}
