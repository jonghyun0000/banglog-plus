import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { usPriceInputSchema } from "../../shared/us-prices.js";
import { clientIp } from "../admin/routes.js";
import { createUsPriceLookup } from "../sources/us-prices.js";

export function registerUsPrices(
  app: FastifyInstance,
  limit: (key: string, max: number, windowMs: number) => Promise<void>,
  lookup = createUsPriceLookup(),
) {
  app.post("/api/us/prices", async (req) => {
    const input = usPriceInputSchema.parse(req.body);
    const ip = createHash("sha256").update(clientIp(req)).digest("hex");
    await limit(`us-prices:${ip}`, 20, 60 * 60 * 1000);
    return lookup(input);
  });
}
