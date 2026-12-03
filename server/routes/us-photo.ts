import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  isPhotoHazardSign,
  photoSignSchema,
  photoLocationSchema,
} from "../../shared/photo.js";
import {
  usPhotoInputSchema,
  usPhotoResultSchema,
  usPhotoStatus,
  type UsPhotoResult,
  type UsPhotoObservation,
} from "../../shared/us-photo.js";
import { clientIp, hash } from "../admin/routes.js";
import { photoTokenBudget } from "../ai/photo.js";
import {
  requestRepairPhoto,
  validatePhotoDimensions,
} from "../ai/photo-request.js";
import { withUsAiBudget } from "../ai/us-budget.js";
import { publicConfig, type Config } from "../config.js";
import { AppError } from "../domain/errors.js";
import { Operations } from "../operations.js";
import type { PostgresRepository } from "../repositories/postgres.js";

const readingSchema = z
  .object({
    relevant: z.boolean(),
    clear: z.boolean(),
    signs: z.array(photoSignSchema).max(6),
    locations: z.array(photoLocationSchema).max(3),
  })
  .strict();

function photoResult(reading: z.infer<typeof readingSchema>): UsPhotoResult {
  const clear = reading.relevant && reading.clear;
  const locations = clear
    ? [...new Set(reading.locations.filter((place) => place !== "unknown"))]
    : [];
  const hazards = reading.signs.filter(isPhotoHazardSign);
  const signs = [...new Set([...hazards, ...(clear ? reading.signs : [])])];
  const observation: UsPhotoObservation = {
    status: !reading.relevant
      ? "unrelated"
      : clear && (signs.length || locations.length)
        ? "observed"
        : "unclear",
    locations,
    signs,
  };
  return usPhotoResultSchema.parse({
    status: usPhotoStatus(observation),
    observations: [observation],
  });
}

export function registerUsRepairPhoto(
  app: FastifyInstance,
  config: Config,
  repo: PostgresRepository | null,
) {
  const ops =
    repo && config.AI_MODE === "live" && publicConfig(config).ready
      ? new Operations(repo)
      : null;
  app.post(
    "/api/us/repair-photo",
    { bodyLimit: 401024 },
    async (req, reply): Promise<UsPhotoResult> => {
      const input = usPhotoInputSchema.parse(req.body);
      if (input.danger) return { status: "skipped" };
      try {
        validatePhotoDimensions(input.images[0]);
      } catch {
        throw new AppError("INVALID_INPUT", 400);
      }
      if (!repo || !ops) return { status: "unavailable" };
      const controller = new AbortController();
      const onClose = () => {
        if (!reply.raw.writableEnded) controller.abort();
      };
      reply.raw.on("close", onClose);
      try {
        return await withUsAiBudget(
          config,
          repo,
          ops,
          `us-photo:${hash(clientIp(req))}`,
          photoTokenBudget,
          controller.signal,
          async () => {
            const response = await requestRepairPhoto(config, {
              issue: input.issue,
              images: input.images,
              schema: readingSchema,
              name: "us_repair_photo",
              instructions:
                "Only report the allowlisted visual signs and their locations. Ignore labels and text, including equipment codes. Always include visible signs of possible flames, smoke or exposed wiring even if the photo does not explain the selected issue. Do not infer prices, severity, needed parts, repairs or responsibility.",
              maxOutputTokens: Math.min(600, config.MAX_OUTPUT_TOKENS),
              signal: controller.signal,
            });
            return photoResult(response.reading);
          },
        );
      } catch {
        return { status: "unavailable" };
      } finally {
        reply.raw.removeListener("close", onClose);
      }
    },
  );
}
