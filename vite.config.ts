import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { createV7TelemetryServiceFixture, type V7TelemetryFixtureConfiguration } from "./src/test/v7TelemetryServiceFixture";

function telemetryFixturePlugin(enabled: boolean): Plugin {
  interface FixtureRequest {
    url?: string;
    method?: string;
    headers: Record<string, string | string[] | undefined>;
    setEncoding(encoding: string): void;
    on(event: string, listener: (...args: any[]) => void): void;
  }
  const queryValues = (raw: string) => {
    const values = new Map<string, string>();
    for (const part of raw.split("&")) {
      if (!part) continue;
      const [key, value = ""] = part.split("=", 2);
      values.set(decodeURIComponent(key), decodeURIComponent(value.replace(/\+/g, " ")));
    }
    return values;
  };
  return {
    name: "buffetfishing-v7-telemetry-fixture",
    configureServer(server) {
      if (!enabled) return;
      let fixture = createV7TelemetryServiceFixture();
      const readJsonBody = (request: FixtureRequest) => new Promise<unknown>((resolve, reject) => {
        let body = "";
        request.setEncoding("utf8");
        request.on("data", (chunk: string) => { body += chunk; });
        request.on("end", () => {
          try { resolve(body ? JSON.parse(body) : null); } catch (error) { reject(error); }
        });
        request.on("error", reject);
      });
      server.middlewares.use(async (incoming, response, next) => {
        const request = incoming as unknown as FixtureRequest;
        const [pathname, rawQuery = ""] = (request.url ?? "/").split("?", 2);
        const searchParams = queryValues(rawQuery);
        if (!pathname.startsWith("/__fixtures/v7-telemetry")) return next();
        const send = (status: number, body: unknown) => {
          response.statusCode = status;
          response.setHeader("content-type", "application/json; charset=utf-8");
          response.end(JSON.stringify(body));
        };
        try {
          if (request.method === "POST" && pathname === "/__fixtures/v7-telemetry/control/reset") {
            fixture = createV7TelemetryServiceFixture(await readJsonBody(request) as V7TelemetryFixtureConfiguration);
            send(200, { reset: true });
            return;
          }
          if (request.method === "POST" && pathname === "/__fixtures/v7-telemetry") {
            const result = fixture.ingest(await readJsonBody(request), {
              "idempotency-key": request.headers["idempotency-key"] as string | undefined,
              "x-payload-fingerprint": request.headers["x-payload-fingerprint"] as string | undefined
            });
            send(result.status, result.body);
            return;
          }
          if (request.method === "GET" && pathname === "/__fixtures/v7-telemetry" && searchParams.get("mode") === "sync") {
            const values = (key: string) => (searchParams.get(key) ?? "").split(",").filter(Boolean);
            const result = fixture.sync({
              releaseId: searchParams.get("releaseId") ?? "",
              deploymentReceiptId: searchParams.get("deploymentReceiptId") ?? "",
              rolloutStageId: searchParams.get("rolloutStageId") ?? "",
              knownAggregateResultIds: values("knownAggregateResultIds"),
              knownDeploymentReceiptIds: values("knownDeploymentReceiptIds")
            });
            send(result.status, result.body);
            return;
          }
          send(404, { error: "fixture-route-not-found" });
        } catch (error) {
          send(400, { error: error instanceof Error ? error.message : "fixture-request-failed" });
        }
      });
    }
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), telemetryFixturePlugin(mode === "telemetry-fixture")],
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
    globals: true
  }
}));
