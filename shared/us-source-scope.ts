import type { UsGuideInput } from "./us-guide.js";

export function matchesUsContext(
  source: { issues: readonly string[]; jurisdiction: string; trigger: string },
  input: Pick<
    UsGuideInput,
    "issue" | "state" | "danger" | "hudHousing" | "contact"
  >,
): boolean {
  if (input.danger || !source.issues.includes(input.issue)) return false;
  if (source.jurisdiction === "US-FED") {
    if (source.trigger !== "publicHousing" || input.hudHousing !== true)
      return false;
  } else if (
    source.jurisdiction !== `US-${input.state}` ||
    source.trigger === "publicHousing"
  )
    return false;
  if (source.trigger === "deposit") return input.issue === "deposit";
  if (input.issue === "deposit" || input.issue === "other") return false;
  return (
    source.trigger === "habitability" ||
    source.trigger === "publicHousing" ||
    (source.trigger === "repairNotice" && input.contact !== "not-yet")
  );
}
