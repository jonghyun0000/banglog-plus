import { sourceLink } from "../../../shared/source-link";
import type { Analysis, Intake, LegalSource } from "../../../shared/schema";
import { isLightingIssue } from "../../../shared/lighting";
import { repairGuidance } from "../../../shared/questions";
import { useLanguage } from "../../app/language";
import { Button } from "../../components/ui/Elements";
import { ResultOverview, englishActions } from "./ResultOverview";

const citationTitles: Record<string, string> = {
  "housing-14": "Housing Lease Protection Act, Article 14",
  "building-16":
    "Act on Ownership and Management of Condominium Buildings, Article 16",
  "building-17":
    "Act on Ownership and Management of Condominium Buildings, Article 17",
  "2023da249661": "Supreme Court of Korea · 2023Da249661",
  "2018da291347": "Supreme Court of Korea · 2018Da291347",
  "94da34692": "Supreme Court of Korea · 94Da34692 and 94Da34708",
  "2010da89876": "Supreme Court of Korea · 2010Da89876 and 2010Da89883",
  "2014na13609": "Seoul Central District Court · 2014Na13609",
};

function englishCitation(source: LegalSource) {
  const civilArticle = /^civil-(\d+)$/.exec(source.id);
  if (civilArticle) return `Civil Act, Article ${civilArticle[1]}`;
  return citationTitles[source.id];
}

export function EnglishGuide({
  result,
  intake,
  onMessage,
  onEdit,
  onSave,
  onRepair,
  readOnly = false,
}: {
  readOnly?: boolean;
  result: Analysis;
  intake: Intake;
  onMessage: () => void;
  onEdit: () => void;
  onSave: () => void;
  onRepair: () => void;
}) {
  const { t } = useLanguage();
  const supported =
    result.status === "complete" || result.status === "needs_information";
  const lighting = isLightingIssue(intake);
  const drain = result.drainGuide;
  const plan =
    result.mode === "live" &&
    !result.fallback &&
    result.responseLanguage === "en"
      ? result.tailoredResponse
      : undefined;
  return (
    <div className="result-screen">
      <ResultOverview
        result={result}
        intake={intake}
        language="en"
        onMessage={onMessage}
        onEdit={readOnly ? undefined : onEdit}
      />
      {supported && (drain || lighting) && (
        <section className="result-card" aria-labelledby="english-next-action">
          <h2 id="english-next-action">Detailed repair steps</h2>
          {drain && (
            <ol>
              {drain.steps.map((step) => (
                <li key={step.title}>
                  <strong>
                    {t(step.title) === step.title
                      ? "Contact and inspection"
                      : t(step.title)}
                  </strong>
                  <p>
                    {t(step.body) === step.body
                      ? englishActions.drain
                      : t(step.body)}
                  </p>
                </li>
              ))}
            </ol>
          )}
          {lighting && (
            <ul>
              {repairGuidance(intake).checks.map((check) => (
                <li key={check}>{t(check)}</li>
              ))}
            </ul>
          )}
        </section>
      )}
      {supported && plan && (
        <section
          className="result-card tailored-response"
          aria-labelledby="english-gpt-guidance"
        >
          <h2 id="english-gpt-guidance">
            GPT guidance based on verified sources
          </h2>
          <p>{result.aiExplanation}</p>
          <p>{plan.summary}</p>
          <ol className="response-steps">
            {plan.steps.map((step, index) => (
              <li key={index}>
                <h3>{step.title}</h3>
                <p>{step.action}</p>
                {step.missingEvidence.length > 0 && (
                  <div className="notice">
                    <strong>What to gather</strong>
                    <ul>
                      {step.missingEvidence.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="response-evidence">
                  <h4>Legal basis and limits</h4>
                  <p>{step.reason}</p>
                  {step.citations.map((citation) => {
                    const source = result.sources.find(
                      (item) =>
                        item.id === citation.sourceId &&
                        item.version === citation.sourceVersion,
                    );
                    const title = source && englishCitation(source);
                    return (
                      source && (
                        <div key={source.id} className="source">
                          {title && (
                            <p>
                              <strong>{title}</strong>
                            </p>
                          )}
                          <a
                            href={sourceLink(source.url)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Read the Korean original{" "}
                            <span lang="ko">· {source.title}</span>
                          </a>
                          {source.reviewBasis && (
                            <details>
                              <summary>Source details</summary>
                              <p lang="ko">{citation.claim}</p>
                              <p lang="ko">{source.scope}</p>
                              <p className="small">
                                {source.reviewBasis === "official_judgment"
                                  ? "Judgment text checked."
                                  : "Statutory text checked."}{" "}
                                {source.humanLegalReview === "approved"
                                  ? "Expert legal review approved."
                                  : "Expert legal review pending."}
                              </p>
                            </details>
                          )}
                        </div>
                      )
                    );
                  })}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
      {supported && !readOnly && (
        <div className="actions">
          <Button secondary onClick={onSave}>
            Save to My records
          </Button>
          <Button secondary onClick={onRepair}>
            Add to repair log
          </Button>
          <Button secondary onClick={onEdit}>
            {result.mode === "live" && !plan && result.aiExplanation
              ? "Review answers for English GPT guidance"
              : "Edit answers"}
          </Button>
        </div>
      )}
    </div>
  );
}
