import { CountryPicker } from "../features/jurisdiction/CountryPicker";
import {
  readResidence,
  saveResidence,
  type Residence,
} from "../features/jurisdiction/residence";
import { AnalysisProgress } from "../components/ui/AnalysisProgress";
import { useLanguage } from "./language";
import type {
  PhotoDevice,
  PhotoFollowup,
  PhotoUpload,
  PhotoView,
} from "../../shared/photo";
import { supportsPhotoDeviceDetails } from "../../shared/photo";
import { releaseLabel } from "../../shared/release";
import { localizedRepairMessage } from "./localized-message";
import { EnglishGuide } from "../features/analysis/EnglishGuide";
import { EnglishPrivacy } from "./EnglishPrivacy";
import { canLinkGuide, type RepairImport } from "../../shared/repair-guide";
import type { InspectionKey } from "../features/repair/InspectionChecklist";
import { applyQuestionPatch } from "../../shared/questions";
import { adjacentQuestion, questionSteps } from "../../shared/drain";
import { Status } from "../features/status/Status";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { Analysis, AppConfig, Intake, Issue } from "../../shared/schema";
import { defaultIntake } from "../../shared/schema";
import { hasDanger, sanitizeIntake } from "../../shared/safety";
import { api } from "./api";
import { References } from "../features/references/References";
import { Home, IssuePicker } from "../features/intake/Start";
import { Questions } from "../features/questions/Questions";
import { Review } from "../features/questions/Review";
import { Result } from "../features/analysis/Result";
import { Message } from "../features/message/Message";
import { Feedback } from "../features/feedback/Feedback";
import { Button, SectionTitle } from "../components/ui/Elements";
const UsRepairGuide = lazy(() =>
  import("../features/jurisdiction/UsRepairGuide").then((module) => ({
    default: module.UsRepairGuide,
  })),
);
const Account = lazy(() =>
  import("../features/account/Account").then((module) => ({
    default: module.Account,
  })),
);
const RepairWorkspace = lazy(() =>
  import("../features/repair/RepairWorkspace").then((m) => ({
    default: m.RepairWorkspace,
  })),
);
type Screen =
  | "repair"
  | "account"
  | "home"
  | "issue"
  | "questions"
  | "review"
  | "loading"
  | "result"
  | "message"
  | "feedback"
  | "privacy"
  | "references";
type Location = { screen: Screen; step: number };
export default function App() {
  const { language, setLanguage, t } = useLanguage();
  const [residence, setResidence] = useState(() => readResidence(language));
  const [accountEntry] = useState(() =>
    new URLSearchParams(window.location.search).has("account"),
  );
  const [location, setLocation] = useState<Location>({
    screen: new URLSearchParams(window.location.search).has("account")
      ? "account"
      : "home",
    step: 0,
  });
  const { screen } = location;
  const showingUS =
    residence.country === "US" && !(accountEntry && screen === "account");
  function selectResidence(next: Residence) {
    saveResidence(next);
    setResidence(next);
  }
  useEffect(() => {
    if (!residence.chosen && residence.country === "US")
      saveResidence(residence);
  }, [residence]);
  const [repairOpened, setRepairOpened] = useState(false);
  const [input, setInput] = useState<Intake>({ ...defaultIntake });
  const step =
    screen === "questions" && !questionSteps(input).includes(location.step)
      ? 4
      : location.step;
  const [draft, setDraft] = useState<{
    id: string;
    kind: Analysis["messageKind"];
    edits: Partial<Record<`${"ko" | "en"}:${Analysis["messageKind"]}`, string>>;
  } | null>(null);
  const [repairImport, setRepairImport] = useState<RepairImport | null>(null);
  const [followupId, setFollowupId] = useState<string>();
  const [repairFrom, setRepairFrom] = useState<Screen>("home");
  const [inspectionQuestions, setInspectionQuestions] = useState<
    InspectionKey[]
  >([]);
  const [result, setResult] = useState<Analysis | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoConsent, setPhotoConsent] = useState(false);
  const [coveredPhotos, setCoveredPhotos] = useState<PhotoView[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoRequest = useRef<{
    signature: string;
    key: string;
    version: number;
  } | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [configAttempt, setConfigAttempt] = useState(0);
  const pending = useRef<{ key: string; controller: AbortController } | null>(
    null,
  );
  const busy = useRef(false);
  const version = useRef(1);
  const [editingQuestion, setEditingQuestion] = useState(false);
  const go = useCallback((next: Screen, nextStep = 0, replace = false) => {
    const value = { screen: next, step: nextStep };
    const url = new URL(window.location.href);
    if (next !== "account" && url.searchParams.has("account")) {
      url.searchParams.delete("account");
      url.searchParams.delete("code");
      if (new URLSearchParams(url.hash.slice(1)).has("access_token"))
        url.hash = "";
    }
    window.history[replace ? "replaceState" : "pushState"](value, "", url);
    setLocation(value);
    setError("");
    setNotice("");
  }, []);
  function goHome() {
    const request = pending.current;
    if (request) {
      request.controller.abort();
      pending.current = null;
      void api.cancel(request.key).catch(() => {});
    }
    busy.current = false;
    setPreparing(false);
    setPhotoBusy(false);
    go("home");
  }
  useEffect(() => {
    if (showingUS) return;
    let alive = true;
    api
      .config()
      .then((c) => {
        if (alive) setConfig(c);
      })
      .catch(() => {
        if (alive)
          setError(
            "서버에 연결하지 못했어요. 연결을 확인하고 다시 시도해 주세요.",
          );
      });
    return () => {
      alive = false;
    };
  }, [configAttempt, showingUS]);
  useEffect(() => {
    window.history.replaceState(
      {
        screen: new URLSearchParams(window.location.search).has("account")
          ? "account"
          : "home",
        step: 0,
      },
      "",
    );
    const onPop = (event: PopStateEvent) => {
      const p = pending.current;
      if (p) {
        p.controller.abort();
        void api.cancel(p.key).catch(() => {});
        pending.current = null;
        busy.current = false;
        setPreparing(false);
        setPhotoBusy(false);
      }
      const target = event.state as Location | null;
      setLocation(
        target?.screen === "loading"
          ? { screen: "review", step: 0 }
          : (target ?? {
              screen: new URLSearchParams(window.location.search).has("account")
                ? "account"
                : "home",
              step: 0,
            }),
      );
      setError("");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [screen, step]);
  function change(patch: Partial<Intake>) {
    version.current++;
    setAccepted(false);
    setInput((previous) => ({
      ...applyQuestionPatch(previous, patch),
      inputVersion: version.current,
    }));
    setResult(null);
  }
  function pick(issue: Issue, observation = defaultIntake.observation) {
    setFollowupId(undefined);
    setRepairImport(null);
    setInspectionQuestions([]);
    setDraft(null);
    setAccepted(false);
    setPhotos([]);
    setPhotoConsent(false);
    setCoveredPhotos([]);
    photoRequest.current = null;
    setEditingQuestion(false);
    version.current++;
    setInput({
      ...defaultIntake,
      issue,
      observation,
      otherClaim: "unknown",
      contact: "unknown",
      inputVersion: version.current,
    });
    setResult(null);
    go("questions");
  }
  function photoPayload(): PhotoUpload | undefined {
    return photos.length && photoConsent
      ? {
          consent: true,
          images: photos,
          ...(coveredPhotos.length ? { covered: coveredPhotos } : {}),
        }
      : undefined;
  }
  async function analyze() {
    if (hasDanger(input)) {
      go(
        "questions",
        ["gas", "fire", "electric"].includes(input.safety) ||
          hasDanger({
            safety: "unknown",
            description: "",
            contract: "",
            safetyDescription: input.safetyDescription,
          })
          ? 5
          : 6,
      );
      return;
    }
    if (busy.current || !accepted) return;
    busy.current = true;
    setPreparing(true);
    setError("");
    const key = crypto.randomUUID();
    const controller = new AbortController();
    const request = { key, controller };
    pending.current = request;
    go("loading");
    try {
      await api.session();
      if (pending.current !== request) return;
      const response = await api.analyze(
        sanitizeIntake(input),
        key,
        controller.signal,
        photoPayload(),
        undefined,
        language,
      );
      if (pending.current !== request) return;
      setResult(response);
      setDraft(null);
      setInspectionQuestions([]);
      go("result", 0, true);
    } catch (e) {
      if (pending.current !== request || controller.signal.aborted) return;
      if (e instanceof DOMException && e.name === "AbortError") return;
      go("review", 0, true);
      setError(e instanceof Error ? e.message : "분석 중 문제가 생겼어요.");
      version.current++;
      setInput((p) => ({ ...p, inputVersion: version.current }));
    } finally {
      if (pending.current === request) {
        busy.current = false;
        setPreparing(false);
        pending.current = null;
      }
    }
  }
  async function updatePhoto(device?: PhotoDevice) {
    const previous = result;
    if (!previous?.photoAnalysis || busy.current || !accepted) return;
    const upload = device ? undefined : photoPayload();
    if (!device && (!upload || previous.photoAnalysis.retryAttempted)) return;
    const action: PhotoFollowup = device
      ? { action: "confirm", analysisId: previous.analysisId, device }
      : { action: "retry", analysisId: previous.analysisId };
    const signature = JSON.stringify(action);
    if (photoRequest.current?.signature !== signature)
      photoRequest.current = {
        signature,
        key: device ? crypto.randomUUID() : previous.analysisId,
        version: ++version.current,
      };
    const { key, version: nextVersion } = photoRequest.current;
    const controller = new AbortController();
    const request = { key, controller };
    pending.current = request;
    busy.current = true;
    setPhotoBusy(true);
    setError("");
    setNotice("");
    try {
      const nextInput = sanitizeIntake({ ...input, inputVersion: nextVersion });
      const response = await api.analyze(
        nextInput,
        key,
        controller.signal,
        upload,
        action,
        previous.responseLanguage,
      );
      if (pending.current !== request) return;
      if (
        response.photoAnalysis?.status === "failed" ||
        (response.fallback && !previous.fallback)
      ) {
        setNotice(
          "다시 확인하지 못했어요. 앞서 받은 안내와 문구를 계속 이용할 수 있어요.",
        );
        if (!device)
          setResult((existing) =>
            existing?.analysisId === previous.analysisId &&
            existing.photoAnalysis
              ? {
                  ...existing,
                  photoAnalysis: {
                    ...existing.photoAnalysis,
                    retryAttempted: true,
                  },
                }
              : existing,
          );
        return;
      }
      setInput(nextInput);
      setDraft((existing) =>
        existing?.id === previous.analysisId
          ? { ...existing, id: response.analysisId }
          : existing,
      );
      setResult(response);
      setNotice(
        device
          ? "확인한 기기 정보를 안내에 반영했어요."
          : "사진과 수리 안내를 다시 확인했어요.",
      );
    } catch {
      if (!controller.signal.aborted)
        setError(
          "다시 확인하지 못했어요. 앞서 받은 안내와 문구를 계속 이용할 수 있어요.",
        );
    } finally {
      if (pending.current === request) {
        pending.current = null;
        busy.current = false;
        setPhotoBusy(false);
      }
    }
  }
  async function cancel() {
    const p = pending.current;
    if (!p) return;
    p.controller.abort();
    pending.current = null;
    try {
      await api.cancel(p.key);
      go("review", 0, true);
      setNotice(
        config?.ai === "live"
          ? "분석을 취소했어요. 이미 시작된 외부 AI 호출 비용은 취소되지 않을 수 있어요."
          : "분석을 취소했어요.",
      );
    } catch {
      go("review", 0, true);
      setError(
        "화면 대기는 중단했지만 서버 취소를 확인하지 못했어요. 기록 삭제를 다시 시도할 수 있어요.",
      );
    }
    version.current++;
    setInput((i) => ({ ...i, inputVersion: version.current }));
    busy.current = false;
    setPreparing(false);
  }
  async function remove() {
    setDeleting(true);
    setError("");
    try {
      await api.remove();
      pending.current?.controller.abort();
      pending.current = null;
      setResult(null);
      setRepairImport(null);
      setFollowupId(undefined);
      setDraft(null);
      setInspectionQuestions([]);
      setInput({ ...defaultIntake });
      setPhotos([]);
      setPhotoConsent(false);
      setCoveredPhotos([]);
      photoRequest.current = null;
      version.current = 1;
      setAccepted(false);
      setDeleteConfirm(false);
      go("home", 0, true);
      setNotice(
        config?.storage === "browser"
          ? "현재 세션의 브라우저 기록을 삭제했어요."
          : "현재 세션의 서버 기록을 삭제했어요. 공급자·백업의 보관까지 즉시 삭제됐다는 뜻은 아니에요.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제하지 못했어요.");
    } finally {
      setDeleting(false);
    }
  }
  const currentDraft = draft?.id === result?.analysisId ? draft : null;
  const messageKind = currentDraft?.kind ?? result?.messageKind ?? "initial";
  const draftKey = `${language}:${messageKind}` as const;
  const messageText = result
    ? (currentDraft?.edits[draftKey] ??
      localizedRepairMessage(
        sanitizeIntake(input),
        result.repairRequest.recipient,
        messageKind,
        language,
      ))
    : "";
  function openRepair(request: RepairImport | null = null) {
    setRepairImport(request);
    setRepairFrom(screen);
    setRepairOpened(true);
    go("repair");
  }
  function linkRepair() {
    if (!result || !canLinkGuide(result)) return;
    openRepair({
      guide: { intake: sanitizeIntake(input), result, draft: messageText },
      images: photos,
      inspectionQuestions,
      targetId: followupId,
    });
  }
  function followup(next: Intake, recordId: string) {
    setFollowupId(recordId);
    setRepairImport(null);
    setPhotos([]);
    setPhotoConsent(false);
    setCoveredPhotos([]);
    photoRequest.current = null;
    setAccepted(false);
    setResult(null);
    setDraft(null);
    setEditingQuestion(false);
    version.current++;
    setInput({ ...next, inputVersion: version.current });
    go("review");
  }
  const showResult =
    ["result", "message", "feedback"].includes(screen) &&
    result?.inputVersion === input.inputVersion;
  const koreanGuide =
    showResult && screen === "result" ? (
      <Result
        result={result!}
        intake={input}
        showOverview={language === "ko"}
        photoBusy={photoBusy}
        onPhotoConfirm={
          supportsPhotoDeviceDetails(input)
            ? (device) => void updatePhoto(device)
            : undefined
        }
        onPhotoRetry={
          result?.photoAnalysis?.status === "failed" &&
          !result.photoAnalysis.retryAttempted &&
          photoPayload()
            ? () => void updatePhoto()
            : undefined
        }
        onRepair={linkRepair}
        onOpenRepair={() => openRepair()}
        inspectionQuestions={inspectionQuestions}
        onInspectionQuestions={setInspectionQuestions}
        onMessage={() => go("message")}
        onEdit={() => {
          setResult(null);
          go("review");
        }}
        onFeedback={() => go("feedback")}
        onSave={() => go("account")}
      />
    ) : null;
  function changeCountry(country: Residence["country"]) {
    const state =
      country === "US" && language === "en" && !residence.state
        ? "CA"
        : residence.state;
    selectResidence({ country, state, chosen: true });
    if (country !== residence.country) go("home", 0, true);
  }

  if (showingUS)
    return (
      <Suspense
        fallback={
          <p role="status">
            {language === "en"
              ? "Loading the U.S. guide…"
              : "미국 안내를 불러오고 있어요…"}
          </p>
        }
      >
        <UsRepairGuide
          state={residence.state}
          onState={(state) =>
            selectResidence({ country: "US", state, chosen: true })
          }
          onCountry={changeCountry}
        />
      </Suspense>
    );
  return (
    <div
      className={`app-shell ${language === "en" ? "english-shell " : ""}${screen === "questions" ? "question-shell" : screen === "result" && showResult ? "result-shell" : ""}`}
    >
      <a className="skip-link" href="#main">
        {t("본문으로 건너뛰기")}
      </a>
      <header className="app-header">
        <button
          type="button"
          className="brand"
          aria-label={
            language === "en"
              ? "Banglog Plus home"
              : "방로그 Plus 처음 화면으로"
          }
          onClick={goHome}
        >
          {language === "en" ? "Banglog" : "방로그"} <span>Plus</span>
        </button>
        <button
          className="text-button account-entry"
          onClick={() => go("account")}
        >
          {t("로그인 · 내 기록")}
        </button>
        {config && (
          <span className="mode-label">
            {config.publicLaunch
              ? releaseLabel
              : config.ai === "mock"
                ? t("데모")
                : t("연결 검증")}
          </span>
        )}
        <button
          className="text-button language-switch"
          type="button"
          lang={language === "en" ? "ko" : "en"}
          aria-label={language === "en" ? "한국어로 전환" : "Switch to English"}
          onClick={() => {
            const next = language === "en" ? "ko" : "en";
            if (next === "en" && screen === "home" && !residence.chosen) {
              selectResidence({ country: "US", state: "CA", chosen: false });
            } else if (next === "en" && !residence.chosen) {
              selectResidence({ ...residence, chosen: true });
            }
            setLanguage(next);
          }}
        >
          {language === "en" ? "한국어" : "English"}
        </button>
      </header>
      <main id="main">
        <div className="top-nav">
          {screen !== "home" && screen !== "loading" && (
            <button
              className="back-button"
              aria-label={t("뒤로가기")}
              onClick={() => {
                if (screen === "questions" && editingQuestion) {
                  setEditingQuestion(false);
                  go("review");
                } else if (screen === "questions" && step > 0)
                  go("questions", adjacentQuestion(input, step, -1));
                else if (screen === "questions") go("issue");
                else if (screen === "review" && followupId) go("repair");
                else if (screen === "review") go("questions", 6);
                else if (screen === "repair") {
                  setRepairImport(null);
                  go(repairFrom);
                } else if (["message", "feedback"].includes(screen))
                  go("result");
                else if (screen === "result") go("review");
                else if (
                  screen === "account" &&
                  result?.inputVersion === input.inputVersion
                )
                  go("result");
                else go("home");
              }}
            >
              ← <span>{t("이전")}</span>
            </button>
          )}
          {![
            "home",
            "privacy",
            "issue",
            "references",
            "account",
            "repair",
            "result",
          ].includes(screen) && (
            <p className="flow-indicator">
              <span className={screen === "questions" ? "current" : ""}>
                {t("상황 확인")}
              </span>
              <span aria-hidden="true">›</span>
              <span
                className={
                  ["review", "loading"].includes(screen) ? "current" : ""
                }
              >
                {t("내용 검토")}
              </span>
              <span aria-hidden="true">›</span>
              <span className={showResult ? "current" : ""}>{t("결과")}</span>
            </p>
          )}
        </div>
        {screen === "account" && residence.country === "US" && (
          <p className="us-notice">
            {language === "en"
              ? "South Korea · Your account and saved Korean repair guides"
              : "한국 서비스 · 회원 계정과 한국에서 저장한 수리 기록"}
          </p>
        )}
        {(screen === "home" ||
          (screen === "account" && residence.country === "KR")) && (
          <div className="home-country-row">
            {screen === "home" && (
              <CountryPicker country="KR" onChange={changeCountry} />
            )}
            <button className="text-button" onClick={() => openRepair()}>
              {t("수선 요청·퇴실 기록장")}
            </button>
          </div>
        )}
        {repairOpened && (
          <div hidden={screen !== "repair"}>
            <Suspense
              fallback={
                <p role="status">{t("수선 기록을 준비하고 있어요…")}</p>
              }
            >
              <RepairWorkspace
                request={repairImport}
                onDismissImport={() => setRepairImport(null)}
                onFollowup={followup}
              />
            </Suspense>
          </div>
        )}
        {screen === "account" && (
          <Suspense
            fallback={<p role="status">{t("내 기록을 준비하고 있어요…")}</p>}
          >
            <Account
              config={config}
              analysisId={result?.analysisId}
              editedMessage={
                currentDraft || language === "en"
                  ? messageText || undefined
                  : undefined
              }
              onHome={() => go("home")}
            />
          </Suspense>
        )}
        {language === "en" &&
          ["account", "repair", "references", "feedback"].includes(screen) && (
            <p className="small notice">
              This section is currently in Korean. Use Back to return to the
              English guide.
            </p>
          )}
        {error && (
          <div className="error" role="alert">
            {language === "en"
              ? "Something went wrong. Check your connection or try again shortly."
              : error}
            {!config && (
              <button
                className="text-button"
                onClick={() => {
                  setError("");
                  setConfigAttempt((c) => c + 1);
                }}
              >
                {t("연결 다시 시도")}
              </button>
            )}
          </div>
        )}
        {notice && (
          <p className="notice" role="status">
            {language === "en" ? "Your latest action is complete." : notice}
          </p>
        )}
        {screen === "home" && (
          <Home
            onStart={() => go("issue")}
            onLighting={() => pick("fixture", "light-unknown")}
            onPrivacy={() => go("privacy")}
            onReferences={() => go("references")}
          />
        )}
        {screen === "references" && <References onStart={() => go("issue")} />}
        {screen === "issue" && <IssuePicker onPick={pick} />}
        {screen === "questions" && (
          <>
            <Questions
              input={input}
              step={step}
              editing={editingQuestion}
              onChange={change}
              onNext={(patch) => {
                const next = applyQuestionPatch(input, patch ?? {});
                if (hasDanger(next)) return;
                if (
                  editingQuestion &&
                  step === 4 &&
                  questionSteps(next).includes(3)
                ) {
                  go("questions", 3);
                  return;
                }
                if (step === 6 || editingQuestion) {
                  setEditingQuestion(false);
                  setInput((previous) => sanitizeIntake(previous));
                  go("review");
                } else go("questions", adjacentQuestion(next, step, 1));
              }}
            />
          </>
        )}
        {screen === "review" && (
          <Review
            photos={photos}
            onPhotos={(images) => {
              setPhotos(images);
              setPhotoConsent(false);
              setCoveredPhotos([]);
              photoRequest.current = null;
              setAccepted(false);
              change({});
            }}
            photoConsent={photoConsent}
            onPhotoConsent={setPhotoConsent}
            coveredPhotos={coveredPhotos}
            onCoveredPhotos={(views) => {
              setCoveredPhotos(views);
              change({});
            }}
            input={sanitizeIntake(input)}
            config={config}
            accepted={accepted}
            onAccept={setAccepted}
            onEdit={(s) => {
              setEditingQuestion(true);
              setResult(null);
              go("questions", s);
            }}
            onAnalyze={() => void analyze()}
            busy={preparing}
            followup={Boolean(followupId)}
          />
        )}
        {screen === "loading" && (
          <div className="loading-screen">
            <AnalysisProgress />
            <SectionTitle
              eyebrow={t("분석 요청 중")}
              title={
                config?.ai === "mock"
                  ? t("데모 가이드를 만들고 있어요")
                  : t("입력한 내용을 확인하고 있어요")
              }
            >
              <p>{t("완료되면 결과를 보여드릴게요.")}</p>
            </SectionTitle>
            <p role="status" className="small">
              {photoConsent && photos.length && config?.ai === "live"
                ? t("사진 분석과 수리 안내를 요청했어요.")
                : t("요청한 분석의 응답을 기다리고 있어요.")}
            </p>
            <Button secondary onClick={() => void cancel()}>
              {t("분석 취소하기")}
            </Button>
          </div>
        )}
        {showResult &&
          screen === "result" &&
          (language === "ko" ? (
            koreanGuide
          ) : (
            <>
              <EnglishGuide
                result={result!}
                intake={input}
                onMessage={() => go("message")}
                onEdit={() => {
                  setResult(null);
                  go("review");
                }}
                onSave={() => go("account")}
                onRepair={linkRepair}
              />
              {["complete", "needs_information"].includes(result!.status) && (
                <details>
                  <summary>More details in Korean</summary>
                  <div lang="ko">{koreanGuide}</div>
                </details>
              )}
            </>
          ))}
        {showResult && screen === "message" && (
          <Message
            key={result!.analysisId}
            result={result!}
            input={sanitizeIntake(input)}
            kind={messageKind}
            onKind={(kind) =>
              setDraft({
                id: result!.analysisId,
                kind,
                edits: currentDraft?.edits ?? {},
              })
            }
            text={messageText}
            onChange={(text) =>
              setDraft({
                id: result!.analysisId,
                kind: messageKind,
                edits: { ...currentDraft?.edits, [draftKey]: text },
              })
            }
            onRepair={linkRepair}
            onSave={() => go("account")}
            onFeedback={() => go("feedback")}
          />
        )}
        {showResult && screen === "feedback" && (
          <Feedback
            id={result!.analysisId}
            localOnly={config?.storage === "browser"}
            onDone={() => go("result")}
          />
        )}
        {["result", "message", "feedback"].includes(screen) && !showResult && (
          <>
            <SectionTitle title={t("입력이 변경됐어요")}>
              <p>{t("현재 입력으로 다시 확인해 주세요.")}</p>
            </SectionTitle>
            <Button onClick={() => go("review")}>{t("입력 확인하기")}</Button>
          </>
        )}
        {screen === "privacy" && language === "en" && (
          <>
            <SectionTitle title="Privacy and use" />
            <EnglishPrivacy />
            <Button secondary onClick={() => go("home")}>
              Back to home
            </Button>
          </>
        )}
        {screen === "privacy" && language === "ko" && (
          <>
            <SectionTitle
              eyebrow={t("개인정보·이용 안내")}
              title="필요한 내용만 잠시 보관해요"
            />
            <div className="prose">
              <h2>수선 기록장은 이 기기에만 보관해요</h2>
              <p>
                선택한 수선 기록과 사진·영상·문서는 별도 동의 후 이 브라우저에
                저장돼요. 추가 안내를 요청하면 검토 화면에서 확인한 답변만 기존
                분석 절차로 보낼 수 있어요. 기록장 파일은 회원 기록과 동기화되지
                않아요. 브라우저 데이터 삭제 시 사라질 수 있어요. 기록장 안에서
                파일을 내려받고 기록과 첨부를 삭제할 수 있어요. 현재 세션
                삭제·로그아웃은 기기 기록장을 삭제하지 않아요.
              </p>
              <h2>선택한 사진에서 보이는 부분을 확인해요</h2>
              <p>
                선택 동의한 사진은 실제 AI 모드에서 OpenAI로 전송돼요.
                오류코드와 제조연도만 읽도록 제한하며 사진 원본은 방로그 서버에
                보관하지 않아요. 관찰 요약과 기기 정보, 직접 확인한 값은
                분석·회원 기록에 포함될 수 있어요.
                얼굴·주소·이름·연락처·제품번호와 QR은 첨부 전에 가려 주세요.
              </p>
              <h2>선택적으로 로그인하고 기록을 보관해요</h2>
              <p>
                이메일 계정으로 로그인한 뒤 직접 저장한 답변과 결과는 내 계정에
                최대 90일 보관해요. 내 기록에서 직접 삭제할 수 있어요. 로그인
                정보는 이 브라우저에 보관되므로 공용 기기에서는 로그아웃하세요.
                현재 세션 기록 삭제는 계정에 별도 저장한 기록을 삭제하지 않아요.
              </p>
              {config?.storage === "database" && (
                <>
                  <h2>이용 결과 집계</h2>
                  <p>
                    문제 유형·선택 증상·결과 분류·데모 여부별 일일 완료 건수를
                    집계해요. 집계에는 계정·세션 식별자나 상황 설명 원문을 넣지
                    않아요. 개별 기록을 삭제해도 집계 건수는 유지됩니다. 집계는
                    법률 근거나 AI 학습 데이터로 사용하지 않아요. v1.5 팀 체험
                    기간에는 익명 집계를 공개 관리자 화면에서 누구나 볼 수
                    있어요.
                  </p>
                </>
              )}
              <h2>선택한 건물 정보</h2>
              <p>
                주소 검색은 카카오 우편번호 서비스, 건축물 조회는 공공데이터
                API를 이용해요. 검색한 주소와 지번은 조회에만 쓰고 분석·기록에
                저장하지 않아요. 선택한 용도·구조·사용승인일·층수·조회시각과
                추가 답변은 분석에 활용하고 결과와 함께 보관해요. 실제 AI
                모드에서는 이 건물 특성도 AI에 전달해요.
              </p>
              <h2>회원가입 없이 이용해요</h2>
              <p>
                질문 답변, 상황 설명, 선택 입력한 계약 문장, 결과, 피드백과 최소
                이용 이벤트를 분석·조회·삭제 기능에 사용해요.
                주소·연락처·주민번호·계좌번호·계약서 전체는 입력하지 마세요.
              </p>
              {config?.storage === "browser" ? (
                <>
                  <h2>이 브라우저에서만 체험해요</h2>
                  <p>
                    입력·결과·피드백은 현재 페이지의 메모리에만 있어요. 서버나
                    외부 AI로 전송하지 않아요. 새로고침하거나 페이지를 닫으면
                    사라지고, 기록 삭제 버튼으로 직접 지울 수 있어요.
                  </p>
                  <p>
                    피드백도 체험용이며 운영자에게 전달되지 않아요. 사이트
                    파일을 불러올 때 호스팅 서비스에 일반 접속 정보가 남을 수
                    있어요.
                  </p>
                </>
              ) : (
                <>
                  <h2>최대 24시간 임시 보관해요</h2>
                  <p>
                    메모리 모드는 서버 메모리에, DB 모드는 서버 DB에 보관해요.
                    서버 메모리는 재시작 시 없어져요. 분석 후 기록 삭제 버튼으로
                    직접 삭제할 수 있어요. 만료된 기록은 1분 간격 정리
                    대상이에요.
                  </p>
                  <p>
                    접근 토큰은 브라우저 메모리에만 있어요. 새로고침하면 기록을
                    다시 볼 수 없지만, 서버 기록은 만료·정리 때까지 남을 수
                    있어요. 장기 보관·재접근 기능은 제공하지 않아요.
                  </p>
                </>
              )}
              <h2>외부 AI 처리</h2>
              <p>
                데모는 외부 AI로 보내지 않아요. 실제 모드에서는 가린 설명·선택
                답변·계약 문구와 검토한 점검 소견·상대방 답변을 OpenAI에
                전송해요. 응답 저장은 store:false로 비활성화하지만 악용 모니터링
                기록이 기본 최대 30일 보관될 수 있어요. 제공자 계정의 실제 보관
                설정은 공개 전 추가 확인해야 해요.
              </p>
              <h2>별도 연구 동의는 받지 않아요</h2>
              <p>
                문제 사진은 선택이며 별도 동의 후 OpenAI로 보내 관찰해요. 사진
                원본은 방로그 DB에 저장하지 않고 관찰 결과만 기존 결과와 함께
                보관해요. 사진의 얼굴·주소는 자동으로 가리지 않으므로 첨부 전에
                확인해 주세요. 피드백은 선택이며 원문을 학습·연구용으로 별도
                수집하지 않아요.
              </p>
              <h2>법적 판단을 확정하지 않아요</h2>
              <p>
                데모는 가상 결과예요. 실제 AI도 입력과 근거에 따른 조건부
                안내이며 전문가 법률 검토는 아직 완료되지 않았어요.
              </p>
              <p className="small">안내 버전 2026-11-11 · v1.5</p>
            </div>
            <Button secondary onClick={() => go("home")}>
              {t("홈으로 돌아가기")}
            </Button>
          </>
        )}
        {screen === "home" && (
          <section className="history-invite">
            <h2>{t("로그인해서 기록을 확인해 보세요")}</h2>
            <p>
              {t(
                "저장한 수리 안내와 집주인에게 보낼 문구를 다시 볼 수 있어요. 처음 이용할 때는 로그인 없이 시작해도 괜찮아요.",
              )}
            </p>
            <Button secondary onClick={() => go("account")}>
              {t("로그인하고 기록 보기")}
            </Button>
          </section>
        )}
      </main>
      {api.hasSession() && (
        <section className="session-footer" aria-label={t("현재 세션 관리")}>
          {deleteConfirm ? (
            <div className="delete-confirm">
              <p>
                {t(
                  "현재 세션의 입력·결과·피드백을 삭제할까요? 삭제 후에는 복구할 수 없어요.",
                )}
              </p>
              <button
                className="text-button danger"
                disabled={deleting}
                onClick={() => void remove()}
              >
                {deleting ? t("삭제 중…") : t("기록 삭제 확인")}
              </button>
              <button
                className="text-button"
                onClick={() => setDeleteConfirm(false)}
              >
                {t("취소")}
              </button>
            </div>
          ) : (
            <button
              className="text-button muted"
              onClick={() => setDeleteConfirm(true)}
            >
              {t("현재 세션 기록 삭제")}
            </button>
          )}
          <p className="small">
            {config?.storage === "browser"
              ? t("브라우저 임시 보관 · 새로고침하면 삭제")
              : language === "en"
                ? "Temporary server storage · up to 24 hours"
                : `${config?.storage === "database" ? "서버 DB" : "서버 메모리"} 임시 보관 · 최대 24시간`}
          </p>
        </section>
      )}
      <footer className="app-footer">
        <nav aria-label={t("하단 메뉴")}>
          <a href="/admin">{t("공개 관리자 화면")}</a>
          <button className="text-button" onClick={() => go("privacy")}>
            {t("개인정보 안내")}
          </button>
        </nav>
        <small>
          {language === "en"
            ? `Banglog Plus ${releaseLabel} · Pilot`
            : `방로그 Plus ${releaseLabel} · 팀 체험 버전`}
        </small>
        {config?.publicLaunch &&
          (language === "en" ? (
            <details>
              <summary>Service status (Korean)</summary>
              <div lang="ko">
                <Status compact />
              </div>
            </details>
          ) : (
            <Status compact />
          ))}
      </footer>
    </div>
  );
}
