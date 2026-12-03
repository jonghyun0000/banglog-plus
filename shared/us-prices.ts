import { z } from "zod";
import { knownCaScenarios } from "./ca-repair.js";
import { getUsState } from "./us-states.js";

export const usPriceScopes = [
  ...knownCaScenarios,
  "leak-detection",
  "heating-diagnostic",
  "mold-inspection",
] as const;
export type UsPriceScope = (typeof usPriceScopes)[number];
export const usPriceInputSchema = z
  .object({
    country: z.literal("US"),
    state: z.string().refine((state) => Boolean(getUsState(state))),
    city: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^[\p{L}\p{M} .’'-]+$/u)
      .optional(),
    scope: z.enum(usPriceScopes),
    language: z.enum(["en", "ko"]),
  })
  .strict();
export type UsPriceInput = z.infer<typeof usPriceInputSchema>;

const usPriceItemSchema = z
  .object({
    provider: z.string().min(1),
    title: z.string().min(1).max(160),
    url: z.url({ protocol: /^https$/ }),
    priceUsd: z.number().positive(),
    priceHighUsd: z.number().positive().optional(),
    kind: z.enum(["service", "product"]),
    locality: z.enum(["city", "us-online"]),
    area: z.string().min(1),
    description: z.string().min(1),
    basis: z.enum(["flat", "typical-range", "retail"]),
    unit: z.enum(["job", "visit", "pack"]),
    quantity: z.number().int().positive(),
    checkedAt: z.iso.datetime(),
  })
  .strict()
  .refine(
    (item) =>
      (item.basis === "typical-range"
        ? item.priceHighUsd !== undefined && item.priceHighUsd >= item.priceUsd
        : item.priceHighUsd === undefined) &&
      (item.kind === "product"
        ? item.locality === "us-online" &&
          item.unit === "pack" &&
          item.basis === "retail"
        : item.locality === "city" &&
          item.unit !== "pack" &&
          item.basis !== "retail" &&
          item.quantity === 1),
  );
export type UsPriceItem = z.infer<typeof usPriceItemSchema>;
export const usPriceResultSchema = z
  .object({
    status: z.enum(["found", "no-coverage", "unavailable"]),
    items: z.array(usPriceItemSchema).max(4),
  })
  .strict()
  .refine(({ status, items }) => (status === "found") === items.length > 0);
export type UsPriceResult = z.infer<typeof usPriceResultSchema>;
