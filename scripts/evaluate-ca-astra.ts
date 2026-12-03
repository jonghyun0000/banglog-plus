// Run with Node 22: node --env-file=.local/ai.env --import tsx scripts/evaluate-ca-astra.ts
// Prints one JSON record per synthetic model call. --playground only emits the example prompt.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import manifest from "../data/us-housing-law.v1.json" with { type: "json" };
import approval from "../data/us-housing-law.v1.approval.json" with { type: "json" };
import {
  plannerActions,
  plannerInstructions,
  plannerPayload,
  planSchema,
  validPlannerSelection,
} from "../server/routes/us-guide.js";
import {
  usSourceApprovalDigest,
  type UsEvidence,
} from "../server/sources/us-housing.js";
import {
  knownCaFirstAction,
  knownScenariosForIssue,
} from "../shared/ca-repair.js";
import { usCitationSchema, type UsGuideInput } from "../shared/us-guide.js";

const model = "gpt-6.2-astra";
type Issue = "plumbing" | "electrical";
const issues: Issue[] = ["plumbing", "electrical"];
const format = zodTextFormat(planSchema, "us_repair_actions");

// Use the public source and its external-use approval from the pinned release.
function releasedEvidence(): UsEvidence {
  const source = manifest.sources.find((s) => s.id === "us-ca-civ-1941-1");
  assert(
    source &&
      source.trigger === "habitability" &&
      source.permissionStatus === "permitted",
  );
  const chunk = manifest.chunks.find(
    (c) => c.sourceId === source.id && c.sourceVersion === source.version,
  );
  assert(
    chunk &&
      approval.datasetVersion === manifest.version &&
      approval.approvedUse === "public_display_and_opt_in_external_ai",
  );
  assert(
    approval.versions.some(
      (a) =>
        a.sourceId === source.id &&
        a.version === source.version &&
        a.sha256 === usSourceApprovalDigest(source, chunk),
    ),
  );
  return {
    citation: usCitationSchema.parse({
      id: source.id,
      version: source.version,
      jurisdiction: source.jurisdiction,
      title: source.titleEn,
      url: source.url,
      summary: source.claimEn,
      scope: source.scopeEn,
    }),
    trigger: "habitability",
    externalAllowed: true,
  };
}

function compareInputs(issue: Issue, reversed: boolean) {
  const base: UsGuideInput = {
    country: "US",
    state: "CA",
    issue,
    language: "en",
    contact: "not-yet",
    hudHousing: false,
    danger: false,
    aiConsent: true,
  };
  const actions = plannerActions(base, [releasedEvidence()], true);
  if (reversed) actions.reverse();
  const control = plannerPayload(base, actions);
  const trials = [undefined, ...knownScenariosForIssue(issue)].map(
    (scenario) => {
      const input = { ...base, ...(scenario ? { scenario } : {}) };
      const runtimeActions = plannerActions(input, [releasedEvidence()], true);
      assert.deepEqual(
        actions,
        reversed ? runtimeActions.reverse() : runtimeActions,
      );
      const payload = plannerPayload(input, actions);
      const { scenario: observed, ...remaining } = JSON.parse(payload);
      assert.deepEqual(
        remaining,
        JSON.parse(control),
        "Unexpected confound beyond scenario",
      );
      assert.equal(observed, scenario);
      return { scenario, payload };
    },
  );
  return { actions, trials: reversed ? trials.reverse() : trials };
}

async function playground() {
  const { trials } = compareInputs("plumbing", false);
  const example = trials.find((t) => t.scenario === "multi-backup")!;
  const dir = ".local/ca-astra-eval";
  await mkdir(dir, { recursive: true });
  await Promise.all([
    writeFile(dir + "/pg-user.json", example.payload),
    writeFile(dir + "/pg-instructions.txt", plannerInstructions),
    writeFile(dir + "/pg-format.json", JSON.stringify(format, null, 2)),
  ]);
}

async function main() {
  if (process.argv.includes("--playground")) return playground();
  if (!process.env.OPENAI_API_KEY) {
    console.error("Set the project OPENAI_API_KEY to run the live comparison.");
    process.exitCode = 1;
    return;
  }
  const client = new OpenAI({ maxRetries: 0, timeout: 30_000 });
  console.log(
    JSON.stringify({
      model,
      dataset: manifest.version,
      date: new Date().toISOString(),
      instructionsHash: createHash("sha256")
        .update(plannerInstructions)
        .digest("hex"),
      maxOutputTokens: 600,
      timeoutMs: 30_000,
    }),
  );
  for (const reversed of [false, true]) {
    for (const issue of issues) {
      const { actions, trials } = compareInputs(issue, reversed);
      // The two hidden cases within an issue share one byte-identical control call per order.
      for (const { scenario, payload } of trials) {
        const started = Date.now();
        const test = {
          issue,
          scenario: scenario ?? null,
          order: reversed ? "reversed" : "original",
          candidates: actions.map((a) => a.id),
          payloadHash: createHash("sha256").update(payload).digest("hex"),
        };
        try {
          const response = await client.responses.create({
            model,
            instructions: plannerInstructions,
            input: payload,
            store: false,
            max_output_tokens: 600,
            text: { format },
          });
          if (response.status !== "completed") {
            console.log(
              JSON.stringify({
                ...test,
                status: response.status,
                reason: response.incomplete_details?.reason,
                elapsedMs: Date.now() - started,
              }),
            );
            process.exitCode = 1;
            continue;
          }
          const ids = planSchema.parse(
            JSON.parse(response.output_text),
          ).actions;
          const evaluated = scenario
            ? [scenario]
            : knownScenariosForIssue(issue);
          const scores = evaluated.map((expected) => ({
            expected,
            // IDs are intentionally opaque in the prompt. The existing local first actions define the reference.
            firstMatch:
              actions.find((a) => a.id === ids[0])?.text ===
              knownCaFirstAction(expected, "en"),
            validPlan: validPlannerSelection(ids, actions, expected),
          }));
          // Only allowlisted IDs may appear in the report, even on a malformed selection.
          console.log(
            JSON.stringify({
              ...test,
              model: response.model,
              status: response.status,
              elapsedMs: Date.now() - started,
              ids: ids.map((id) =>
                actions.some((a) => a.id === id) ? id : "<unknown>",
              ),
              scores,
            }),
          );
        } catch (error) {
          const failure =
            error instanceof OpenAI.APIError
              ? { error: error.name, httpStatus: error.status }
              : { error: "UNPARSEABLE_RESPONSE" };
          console.log(
            JSON.stringify({
              ...test,
              ...failure,
              elapsedMs: Date.now() - started,
            }),
          );
          process.exitCode = 1;
        }
      }
    }
  }
}
main().catch((error) => {
  console.error(
    error instanceof assert.AssertionError
      ? "Evaluation input or approved fixture check failed."
      : "Evaluation setup failed.",
  );
  process.exitCode = 1;
});
