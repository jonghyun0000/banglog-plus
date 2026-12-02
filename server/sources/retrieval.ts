import { intakeContext } from "../../shared/safety.js";
import { passesRepairTeamReview } from "./team-review.js";
import { z } from "zod";
import { sourceSchema, type Intake } from "../../shared/schema.js";
import type { PostgresRepository } from "../repositories/postgres.js";
import { answerLabel, observationLabel } from "../../shared/questions.js";
import { AppError } from "../domain/errors.js";
import { datasetVersion } from "./dataset.js";
import { officialDatasetVersion, isVerifiedOfficialRow } from "./official.js";
import { caseDatasetVersion, isVerifiedCaseRow } from "./cases.js";
import { applicableSources, conditionalSourceIds } from "./relevance.js";

export const knowledgeSchema = z.object({
  datasetVersion: z.string().max(300),
  method: z.enum(["postgres-filter-keyword-1", "postgres-fact-scope-2"]),
  passages: z
    .array(
      z.object({
        id: z.string().max(100),
        claimId: z.string().max(100),
        text: z.string().min(1).max(2400),
        claim: z.string().min(1).max(800),
        source: sourceSchema,
      }),
    )
    .min(1)
    .max(4),
});
export type RetrievedKnowledge = z.infer<typeof knowledgeSchema>;
export interface KnowledgeRetriever {
  retrieve(
    input: Intake,
    signal: AbortSignal,
    visualContext?: string,
  ): Promise<RetrievedKnowledge>;
}

export class PostgresKnowledgeRetriever implements KnowledgeRetriever {
  constructor(
    private repo: PostgresRepository,
    private publicUse = false,
  ) {}
  async retrieve(
    input: Intake,
    signal: AbortSignal,
    visualContext = "",
  ): Promise<RetrievedKnowledge> {
    if (signal.aborted) throw new AppError("CANCELLED", 409);
    const rows = await this.repo.transaction(
      "00000000-0000-4000-8000-000000000000",
      async (c) =>
        (
          await c.query(
            `with candidates as (
               select k.id, k.claim_id, k.content, k.claim, v.metadata as source,
                      k.source_id, k.source_version, v.technical_status,
                      v.human_legal_review, v.use_scope, k.dataset_version, k.issues,
                      k.keywords, k.observations,
                      array_position($7::text[], k.source_id) as priority,
                      (case when $3=any(k.observations) then 10 else 0 end +
                         (select count(*) from unnest(k.keywords) word where position(word in $4)>0)) as matches
               from banglog_plus.knowledge_chunks k
               join banglog_plus.legal_source_versions v
                 on v.source_id=k.source_id and v.version=k.source_version
               where k.dataset_version=any($1::text[]) and $2=any(k.issues)
                 and v.technical_status='verified'
                 and (k.source_id=any($7) or
                      (not (k.dataset_version=any($6::text[])) and not (k.source_id=any($8::text[]))))
                 and ((not $5 and not (k.dataset_version=any($6))) or (
                      ((k.dataset_version=any($6) and v.use_scope='general')
                        or (v.human_legal_review='approved' and v.use_scope='public'))
                      and exists (select 1 from banglog_plus.source_permissions p
                        where p.source_id=v.source_id and p.source_version=v.version
                          and p.external_llm_allowed and p.revoked_at is null
                          and p.checked_at<=now() and p.expires_at>now())))
             ), distinct_sources as (
               select distinct on (source_id) * from candidates
               order by source_id, (dataset_version=any($6)) desc, matches desc, id
             )
             select * from distinct_sources order by priority nulls last, matches desc, id limit 4`,
            [
              [datasetVersion, officialDatasetVersion, caseDatasetVersion],
              input.issue,
              input.observation,
              [
                intakeContext(input),
                input.contract,
                observationLabel(input),
                answerLabel("contact", input.contact),
                answerLabel("cause", input.cause),
                answerLabel("otherClaim", input.otherClaim),
                answerLabel("preexisting", input.preexisting),
                visualContext,
              ]
                .join(" ")
                .slice(0, 4096),
              this.publicUse,
              [officialDatasetVersion, caseDatasetVersion],
              applicableSources(input),
              conditionalSourceIds,
            ],
          )
        ).rows,
    );
    if (signal.aborted) throw new AppError("CANCELLED", 409);
    if (!rows.length) throw new AppError("KNOWLEDGE_NOT_FOUND", 422);
    const parsed = knowledgeSchema.safeParse({
      datasetVersion: [...new Set(rows.map((r) => r.dataset_version))]
        .sort()
        .join(" + "),
      method: "postgres-fact-scope-2",
      passages: rows.map((r) => ({
        id: r.id,
        claimId: r.claim_id,
        text: r.content,
        claim: r.claim,
        source: r.source,
      })),
    });
    if (
      !parsed.success ||
      rows.some((r, index) => {
        const s = parsed.data?.passages[index]?.source;
        return (
          !passesRepairTeamReview(r.source_id) ||
          (r.dataset_version === officialDatasetVersion &&
            !isVerifiedOfficialRow(r)) ||
          (r.dataset_version === caseDatasetVersion && !isVerifiedCaseRow(r)) ||
          !s ||
          s.id !== r.source_id ||
          s.version !== r.source_version ||
          s.technicalStatus !== r.technical_status ||
          s.humanLegalReview !== r.human_legal_review ||
          s.use !== r.use_scope ||
          !s.issues.includes(input.issue)
        );
      })
    )
      throw new AppError("KNOWLEDGE_INVALID", 503);
    return parsed.data;
  }
}
