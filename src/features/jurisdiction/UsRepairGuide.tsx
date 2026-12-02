import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  basicUsGuide,
  usGuideResultSchema,
  type UsGuideInput,
  type UsGuideResult,
} from "../../../shared/us-guide";
import { publicDashboardAllowed } from "../../../shared/release";
import { getUsState, usStates } from "../../../shared/us-states";
import { useLanguage } from "../../app/language";
import { Button } from "../../components/ui/Elements";
import { ServiceMenu } from "../../components/ui/ServiceMenu";
import { Status } from "../status/Status";
import { UsOfficialTexts } from "./UsOfficialTexts";
import { CountryPicker } from "./CountryPicker";
import type { Residence, UsState } from "./residence";

const issues = [
  ["leak", "물이 새요", "Water leak"],
  ["mold", "곰팡이·습기가 있어요", "Mold or dampness"],
  ["heat", "난방·온수가 안 돼요", "No heat or hot water"],
  [
    "plumbing",
    "배수가 안 되거나 배관에 문제가 있어요",
    "Drain or plumbing problem",
  ],
  ["electrical", "전기·조명에 문제가 있어요", "Electrical or lighting problem"],
  [
    "deposit",
    "퇴실 후 보증금에서 수리비가 공제됐어요",
    "Repair deduction from a security deposit",
  ],
  ["other", "다른 문제가 있어요", "Another issue"],
] as const;
const contacts = [
  ["not-yet", "아직 알리지 않았어요", "I haven’t reported it"],
  ["reported", "이미 알렸어요", "I’ve reported it"],
  ["refused", "수리 요청을 거절했어요", "They declined the repair request"],
] as const;

export function UsRepairGuide({
  state,
  onState,
  onCountry,
}: {
  state: UsState | "";
  onState: (state: UsState | "") => void;
  onCountry: (country: Residence["country"]) => void;
}) {
  const { language, setLanguage } = useLanguage();
  const en = language === "en";
  const text = (ko: string, english: string) => (en ? english : ko);
  const [issue, setIssue] = useState<UsGuideInput["issue"] | "">("");
  const [contact, setContact] = useState<UsGuideInput["contact"] | "">("");
  const [danger, setDanger] = useState(false);
  const [hudHousing, setHudHousing] = useState(false);
  const [aiConsent, setAiConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<UsGuideResult | null>(null);
  const request = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const selectedState = state ? getUsState(state) : undefined;
  const stateName = selectedState
    ? en
      ? selectedState.nameEn
      : selectedState.nameKo
    : state === "other"
      ? text("미국령·기타", "Territory or other location")
      : text("주 미확인", "State unknown");

  function edit() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setResult(null);
    if (window.history.state?.usResults)
      window.history.replaceState({ screen: "home", step: 0 }, "");
  }

  useEffect(() => {
    function back() {
      request.current?.abort();
      request.current = null;
      setBusy(false);
      setResult(null);
    }
    window.addEventListener("popstate", back);
    return () => {
      request.current?.abort();
      request.current = null;
      window.removeEventListener("popstate", back);
    };
  }, []);
  useEffect(() => {
    if (result) {
      window.scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
    }
  }, [result]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state || !issue || !contact || danger || request.current) return;
    const input: UsGuideInput = {
      country: "US",
      state,
      language,
      issue,
      contact,
      danger,
      hudHousing,
      aiConsent,
    };
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    let guide = basicUsGuide(input);
    const timeout = window.setTimeout(() => controller.abort(), 40_000);
    try {
      if (!(
        import.meta.env.MODE === "hosted" &&
        import.meta.env.VITE_CONNECTED_MODE !== "true"
      )) {
        const response = await fetch(
          (import.meta.env.VITE_API_BASE_URL ?? "") + "/api/us/repair-guide",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "omit",
            cache: "no-store",
            body: JSON.stringify(input),
            signal: controller.signal,
          },
        );
        if (response.ok) {
          const candidate = usGuideResultSchema.parse(await response.json());
          if (
            candidate.country === input.country &&
            candidate.state === state &&
            candidate.language === language
          )
            guide = candidate;
        }
      }
    } catch {
      // Keep locally available next steps when the response cannot be used.
    } finally {
      window.clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
        window.history.pushState(
          { screen: "home", step: 0, usResults: true },
          "",
        );
        setResult(guide);
      }
    }
  }

  return (
    <div className="app-shell us-shell">
      <a className="skip-link" href="#main">
        {text("본문으로 건너뛰기", "Skip to content")}
      </a>
      <header className="app-header">
        <button
          type="button"
          className="brand"
          aria-label={text("방로그 Plus 처음 화면으로", "Banglog Plus home")}
          onClick={edit}
        >
          {text("방로그", "Banglog")} <span>Plus</span>
        </button>
        <button
          type="button"
          className="text-button language-switch"
          lang={en ? "ko" : "en"}
          aria-label={en ? "한국어로 전환" : "Switch to English"}
          onClick={() => {
            edit();
            if (!en && !state) onState("CA");
            setLanguage(en ? "ko" : "en");
          }}
        >
          {en ? "한국어" : "English"}
        </button>
        <ServiceMenu
          accountHref="/?account=1"
          accountLabel={text(
            "로그인해서 한국 서비스 기록 보기",
            "Sign in to view my South Korea records",
          )}
          connection={<Status compact language={language} />}
          showAdmin={publicDashboardAllowed()}
        />
      </header>
      <main id="main">
        <CountryPicker
          country="US"
          onChange={(country) => {
            if (country !== "US") edit();
            onCountry(country);
          }}
        />
        {result ? (
          <section className="us-guide">
            <p className="us-region">
              {text("미국", "United States")} · {stateName}
            </p>
            <h1 tabIndex={-1} ref={heading}>
              {text("다음에 할 일", "Your next steps")}
            </h1>
            <p className="us-intro">
              {issues.find(([id]) => id === issue)?.[en ? 2 : 1]} ·{" "}
              {contacts.find(([id]) => id === contact)?.[en ? 2 : 1]}
            </p>
            <p className="us-notice">
              {result.mode === "live"
                ? text(
                    "선택한 상황과 아래 근거를 바탕으로 AI가 다음 행동을 정리했어요.",
                    "AI organized these steps using your selections and the sources below.",
                  )
                : result.mode === "sources"
                  ? text(
                      "선택한 상황에 적용할 수 있는 근거로 작성한 안내예요.",
                      "This guide uses sources that match your selections.",
                    )
                  : text(
                      "현재 이 조건에 대해 인용할 수 있는 근거를 불러오지 못했어요. 우선 아래 내용을 기록해 두세요.",
                      "No source-backed guidance is available for these selections right now. Start with these practical steps.",
                    )}
            </p>
            <ol className="us-steps">
              {result.steps.map((step, index) => {
                const source = result.citations.find(
                  (c) => c.id === result.stepSourceIds[index],
                );
                return (
                  <li key={index}>
                    {step}
                    {source && (
                      <a
                        className="us-step-source"
                        href={"#us-source-" + source.id}
                        onClick={(event) => {
                          event.preventDefault();
                          const article = document.getElementById(
                            "us-source-" + source.id,
                          );
                          article?.focus({ preventScroll: true });
                          article?.scrollIntoView();
                        }}
                      >
                        {text("근거", "Source")}{" "}
                        {result.citations.indexOf(source) + 1}
                      </a>
                    )}
                  </li>
                );
              })}
            </ol>
            {result.citations.length > 0 && (
              <section aria-labelledby="us-sources">
                <h2 id="us-sources">
                  {text("이 안내에 사용한 근거", "Sources for this guide")}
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
                      {text("적용 범위", "Applies to")} · {citation.scope}
                    </p>
                  </article>
                ))}
              </section>
            )}
            {issue && contact && (
              <UsOfficialTexts
                guide={result}
                issue={issue}
                contact={contact}
                hudHousing={hudHousing}
              />
            )}
            <a
              href={selectedState?.officialUrl ?? "https://www.hud.gov/states"}
              target="_blank"
              rel="noreferrer"
            >
              {selectedState
                ? text(
                    "미국 주택도시개발부 · " + stateName + " 주거 지원",
                    "HUD housing resources for " + stateName,
                  )
                : text(
                    "미국 주택도시개발부 지역별 주거 지원",
                    "Find local housing resources through HUD",
                  )}
            </a>
            <Button secondary onClick={edit}>
              {text("선택 내용 수정", "Edit my selections")}
            </Button>
          </section>
        ) : (
          <form className="us-guide" onSubmit={submit}>
            <h1 tabIndex={-1}>
              {text("미국 임차인 수리 가이드", "U.S. rental repair guide")}
            </h1>
            <p className="us-intro">
              {text(
                "임대주택이 있는 주와 상황을 고르면 다음 행동과 참고할 근거를 확인할 수 있어요.",
                "Choose the state where you rent and describe the issue to see next steps and relevant sources.",
              )}
            </p>
            <label className="us-field">
              {text("임대주택이 있는 주", "State where you rent")}
              <select
                required
                value={state}
                onChange={(e) => onState(e.target.value as UsState | "")}
                disabled={busy}
              >
                <option value="" disabled>
                  {text("주를 선택하세요", "Select a state")}
                </option>
                {usStates.map((s) => (
                  <option key={s.code} value={s.code}>
                    {en ? s.nameEn : s.nameKo}
                  </option>
                ))}
                <option value="other">
                  {text("미국령·기타", "U.S. territory or other")}
                </option>
                <option value="unknown">
                  {text("잘 모르겠어요", "I’m not sure")}
                </option>
              </select>
            </label>
            <p className="small us-field-note">
              {text(
                "캘리포니아·뉴욕 주법을 우선 다뤄요. 다른 지역은 적용 가능한 연방 자료와 지역별 주거 지원 정보를 안내해요.",
                "State-law coverage starts with California and New York. Other locations use applicable federal sources and official state resources.",
              )}
            </p>
            <label className="us-check us-risk">
              <input
                type="checkbox"
                checked={danger}
                disabled={busy}
                onChange={(e) => setDanger(e.target.checked)}
              />{" "}
              {text(
                "지금 화재 등 즉각적인 위험이 있어요",
                "There’s an immediate danger, such as a fire",
              )}
            </label>
            {danger ? (
              <div className="us-emergency" role="alert">
                <h2>{text("지금은 안전이 먼저예요", "Get to safety now")}</h2>
                <p>
                  {text(
                    "안전한 장소로 이동해 미국 긴급전화 911에 연락하세요.",
                    "Move to a safe place and call 911 for emergency help in the U.S.",
                  )}
                </p>
                <a href="tel:911">{text("911에 전화", "Call 911")}</a>
              </div>
            ) : (
              <>
                <label className="us-field">
                  {text("어떤 문제가 있나요?", "What happened?")}
                  <select
                    required
                    value={issue}
                    disabled={busy}
                    onChange={(e) =>
                      setIssue(e.target.value as UsGuideInput["issue"])
                    }
                  >
                    <option disabled value="">
                      {text("문제 선택", "Select an issue")}
                    </option>
                    {issues.map(([id, ko, english]) => (
                      <option key={id} value={id}>
                        {text(ko, english)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="us-field">
                  {text(
                    "집주인이나 관리 담당자에게 알렸나요?",
                    "Have you contacted the landlord or manager?",
                  )}
                  <select
                    required
                    value={contact}
                    disabled={busy}
                    onChange={(e) =>
                      setContact(e.target.value as UsGuideInput["contact"])
                    }
                  >
                    <option disabled value="">
                      {text("연락 상태 선택", "Select contact status")}
                    </option>
                    {contacts.map(([id, ko, english]) => (
                      <option key={id} value={id}>
                        {text(ko, english)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="us-check">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={hudHousing}
                    onChange={(e) => setHudHousing(e.target.checked)}
                  />
                  {text(
                    "지역 주택청(PHA)이 운영하는 전통적 공공주택에 거주해요. Section 8 바우처는 제외돼요.",
                    "I live in traditional public housing run by a public housing authority (PHA). Section 8 vouchers are excluded.",
                  )}
                </label>
                <label className="us-check">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={aiConsent}
                    onChange={(e) => setAiConsent(e.target.checked)}
                  />
                  {text(
                    "선택 사항 · 주·문제·연락 상태와 공공주택 여부를 OpenAI에 보내 맞춤 안내를 받아요.",
                    "Optional · Send my state, issue, contact status and public housing choice to OpenAI for a tailored guide.",
                  )}
                </label>
                <Button type="submit" disabled={busy}>
                  {busy
                    ? text("안내를 준비하고 있어요…", "Preparing your guide…")
                    : text("다음 행동 확인하기", "Get my guide")}
                </Button>
                {busy && (
                  <p role="status">
                    {text(
                      "선택한 지역의 근거를 확인하고 있어요.",
                      "Checking sources for your location.",
                    )}
                  </p>
                )}
              </>
            )}
          </form>
        )}
      </main>
    </div>
  );
}
