import { useState } from "react";
import { describeUsPhoto, type UsPhotoResult } from "../../../shared/us-photo";
import { UsPhotoReview } from "./UsPhotoReview";
import { UsPhotoFindings } from "./UsPhotoResult";
import {
  caScenarios,
  isScenarioForIssue,
  sanJoseFirstAction,
  type CaRepairScenario,
} from "../../../shared/ca-repair";
import type { UsGuideInput, UsGuideResult } from "../../../shared/us-guide";
import { getUsState } from "../../../shared/us-states";
import { useLanguage, type Language } from "../../app/language";
import {
  Button,
  ChoiceButton,
  SectionTitle,
} from "../../components/ui/Elements";
import { IssueCard } from "../../components/ui/IssueCard";
import type { IssueIconName } from "../../components/ui/IssueIcon";
import { UsOfficialTexts } from "./UsOfficialTexts";
import { usGuideNoticeVersion } from "./UsGuidePrivacy";
import { SanJoseResult } from "./SanJoseResult";
import "../analysis/result.css";

type Issue = UsGuideInput["issue"];
type Contact = UsGuideInput["contact"];
type Localized = Record<Language, string>;
const scenarios: Record<CaRepairScenario, Localized> = {
  "single-sink": {
    en: "Only one sink is clogged or draining slowly",
    ko: "세면대 한 곳만 막혔거나 물이 천천히 내려가요",
  },
  "multi-backup": {
    en: "Water is backing up in multiple drains",
    ko: "여러 배수구에서 물이 역류해요",
  },
  "replaceable-bulb": {
    en: "One replaceable bulb is out",
    ko: "교체할 수 있는 전구 한 개가 안 켜져요",
  },
  "fixture-check": {
    en: "The light fixture needs inspection",
    ko: "등기구 점검이 필요해요",
  },
  unsure: { en: "I’m not sure", ko: "잘 모르겠어요" },
};
const issueCards: ReadonlyArray<{
  issue: Issue;
  icon: IssueIconName;
  name: Localized;
  detail: Localized;
}> = [
  {
    issue: "leak",
    icon: "leak",
    name: { ko: "물이 새요", en: "Water leak" },
    detail: {
      ko: "천장·벽·배관 주변에서 새는 물",
      en: "Water on ceilings, walls or around pipes",
    },
  },
  {
    issue: "mold",
    icon: "mold",
    name: { ko: "곰팡이·습기가 있어요", en: "Mold or dampness" },
    detail: {
      ko: "벽의 얼룩, 창문 주변의 습기",
      en: "Spots on walls or moisture around windows",
    },
  },
  {
    issue: "heat",
    icon: "boiler",
    name: { ko: "난방·온수가 안 돼요", en: "No heat or hot water" },
    detail: {
      ko: "방이 춥거나 수도에서 찬물만 나와요",
      en: "Cold rooms or taps that only run cold",
    },
  },
  {
    issue: "plumbing",
    icon: "drain",
    name: {
      ko: "배수가 안 되거나 배관에 문제가 있어요",
      en: "Drain or plumbing problem",
    },
    detail: {
      ko: "막힌 싱크대, 느린 배수, 역류",
      en: "Clogged sinks, slow drains or backups",
    },
  },
  {
    issue: "electrical",
    icon: "lighting",
    name: {
      ko: "전기·조명에 문제가 있어요",
      en: "Electrical or lighting problem",
    },
    detail: {
      ko: "켜지지 않는 조명, 작동하지 않는 콘센트",
      en: "Lights or outlets that stopped working",
    },
  },
  {
    issue: "deposit",
    icon: "deposit",
    name: {
      ko: "퇴실 후 보증금에서 수리비가 공제됐어요",
      en: "Repair deduction from a security deposit",
    },
    detail: {
      ko: "퇴실 정산서, 수리 항목과 공제 금액",
      en: "Move-out charges and itemized deductions",
    },
  },
  {
    issue: "other",
    icon: "other",
    name: { ko: "다른 문제가 있어요", en: "Another issue" },
    detail: {
      ko: "목록에 없는 집 수리 문제",
      en: "A rental repair issue not listed here",
    },
  },
];
const contacts: Record<Contact, Localized> = {
  "not-yet": { ko: "아직 알리지 않았어요", en: "I haven’t reported it" },
  reported: { ko: "이미 알렸어요", en: "I’ve reported it" },
  refused: {
    ko: "수리 요청을 거절했어요",
    en: "They declined the repair request",
  },
};
function issueName(issue: Issue, language: Language) {
  return issueCards.find((card) => card.issue === issue)?.name[language];
}

export function UsIssuePicker({
  adaptive,
  onPick,
}: {
  adaptive: boolean;
  onPick: (issue: Issue) => void;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  return (
    <section className="us-question">
      <SectionTitle
        eyebrow={
          adaptive
            ? en
              ? "Step 1 · Issue"
              : "1단계 · 문제 유형"
            : en
              ? "1 / 3 · Issue"
              : "1 / 3 · 문제 유형"
        }
        title={en ? "What happened?" : "어떤 문제가 생겼나요?"}
      >
        <p>
          {en
            ? "Choose the issue you want to address first."
            : "가장 먼저 확인하고 싶은 문제를 골라주세요."}
        </p>
      </SectionTitle>
      <div className="issue-list">
        {issueCards.map((card) => (
          <IssueCard
            key={card.issue}
            icon={card.icon}
            title={card.name[language]}
            detail={card.detail[language]}
            onClick={() => onPick(card.issue)}
          />
        ))}
      </div>
    </section>
  );
}

export function UsScenarioQuestion({
  issue,
  scenario,
  onPick,
}: {
  issue: Issue;
  scenario?: CaRepairScenario;
  onPick: (scenario: CaRepairScenario) => void;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  return (
    <section className="us-question">
      <div className="question-context">
        <span>{issueName(issue, language)}</span>
        <span>{en ? "2 / 4 · Symptoms" : "2 / 4 · 증상"}</span>
      </div>
      <progress
        className="us-progress"
        max={4}
        value={2}
        aria-label={en ? "Guide progress" : "안내 진행률"}
      />
      <SectionTitle
        title={
          issue === "plumbing"
            ? en
              ? "Which drains are affected?"
              : "어디에서 배수 문제가 생겼나요?"
            : en
              ? "What lighting problem do you see?"
              : "어떤 조명 문제가 보이나요?"
        }
      />
      <div className="choices">
        {caScenarios
          .filter((value) => isScenarioForIssue(issue, value))
          .map((value) => (
            <ChoiceButton
              key={value}
              label={scenarios[value][language]}
              selected={value === scenario}
              onClick={() => onPick(value)}
            />
          ))}
      </div>
    </section>
  );
}

export function UsContactQuestion({
  issue,
  contact,
  hasScenario,
  onPick,
}: {
  issue: Issue;
  contact: Contact | "";
  hasScenario: boolean;
  onPick: (contact: Contact) => void;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  return (
    <section className="us-question">
      <div className="question-context">
        <span>{issueName(issue, language)}</span>
        <span>
          {hasScenario ? "3 / 4" : "2 / 3"} · {en ? "Contact" : "연락"}
        </span>
      </div>
      <progress
        className="us-progress"
        max={hasScenario ? 4 : 3}
        value={hasScenario ? 3 : 2}
        aria-label={en ? "Guide progress" : "안내 진행률"}
      />
      <SectionTitle
        title={
          en
            ? "Have you contacted the landlord or manager?"
            : "집주인이나 관리 담당자에게 알렸나요?"
        }
      >
        <p>
          {en
            ? "Choose your current situation. You can review your answers next."
            : "현재 상황을 골라주세요. 다음 화면에서 답변을 확인하고 수정할 수 있어요."}
        </p>
      </SectionTitle>
      <div className="choices">
        {(Object.keys(contacts) as Contact[]).map((value) => (
          <ChoiceButton
            key={value}
            label={contacts[value][language]}
            selected={contact === value}
            onClick={() => onPick(value)}
          />
        ))}
      </div>
    </section>
  );
}

export function UsSafety({
  danger,
  onChange,
}: {
  danger: boolean;
  onChange: (value: boolean) => void;
}) {
  const en = useLanguage().language === "en";
  return (
    <>
      <label className="us-risk">
        <input
          type="checkbox"
          checked={danger}
          onChange={(e) => onChange(e.target.checked)}
        />
        {en
          ? "There’s an immediate danger, such as a fire"
          : "지금 화재 등 즉각적인 위험이 있어요"}
      </label>
      {danger && (
        <div className="safety-notice us-emergency" role="alert">
          <h2>{en ? "Get to safety now" : "지금은 안전이 먼저예요"}</h2>
          <p>
            {en
              ? "Move to a safe place and call 911 for emergency help in the U.S."
              : "안전한 장소로 이동해 미국 긴급전화 911에 연락하세요."}
          </p>
          <a href="tel:911">{en ? "Call 911" : "911에 전화"}</a>
        </div>
      )}
    </>
  );
}

export function UsReview({
  stateName,
  issue,
  contact,
  scenario,
  hudHousing,
  aiConsent,
  offlineDemo,
  onHousing,
  onEditPhoto,
  onConsent,
  onSubmit,
  onEditState,
  onEditIssue,
  onEditContact,
  onEditScenario,
}: {
  stateName: string;
  issue: Issue;
  contact: Contact;
  scenario?: CaRepairScenario;
  hudHousing: boolean;
  aiConsent: boolean;
  offlineDemo: boolean;
  onHousing: (value: boolean) => void;
  onEditPhoto: () => void;
  onConsent: (value: boolean) => void;
  onSubmit: (image?: string) => void;
  onEditState?: () => void;
  onEditIssue: () => void;
  onEditContact: () => void;
  onEditScenario: () => void;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const [photo, setPhoto] = useState<string>();
  const [photoConsent, setPhotoConsent] = useState(false);
  const rows = [
    {
      label: en ? "State where you rent" : "임대주택이 있는 주",
      value: stateName,
      action: onEditState,
      edit: en ? "Change state" : "주 변경",
    },
    {
      label: en ? "Issue" : "문제 유형",
      value: issueName(issue, language),
      action: onEditIssue,
      edit: en ? "Change issue" : "문제 유형 변경",
    },
    ...(scenario
      ? [
          {
            label: en ? "Symptoms" : "증상",
            value: scenarios[scenario][language],
            action: onEditScenario,
            edit: en ? "Change symptoms" : "증상 변경",
          },
        ]
      : []),
    {
      label: en ? "Contact status" : "연락 상태",
      value: contacts[contact][language],
      action: onEditContact,
      edit: en ? "Change contact status" : "연락 상태 변경",
    },
  ];
  return (
    <section className="us-review">
      <SectionTitle
        eyebrow={`${scenario ? "4 / 4" : "3 / 3"} · ${en ? "Review" : "내용 검토"}`}
        title={en ? "Review your answers" : "입력한 내용 확인하기"}
      />
      <dl className="review-list">
        {rows.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd className="us-review-answer">
              <span>{row.value}</span>
              {row.action && (
                <button
                  type="button"
                  className="text-button"
                  aria-label={row.edit}
                  onClick={row.action}
                >
                  {en ? "Edit" : "수정"}
                </button>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <fieldset className="us-review-options">
        <legend>{en ? "Optional details" : "선택 항목"}</legend>
        <label className="us-option">
          <input
            type="checkbox"
            checked={hudHousing}
            onChange={(e) => onHousing(e.target.checked)}
          />
          <span>
            <strong>
              {en
                ? "I live in traditional public housing"
                : "주택청이 운영하는 공공주택에 거주해요"}
            </strong>
            <small>
              {en
                ? "Choose this if a public housing authority (PHA) runs your home. Section 8 vouchers are excluded."
                : "지역 주택청(PHA)이 운영하는 전통적 공공주택에 해당해요. Section 8 바우처는 제외돼요."}
            </small>
          </span>
        </label>
        {offlineDemo ? (
          <p className="small">
            {en
              ? "This demo prepares your guide on this device. AI is off."
              : "이 체험판은 기기에서 안내를 만들어요. AI는 꺼져 있어요."}
          </p>
        ) : (
          <label className="us-option">
            <input
              type="checkbox"
              checked={aiConsent}
              onChange={(e) => onConsent(e.target.checked)}
            />
            <span>
              <strong>
                {en ? "Use AI for a tailored guide" : "AI 맞춤 안내 받기"}
              </strong>
              <small>
                {scenario && scenario !== "unsure"
                  ? en
                    ? "Send my state, issue, contact status, public housing choice, guide language and selected symptom to OpenAI to prioritize my next steps. Your edited repair request stays on this device."
                    : "선택한 주·문제·연락 상태·공공주택 여부·언어와 증상을 OpenAI에 보내 다음 행동의 순서를 정해요. 직접 수정한 수리 요청문은 기기에만 남아요."
                  : en
                    ? "Send my state, issue, contact status, public housing choice and guide language to OpenAI to prioritize my next steps."
                    : "선택한 주·문제·연락 상태·공공주택 여부와 언어를 OpenAI에 보내 다음 행동의 순서를 정해요."}
              </small>
              <small>
                {en ? "U.S. guide notice" : "미국 가이드 처리 고지"} ·{" "}
                {usGuideNoticeVersion}
              </small>
            </span>
          </label>
        )}
      </fieldset>
      {!offlineDemo && (
        <UsPhotoReview
          image={photo}
          consent={photoConsent}
          onImage={(image) => {
            onEditPhoto();
            setPhotoConsent(false);
            setPhoto(image);
          }}
          onConsent={(value) => {
            onEditPhoto();
            setPhotoConsent(value);
          }}
        />
      )}
      <div className="actions">
        <Button onClick={() => onSubmit(photoConsent ? photo : undefined)}>
          {en ? "Get my guide" : "다음 행동 확인하기"}
        </Button>
      </div>
    </section>
  );
}

export function UsResult({
  result,
  photo,
  issue,
  contact,
  hudHousing,
  onEdit,
  onRetrySources,
  scenario,
}: {
  result: UsGuideResult;
  photo: UsPhotoResult | null;
  issue: Issue;
  contact: Contact;
  hudHousing: boolean;
  onEdit: () => void;
  onRetrySources: () => void;
  scenario?: CaRepairScenario;
}) {
  const { language } = result;
  const en = language === "en";
  if (result.mode === "safety") {
    return (
      <div className="result-screen us-result">
        <section className="safety-notice us-emergency" role="alert">
          <h1 tabIndex={-1}>
            {en ? "Get to safety now" : "지금은 안전이 먼저예요"}
          </h1>
          <p>{result.steps[0]}</p>
          <a href="tel:911">{en ? "Call 911" : "911에 전화"}</a>
        </section>
        {photo && <UsPhotoFindings photo={photo} issue={issue} />}
        <Button secondary onClick={onEdit}>
          {en ? "Edit my selections" : "선택 내용 수정"}
        </Button>
      </div>
    );
  }

  const localFirstAction =
    scenario &&
    !(result.mode === "live" && result.firstActionScenario === scenario)
      ? sanJoseFirstAction(scenario, issue, language)
      : undefined;
  const observed =
    photo?.status === "observed" ? photo.observations[0] : undefined;
  const nextStepsStart = localFirstAction ? 0 : 1;
  const state = getUsState(result.state);
  const stateName = state
    ? en
      ? state.nameEn
      : state.nameKo
    : result.state === "other"
      ? en
        ? "Territory or other location"
        : "미국령·기타"
      : en
        ? "State unknown"
        : "주 미확인";
  const modes: Record<UsGuideResult["mode"], Localized> = {
    live: {
      en: localFirstAction
        ? "AI organized the follow-up steps using your selections and the sources below."
        : "AI prioritized your next steps using your selections and the sources below.",
      ko: localFirstAction
        ? "AI가 선택한 상황과 아래 근거를 바탕으로 이어서 할 일을 정리했어요."
        : "AI가 선택한 상황과 아래 근거를 바탕으로 다음 행동의 순서를 정했어요.",
    },
    sources: {
      en: "This guide uses sources that match your selections.",
      ko: "선택한 상황에 적용할 수 있는 근거로 작성한 안내예요.",
    },
    general: {
      en: "No source-backed guidance is available for these selections right now. Start with these practical steps.",
      ko: "현재 이 조건에 대해 인용할 수 있는 근거를 불러오지 못했어요. 우선 아래 내용을 기록해 두세요.",
    },
    safety: { en: "Emergency safety guidance", ko: "긴급 상황 안전 안내" },
  };
  function sourceLink(stepIndex: number) {
    const id = result.stepSourceIds[stepIndex];
    if (!id) return null;
    const index = result.citations.findIndex((c) => c.id === id);
    if (index < 0) return null;
    const target = "us-source-" + id;
    return (
      <a
        className="us-step-source"
        href={"#" + target}
        onClick={(event) => {
          event.preventDefault();
          const article = document.getElementById(target);
          article?.focus({ preventScroll: true });
          article?.scrollIntoView();
        }}
      >
        {en ? "Source" : "근거"} {index + 1}
      </a>
    );
  }
  return (
    <div className="result-screen us-result">
      <section className="result-overview" aria-labelledby="us-result-title">
        <header className="result-heading">
          <p className="result-mode">
            {en ? "United States" : "미국"} · {stateName}
          </p>
          <h1 tabIndex={-1} id="us-result-title">
            {en ? "Your next steps" : "다음에 할 일"}
          </h1>
          <p className="result-symptom">
            {scenario && scenario !== "unsure"
              ? scenarios[scenario][language]
              : issueName(issue, language)}
          </p>
        </header>
        <div className="result-summary">
          <section className="result-first">
            <h2>{en ? "Do this first" : "지금 할 일"}</h2>
            <p>{localFirstAction ?? result.steps[0]}</p>
            {!localFirstAction && sourceLink(0)}
          </section>
          <section>
            <h2>{en ? "Who to contact" : "연락할 곳"}</h2>
            <p>
              {contact === "refused"
                ? en
                  ? "Local tenant assistance"
                  : "지역 임차인 지원기관"
                : hudHousing
                  ? en
                    ? "Your housing authority"
                    : "거주지 주택청"
                  : en
                    ? "Landlord or manager"
                    : "집주인 또는 관리 담당자"}
            </p>
          </section>
          <section>
            <h2>{en ? "Contact status" : "연락 상태"}</h2>
            <p>{contacts[contact][language]}</p>
          </section>
        </div>
      </section>
      {photo && <UsPhotoFindings photo={photo} issue={issue} />}
      <SanJoseResult
        photoObservation={
          observed
            ? describeUsPhoto(
                {
                  ...observed,
                  signs: observed.signs.slice(0, 2),
                  locations: observed.locations.slice(0, 1),
                },
                "en",
              )
            : undefined
        }
        state={result.state}
        scenario={scenario}
        contact={contact}
        issue={issue}
      />
      {result.sourceLookup === "unavailable" ? (
        <div className="notice us-mode-notice">
          <p role="status">
            {en
              ? "We couldn’t fetch the sources. Your answers are still here. Check your connection and retry the lookup. This checks sources without another AI request."
              : "근거를 불러오지 못했어요. 입력한 내용은 이 화면에 남아 있어요. 연결을 확인한 뒤 근거만 다시 조회할 수 있어요. AI를 다시 호출하지 않아요."}
          </p>
          <Button secondary onClick={onRetrySources}>
            {en ? "Retry source lookup" : "근거 다시 조회"}
          </Button>
        </div>
      ) : (
        <p className="notice us-mode-notice">{modes[result.mode][language]}</p>
      )}
      {result.steps.length > nextStepsStart && (
        <section className="result-card us-result-card">
          <h2>{en ? "What to do next" : "이어서 할 일"}</h2>
          <ol className="us-steps" start={2}>
            {result.steps.slice(nextStepsStart).map((step, index) => (
              <li key={index}>
                {step} {sourceLink(index + nextStepsStart)}
              </li>
            ))}
          </ol>
        </section>
      )}
      {result.citations.length > 0 && (
        <section
          className="result-card us-result-card"
          aria-labelledby="us-sources"
        >
          <h2 id="us-sources">
            {en ? "Sources for this guide" : "이 안내에 사용한 근거"}
          </h2>
          {result.citations.map((citation, index) => (
            <article
              className="us-source"
              key={citation.id}
              id={"us-source-" + citation.id}
              tabIndex={-1}
            >
              <h3>
                <a href={citation.url} target="_blank" rel="noreferrer">
                  {index + 1}. {citation.title}
                </a>
              </h3>
              <p>{citation.summary}</p>
              <p className="small">
                {en ? "Applies to" : "적용 범위"} · {citation.scope}
              </p>
            </article>
          ))}
        </section>
      )}
      <div className="result-card us-result-card us-resources">
        <UsOfficialTexts
          guide={result}
          issue={issue}
          contact={contact}
          hudHousing={hudHousing}
        />
        <a
          href={state?.officialUrl ?? "https://www.hud.gov/states"}
          target="_blank"
          rel="noreferrer"
        >
          {state
            ? en
              ? "HUD housing resources for " + stateName
              : "미국 주택도시개발부 · " + stateName + " 주거 지원"
            : en
              ? "Find local housing resources through HUD"
              : "미국 주택도시개발부 지역별 주거 지원"}
        </a>
      </div>
      <Button secondary onClick={onEdit}>
        {en ? "Edit my selections" : "선택 내용 수정"}
      </Button>
    </div>
  );
}
