import type { UsGuideInput, UsGuideResult } from "../../../shared/us-guide";
import { matchesUsContext } from "../../../shared/us-source-scope";

// Vite exposes only the official link index from the local research manifest.
declare const __US_STATUTE_DIRECTORY__: ReadonlyArray<{
  id: string;
  title: string;
  titleEn: string;
  url: string;
  jurisdiction: string;
  issues: readonly string[];
  trigger: string;
}>;

export function UsOfficialTexts({
  guide,
  issue,
  contact,
  hudHousing,
}: {
  guide: UsGuideResult;
  issue: UsGuideInput["issue"];
  contact: UsGuideInput["contact"];
  hudHousing: boolean;
}) {
  const en = guide.language === "en";
  const references = __US_STATUTE_DIRECTORY__.filter(
    (source) =>
      matchesUsContext(source, {
        state: guide.state,
        issue,
        contact,
        hudHousing,
        danger: guide.mode === "safety",
      }) && !guide.citations.some((c) => c.id === source.id),
  );
  if (!references.length) return null;
  return (
    <section aria-labelledby="us-original-texts">
      <h2 id="us-original-texts">
        {en ? "Read the official legal texts" : "관련 법령 원문 보기"}
      </h2>
      <p className="small">
        {en
          ? "These links open the original text for your own reference."
          : "직접 확인할 수 있는 공식 법령 원문이에요."}
      </p>
      <ul className="us-reading">
        {references.map((ref) => (
          <li key={ref.id}>
            <a href={ref.url} target="_blank" rel="noreferrer">
              {en ? ref.titleEn : ref.title}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
