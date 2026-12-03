import type { UsPhotoResult } from "../../../shared/us-photo";
import { readUsPhoto } from "./us-photo-request";
import { clearCase, readUsCase, storeCase } from "../../app/case-draft";
import {
  isCaRepairIssue,
  isScenarioForIssue,
  type CaRepairScenario,
} from "../../../shared/ca-repair";
import { RestoredCase } from "../../components/ui/RestoredCase";
import { useEffect, useRef, useState } from "react";
import {
  basicUsGuide,
  usGuideResultSchema,
  type UsGuideInput,
  type UsGuideResult,
} from "../../../shared/us-guide";
import { publicDashboardAllowed } from "../../../shared/release";
import { getUsState, usStates } from "../../../shared/us-states";
import { useLanguage } from "../../app/language";
import { AnalysisProgress } from "../../components/ui/AnalysisProgress";
import { Button } from "../../components/ui/Elements";
import { GuideFooter } from "../../components/ui/GuideFooter";
import { ServiceMenu } from "../../components/ui/ServiceMenu";
import { Home } from "../intake/Start";
import { Status } from "../status/Status";
import { CountryPicker } from "./CountryPicker";
import {
  UsContactQuestion,
  UsIssuePicker,
  UsScenarioQuestion,
  UsResult,
  UsReview,
  UsSafety,
} from "./UsGuideViews";
import type { Residence, UsState } from "./residence";

const offlineDemo =
  import.meta.env.MODE === "hosted" &&
  import.meta.env.VITE_CONNECTED_MODE !== "true";

type Step =
  "home" | "issue" | "scenario" | "contact" | "review" | "loading" | "result";

export function UsRepairGuide({
  state,
  onState,
  onCountry,
  onOpenAccount,
}: {
  state: UsState | "";
  onState: (state: UsState | "") => void;
  onCountry: (country: Residence["country"]) => void;
  onOpenAccount: () => void;
}) {
  const { language, setLanguage } = useLanguage();
  const en = language === "en";
  const text = (ko: string, english: string) => (en ? english : ko);
  const [resume] = useState(() => {
    const entry = window.history.state;
    const draft = readUsCase(entry?.usFlow, state);
    const saved = entry?.usStep;
    const page: Step = !draft
      ? "home"
      : ["home", "issue", "scenario", "contact", "review"].includes(saved)
        ? saved
        : "review";
    return {
      draft,
      page,
      id: draft ? String(entry.usFlow) : crypto.randomUUID(),
    };
  });
  const [page, setPage] = useState<Step>(resume.page);
  const [restored, setRestored] = useState(Boolean(resume.draft));
  const [issue, setIssue] = useState<UsGuideInput["issue"] | "">(
    resume.draft?.issue ?? "",
  );
  const [contact, setContact] = useState<UsGuideInput["contact"] | "">(
    resume.draft?.contact ?? "",
  );
  const [scenario, setScenario] = useState<CaRepairScenario | undefined>(
    resume.draft?.scenario,
  );
  const hasScenarioQuestion = isCaRepairIssue(state, issue);
  const [danger, setDanger] = useState(resume.draft?.danger ?? false);
  const [hudHousing, setHudHousing] = useState(
    resume.draft?.hudHousing ?? false,
  );
  const [aiConsent, setAiConsent] = useState(false);
  const [result, setResult] = useState<UsGuideResult | null>(null);
  const [photoResult, setPhotoResult] = useState<UsPhotoResult | null>(null);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const flowId = useRef(resume.id);
  useEffect(() => {
    if (state && window.history.state?.usFlow === flowId.current) {
      storeCase("us", flowId.current, {
        state,
        issue,
        contact,
        scenario,
        hudHousing,
        danger,
      });
    }
  }, [state, page, issue, contact, scenario, hudHousing, danger]);
  const request = useRef<AbortController | null>(null);
  const main = useRef<HTMLElement>(null);
  const statePicker = useRef<HTMLSelectElement>(null);

  const selectedState = getUsState(state);
  const stateName = selectedState
    ? en
      ? selectedState.nameEn
      : selectedState.nameKo
    : state === "other"
      ? text("미국령·기타", "Territory or other location")
      : text("주 미확인", "State unknown");

  // History contains a screen and random case ID. Consent and results stay in memory.
  // Forward navigation after an edit must never resurrect a stale set of citations.
  let step = page;
  if (!state) step = "home";
  else if (step !== "home" && !issue) step = "issue";
  else if (
    ["contact", "review", "loading", "result"].includes(step) &&
    hasScenarioQuestion &&
    !scenario
  )
    step = "scenario";
  else if (step === "scenario" && !hasScenarioQuestion) step = "contact";
  else if (["review", "loading", "result"].includes(step) && !contact)
    step = "contact";
  else if (
    step === "result" &&
    (!result || result.state !== state || result.language !== language)
  )
    step = "review";

  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    window.scrollTo(0, 0);
    main.current
      ?.querySelector<HTMLElement>("h1")
      ?.focus({ preventScroll: true });
  }, [step]);

  function navigate(next: Step, replace = false, homeAction?: "edit-state") {
    const location = {
      screen: "home",
      step: 0,
      usFlow: flowId.current,
      usStep: next,
      homeAction,
    };
    window.history[replace ? "replaceState" : "pushState"](location, "");
    setPage(next);
  }

  function cancelRequest() {
    request.current?.abort();
    request.current = null;
  }

  useEffect(() => {
    function restore(event: PopStateEvent) {
      cancelRequest();
      const target =
        event.state?.usFlow === flowId.current ? event.state.usStep : "home";
      switch (target) {
        case "issue":
        case "scenario":
        case "contact":
        case "review":
        case "result":
          setPage(target);
          break;
        case "loading":
          setPage("review");
          break;
        default:
          setPage("home");
      }
    }
    window.addEventListener("popstate", restore);
    return () => {
      cancelRequest();
      window.removeEventListener("popstate", restore);
    };
  }, []);

  function home() {
    cancelRequest();
    if (step !== "home") navigate("home");
    else {
      if (window.history.state?.homeAction === "edit-state")
        navigate("home", true);
      window.scrollTo(0, 0);
    }
  }
  function changeDetails() {
    cancelRequest();
    setResult(null);
    setPhotoResult(null);
    setAiConsent(false);
  }
  function chooseIssue(next: UsGuideInput["issue"]) {
    if (danger) return;
    if (issue !== next) {
      changeDetails();
      setContact("");
      setScenario(undefined);
      setIssue(next);
    }
    navigate(isCaRepairIssue(state, next) ? "scenario" : "contact");
  }
  function selectScenario(next: CaRepairScenario) {
    if (danger) return;
    if (scenario !== next) {
      changeDetails();
      setScenario(next);
    }
    navigate(contact ? "review" : "contact");
  }
  function start(light = false) {
    if (danger) return;
    if (!state) {
      statePicker.current?.focus();
      statePicker.current?.reportValidity();
      return;
    }
    const entry = window.history.state;
    if (entry?.usFlow === flowId.current && entry.homeAction === "edit-state") {
      if (light) chooseIssue("electrical");
      else navigate("issue");
      return;
    }
    flowId.current = crypto.randomUUID();
    setRestored(false);
    changeDetails();
    setHudHousing(false);
    setScenario(undefined);
    setContact("");
    setIssue(light ? "electrical" : "");
    navigate(
      light
        ? isCaRepairIssue(state, "electrical")
          ? "scenario"
          : "contact"
        : "issue",
    );
  }
  function selectContact(next: UsGuideInput["contact"]) {
    if (danger) return;
    if (contact !== next) {
      changeDetails();
      setContact(next);
    }
    navigate("review");
  }

  async function submit(retrySourcesOnly = false, image?: string) {
    const allowed = retrySourcesOnly
      ? step === "result" && result?.sourceLookup === "unavailable"
      : step === "review";
    if (!allowed || !state || !issue || !contact || danger || request.current)
      return;
    // A response may have been lost after the first model call reached the server.
    const useAi = aiConsent && !retrySourcesOnly && !offlineDemo;
    const input: UsGuideInput = {
      country: "US",
      state,
      language,
      issue,
      contact,
      danger,
      hudHousing,
      aiConsent: useAi,
    };
    if (
      useAi &&
      hasScenarioQuestion &&
      scenario &&
      scenario !== "unsure" &&
      isScenarioForIssue(issue, scenario)
    ) {
      input.scenario = scenario;
    }
    const controller = new AbortController();
    request.current = controller;
    navigate("loading", retrySourcesOnly);
    const sendPhoto = !retrySourcesOnly && !offlineDemo && Boolean(image);
    setReadingPhoto(sendPhoto);
    let finding: UsPhotoResult | null = retrySourcesOnly ? photoResult : null;
    if (sendPhoto && image) {
      finding = await readUsPhoto(
        { country: "US", issue, danger, consent: true, images: [image] },
        controller.signal,
      );
      if (request.current !== controller) return;
      setReadingPhoto(false);
    }
    if (finding?.status === "safety") {
      request.current = null;
      setPhotoResult(finding);
      setResult(basicUsGuide({ ...input, danger: true }));
      navigate("result", true);
      return;
    }
    let guide = basicUsGuide(input);
    const timeout = window.setTimeout(() => controller.abort(), 40_000);
    try {
      if (!offlineDemo) {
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
        if (!response.ok) throw new Error("US_GUIDE_UNAVAILABLE");
        const candidate = usGuideResultSchema.parse(await response.json());
        if (
          candidate.country === input.country &&
          candidate.state === input.state &&
          candidate.language === input.language &&
          (candidate.mode !== "live" || input.aiConsent) &&
          (!candidate.firstActionScenario ||
            candidate.firstActionScenario === input.scenario)
        ) {
          guide = candidate;
        } else {
          guide = { ...guide, sourceLookup: "unavailable" };
        }
      }
    } catch {
      guide = { ...guide, sourceLookup: "unavailable" };
    } finally {
      window.clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        setPhotoResult(finding);
        setResult(guide);
        navigate("result", true);
      }
    }
  }

  const safety = (
    <UsSafety
      danger={danger}
      onChange={(next) => {
        changeDetails();
        setDanger(next);
        if (step === "home" && state) navigate("home", true);
        if (step === "loading" || step === "result") navigate("review", true);
      }}
    />
  );

  return (
    <div
      className={`app-shell us-shell ${en ? "english-shell" : ""} ${step === "result" ? "result-shell" : step !== "home" ? "question-shell" : ""}`}
    >
      <a className="skip-link" href="#main">
        {text("본문으로 건너뛰기", "Skip to content")}
      </a>
      <header className="app-header">
        <button
          type="button"
          className="brand"
          aria-label={text("방로그 Plus 처음 화면으로", "Banglog Plus home")}
          onClick={home}
        >
          {text("방로그", "Banglog")} <span>Plus</span>
        </button>
        <button
          type="button"
          className="text-button language-switch"
          lang={en ? "ko" : "en"}
          aria-label={en ? "한국어로 전환" : "Switch to English"}
          onClick={() => {
            changeDetails();
            if (!en && !state) onState("CA");
            if (step === "result" || step === "loading")
              navigate("review", true);
            setLanguage(en ? "ko" : "en");
          }}
        >
          {en ? "한국어" : "English"}
        </button>
        <ServiceMenu
          region={{ country: "US", state }}
          key={step}
          onAccount={onOpenAccount}
          accountHref="/?account=1"
          accountLabel={text(
            "로그인해서 한국 서비스 기록 보기",
            "Sign in to view my South Korea records",
          )}
          connection={<Status compact language={language} />}
          showAdmin={publicDashboardAllowed()}
        />
      </header>
      <main id="main" ref={main}>
        {step === "home" ? (
          <>
            <div className="us-location-row">
              <CountryPicker country="US" onChange={onCountry} />
              <label className="us-state-field">
                {text("임대주택이 있는 주", "State where you rent")}
                <select
                  ref={statePicker}
                  aria-describedby="us-coverage-note"
                  required
                  value={state}
                  onChange={(event) => {
                    changeDetails();
                    setHudHousing(false);
                    setScenario(undefined);
                    onState(event.target.value);
                  }}
                >
                  <option disabled value="">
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
            </div>
            {!danger && (
              <Home
                region="US"
                onStart={() => start()}
                onLighting={() => start(true)}
              />
            )}
          </>
        ) : (
          <div className="top-nav">
            <button
              className="back-button"
              type="button"
              aria-label={text("뒤로가기", "Back")}
              onClick={() => {
                cancelRequest();
                window.history.back();
              }}
            >
              ← <span>{text("이전", "Back")}</span>
            </button>
            <p className="flow-indicator">
              <span
                className={
                  ["issue", "scenario", "contact"].includes(step)
                    ? "current"
                    : ""
                }
              >
                {text("상황 확인", "Situation")}
              </span>
              <span aria-hidden="true">›</span>
              <span
                className={
                  ["review", "loading"].includes(step) ? "current" : ""
                }
              >
                {text("내용 검토", "Review")}
              </span>
              <span aria-hidden="true">›</span>
              <span className={step === "result" ? "current" : ""}>
                {text("결과", "Result")}
              </span>
            </p>
          </div>
        )}
        {restored &&
          !danger &&
          ["issue", "scenario", "contact", "review"].includes(step) && (
            <RestoredCase
              discard={() => {
                clearCase("us");
                flowId.current = crypto.randomUUID();
                changeDetails();
                setIssue("");
                setContact("");
                setScenario(undefined);
                setHudHousing(false);
                setRestored(false);
                window.history.replaceState({ screen: "home", step: 0 }, "");
                setPage("home");
              }}
            />
          )}
        {danger && (
          <h1 tabIndex={-1} className="sr-only">
            {text("긴급 상황 안전 안내", "Emergency safety guidance")}
          </h1>
        )}
        {(danger || step !== "result") && (
          <div className="us-safety-slot">{safety}</div>
        )}
        {step === "home" && (
          <p id="us-coverage-note" className="small us-field-note">
            {text(
              "캘리포니아·뉴욕은 주법을 함께 안내해요. 다른 지역은 적용 가능한 연방 자료와 공식 지역별 주거 지원 정보를 보여드려요.",
              "State-law guidance covers California and New York. Other locations show applicable federal sources and official local housing resources.",
            )}
          </p>
        )}
        {!danger && (
          <>
            {step === "issue" && (
              <>
                <UsIssuePicker adaptive={state === "CA"} onPick={chooseIssue} />
                <p className="small">
                  {text(
                    "이 탭에서 선택한 답변을 최대 24시간 이어 쓸 수 있어요.",
                    "This tab keeps your selections for up to 24 hours.",
                  )}
                </p>
              </>
            )}
            {step === "scenario" && issue && (
              <UsScenarioQuestion
                issue={issue}
                scenario={scenario}
                onPick={selectScenario}
              />
            )}
            {step === "contact" && issue && (
              <UsContactQuestion
                issue={issue}
                contact={contact}
                hasScenario={hasScenarioQuestion}
                onPick={selectContact}
              />
            )}
            {step === "review" && issue && contact && (
              <UsReview
                key={language}
                stateName={stateName}
                issue={issue}
                contact={contact}
                scenario={hasScenarioQuestion ? scenario : undefined}
                hudHousing={hudHousing}
                aiConsent={aiConsent}
                offlineDemo={offlineDemo}
                onEditState={() => navigate("home", false, "edit-state")}
                onEditIssue={() => navigate("issue")}
                onEditContact={() => navigate("contact")}
                onEditScenario={() => navigate("scenario")}
                onHousing={(value) => {
                  changeDetails();
                  setHudHousing(value);
                }}
                onConsent={(value) => {
                  setResult(null);
                  setAiConsent(value);
                }}
                onEditPhoto={() => {
                  setResult(null);
                  setPhotoResult(null);
                }}
                onSubmit={(image) => void submit(false, image)}
              />
            )}
            {step === "loading" && (
              <div className="loading-screen" role="status">
                <AnalysisProgress />
                <h1 tabIndex={-1}>
                  {text(
                    "선택한 상황에 맞는 안내를 준비하고 있어요",
                    "Preparing your repair guide",
                  )}
                </h1>
                <p>
                  {readingPhoto
                    ? text(
                        "보내기로 한 사진에서 눈에 보이는 특징을 확인하고 있어요.",
                        "Checking the photo you chose to send for visible details.",
                      )
                    : text(
                        "선택한 주와 상황에 적용할 근거를 확인하고 있어요.",
                        "Checking sources for your state and situation.",
                      )}
                </p>
                <Button
                  secondary
                  onClick={() => {
                    cancelRequest();
                    window.history.back();
                  }}
                >
                  {text("분석 취소하기", "Cancel analysis")}
                </Button>
              </div>
            )}
            {(step === "result" ||
              (step === "loading" && result?.sourceLookup === "unavailable")) &&
              result &&
              issue &&
              contact && (
                <div hidden={step !== "result"}>
                  <UsResult
                    photo={photoResult}
                    result={result}
                    issue={issue}
                    contact={contact}
                    hudHousing={hudHousing}
                    scenario={
                      hasScenarioQuestion && result.mode !== "safety"
                        ? scenario
                        : undefined
                    }
                    onRetrySources={() => void submit(true)}
                    onEdit={() => navigate("review")}
                  />
                </div>
              )}
            {step === "result" && (
              <div className="us-safety-slot">{safety}</div>
            )}
          </>
        )}
      </main>
      <GuideFooter />
    </div>
  );
}
