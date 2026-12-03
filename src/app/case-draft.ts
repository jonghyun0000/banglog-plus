import { z } from "zod";
import { intakeSchema, type Intake } from "../../shared/schema";
import { sanitizeIntake, hasDanger } from "../../shared/safety";
import { usGuideInputSchema } from "../../shared/us-guide";
import {
  caScenarios,
  isCaRepairIssue,
  isScenarioForIssue,
} from "../../shared/ca-repair";

const retention = 24 * 60 * 60 * 1000;
const key = (region: "kr" | "us") => "banglog-plus.case-draft.v1." + region;
const record = z
  .object({ id: z.uuid(), savedAt: z.number(), data: z.unknown() })
  .strict();

export function clearCase(region: "kr" | "us") {
  try {
    sessionStorage.removeItem(key(region));
  } catch {
    /* Storage can be disabled. */
  }
}

export function storeCase(region: "kr" | "us", id: string, data: unknown) {
  try {
    sessionStorage.setItem(
      key(region),
      JSON.stringify({ id, savedAt: Date.now(), data }),
    );
  } catch {
    // Do not restore outdated answers when the latest tab write failed.
    clearCase(region);
  }
}

function readCase<T>(
  region: "kr" | "us",
  id: unknown,
  schema: z.ZodType<T>,
): T | null {
  if (typeof id !== "string") return null;
  try {
    const stored = record.safeParse(
      JSON.parse(sessionStorage.getItem(key(region)) ?? "null"),
    );
    if (!stored.success) return null;
    const age = Date.now() - stored.data.savedAt;
    if (age < 0 || age >= retention) {
      clearCase(region);
      return null;
    }
    if (id !== stored.data.id) return null;
    return schema.safeParse(stored.data.data).data ?? null;
  } catch {
    return null;
  }
}

const omitted = z.enum(["contract", "technician", "reply", "photo"]);
export type OmittedField = z.infer<typeof omitted>;
const krDraft = z
  .object({
    input: intakeSchema,
    omitted: z.array(omitted).max(4),
    confirmSafety: z.boolean(),
  })
  .strict();

export function koreanSnapshot(
  input: Intake,
  photos: boolean,
  previous: OmittedField[],
  confirmSafety: boolean,
): z.infer<typeof krDraft> {
  const safe = sanitizeIntake(input);
  // Official building attributes carry no lookup address. API session tokens, generated
  // results, image data, consent and records from the separate repair log stay out.
  const fields = new Set(previous);
  if (photos) fields.add("photo");
  if (safe.contract) fields.add("contract");
  if (safe.details?.technicianNote) fields.add("technician");
  if (safe.details?.reply) fields.add("reply");
  safe.contract = "";
  if (safe.details)
    safe.details = { ...safe.details, technicianNote: "", reply: "" };
  return {
    input: safe,
    omitted: [...fields],
    // Recheck the hazard even when its only evidence was in an omitted quotation.
    confirmSafety: confirmSafety || (hasDanger(input) && !hasDanger(safe)),
  };
}

export function readKoreanCase(id: unknown) {
  const draft = readCase("kr", id, krDraft);
  return draft
    ? koreanSnapshot(draft.input, false, draft.omitted, draft.confirmSafety)
    : null;
}

const usDraft = usGuideInputSchema
  .pick({
    state: true,
    danger: true,
    hudHousing: true,
  })
  .extend({
    issue: z.union([usGuideInputSchema.shape.issue, z.literal("")]),
    contact: z.union([usGuideInputSchema.shape.contact, z.literal("")]),
    scenario: z.enum(caScenarios).optional(),
  })
  .strict();
export const readUsCase = (id: unknown, state: string) => {
  const draft = readCase("us", id, usDraft);
  if (!draft || draft.state !== state) return null;
  if (
    draft.scenario &&
    (!isCaRepairIssue(state, draft.issue) ||
      !isScenarioForIssue(draft.issue, draft.scenario))
  )
    return { ...draft, scenario: undefined };
  return draft;
};
