import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { validatePlan } from "../server/ai/provider.js";
import {
  caseChunks,
  caseDatasetVersion,
  caseSources,
} from "../server/sources/cases.js";
import {
  officialChunks,
  officialDatasetVersion,
  officialSources,
} from "../server/sources/official.js";
import type { RetrievedKnowledge } from "../server/sources/retrieval.js";
import { defaultIntake, type Intake } from "../shared/schema.js";
import { EnglishGuide } from "../src/features/analysis/EnglishGuide.js";

it("retains the exact judgment and statute cited by an English plan alongside the canonical Korean scope", () => {
  const input: Intake = {
    ...defaultIntake,
    issue: "mold",
    observation: "condensation",
    description:
      "The owner mentioned ventilation. The inspector suggested checking the wall insulation.",
  };
  const judgment = caseChunks.find((c) => c.sourceId === "2010da89876")!;
  const statute = officialChunks.find((c) => c.sourceId === "civil-623")!;
  const passages = [judgment, statute].map((chunk) => ({
    id: chunk.id,
    claimId: chunk.claimId,
    claim: chunk.claim,
    text: chunk.text,
    source: [...caseSources, ...officialSources].find(
      (s) => s.id === chunk.sourceId && s.version === chunk.sourceVersion,
    )!,
  }));
  const knowledge: RetrievedKnowledge = {
    datasetVersion: [caseDatasetVersion, officialDatasetVersion]
      .sort()
      .join(" + "),
    method: "postgres-fact-scope-2",
    passages,
  };
  const plan = {
    direction: "undetermined",
    explanation:
      "The reports point to several possible causes of the condensation.",
    claimIds: passages.map((p) => p.claimId),
    sourceVersions: passages.map((p) => ({
      sourceId: p.source.id,
      version: p.source.version,
    })),
    tailoredResponse: {
      summary:
        "Documenting insulation and ventilation will help distinguish the possible causes.",
      steps: [
        {
          title: "Compare the possible causes",
          action:
            "Ask the inspector to document insulation and moisture conditions.",
          reason:
            "The showroom judgment considered the structure and how the premises were used. An inspection is needed to assess this home.",
          factKeys: ["observation"],
          claimIds: [judgment.claimId],
          missingEvidence: [],
        },
        {
          title: "Arrange an inspection",
          action:
            "Ask the landlord to arrange an inspection of the affected wall.",
          reason:
            "The maintenance principle supports requesting inspection. The wall condition still needs to be confirmed.",
          factKeys: ["contact"],
          claimIds: [statute.claimId],
          missingEvidence: [],
        },
      ],
    },
  };
  const result = validatePlan(
    plan,
    input,
    "00000000-0000-4000-8000-000000000001",
    "test",
    knowledge,
    "en",
  );
  expect(result.tailoredResponse?.steps[0].citations[0]).toEqual({
    sourceId: judgment.sourceId,
    sourceVersion: judgment.sourceVersion,
    location: passages[0].source.location,
    claim: judgment.claim,
  });
  const noop = () => {};
  const html = renderToStaticMarkup(
    createElement(EnglishGuide, {
      result,
      intake: input,
      readOnly: true,
      onMessage: noop,
      onEdit: noop,
      onSave: noop,
      onRepair: noop,
    }),
  );
  for (const label of [
    "Supreme Court of Korea",
    "Civil Act, Article 623",
    "Judgment text checked.",
    "Expert legal review pending.",
    passages[0].source.scope,
    judgment.claim,
  ])
    expect(html).toContain(label);
  expect(html).not.toContain("Expert legal review approved.");
});
