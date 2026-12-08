import {
  clearCase,
  koreanSnapshot,
  readKoreanCase,
  storeCase,
  type OmittedField,
} from "./case-draft";
import { RestoredCase } from "../components/ui/RestoredCase";
import { GuideFooter } from "../components/ui/GuideFooter";
import { ServiceMenu } from "../components/ui/ServiceMenu";
import { CountryPicker } from "../features/jurisdiction/CountryPicker";
import { UsGuidePrivacy } from "../features/jurisdiction/UsGuidePrivacy";
import {
  readResidence,
  saveResidence,
  syncGuideAddress,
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
import { publicDashboardAllowed } from "../../shared/release";
import { localizedRepairMessage } from "./localized-message";
import { EnglishGuide } from "../features/analysis/EnglishGuide";
import { EnglishPrivacy } from "./EnglishPrivacy";
import type { PlatformAdapter } from "../platform";
import { makeAnalysis } from "../../shared/analysis";
import {
  canLinkGuide,
  type RepairGuide,
  type RepairImport,
} from "../../shared/repair-guide";
import type { InspectionKey } from "../features/repair/InspectionChecklist";
import { applyQuestionPatch } from "../../shared/questions";
import { adjacentQuestion, questionSteps } from "../../shared/drain";
import { Status } from "../features/status/Status";
import {
  lazy,
  type LazyExoticComponent,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { Analysis, AppConfig, Intake, Issue } from "../../shared/schema";
import { defaultIntake } from "../../shared/schema";
import { hasDanger, sanitizeIntake } from "../../shared/safety";
import { api, ApiResponseError, isTossServerReady } from "./api";
import { References } from "../features/references/References";
import { Home, IssuePicker } from "../features/intake/Start";
import { Questions } from "../features/questions/Questions";
import { Review } from "../features/questions/Review";
import { Result } from "../features/analysis/Result";
import { Message } from "../features/message/Message";
import { Feedback } from "../features/feedback/Feedback";
import { Button, SectionTitle } from "../components/ui/Elements";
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
const analysisConnectionError =
  "입력한 내용은 이 화면에 남아 있어요. 인터넷 연결을 확인하고 다시 시도해 주세요.";
type Location = {
  screen: Screen;
  step: number;
  fromMenu?: boolean;
  editing?: boolean;
  krFlow?: string;
};
const protectedScreens: Screen[] = [
  "questions",
  "review",
  "loading",
  "result",
  "message",
  "feedback",
];
function recoverLocation(
  raw: Location | null,
  caseId: string | undefined,
  hasResult = false,
  guestOnly = false,
): Location {
  if (guestOnly && raw?.screen === "account")
    return { screen: "home", step: 0 };
  if (!guestOnly && new URLSearchParams(window.location.search).has("account"))
    return {
      screen: "account",
      step: 0,
      fromMenu: raw?.screen === "account" && raw.fromMenu === true,
      krFlow: caseId,
    };
  if (
    !raw ||
    ![
      "repair",
      "account",
      "home",
      "issue",
      "privacy",
      "references",
      ...protectedScreens,
    ].includes(raw.screen)
  )
    return { screen: "home", step: 0 };
  if (protectedScreens.includes(raw.screen)) {
    if (!caseId || raw.krFlow !== caseId) return { screen: "issue", step: 0 };
    if (
      raw.screen === "loading" ||
      (!hasResult && ["result", "message", "feedback"].includes(raw.screen))
    )
      return { ...raw, screen: "review", step: 0 };
  }
  return Number.isSafeInteger(raw.step) && raw.step >= 0 && raw.step <= 12
    ? raw
    : { ...raw, step: 0 };
}
export interface TossIntegration {
  platform: PlatformAdapter;
  pickPhotos?: (source: "camera" | "album", limit: number) => Promise<File[]>;
  onBack: (listener: () => void) => () => void;
  close: () => Promise<void>;
  nativeNavigation: boolean;
}
type AppProps = {
  toss?: TossIntegration;
  Account?: LazyExoticComponent<
    typeof import("../features/account/Account").Account
  >;
  UsRepairGuide?: LazyExoticComponent<
    typeof import("../features/jurisdiction/UsRepairGuide").UsRepairGuide
  >;
};
export default function App({ toss, Account, UsRepairGuide }: AppProps) {
  const { language, setLanguage, t } = useLanguage();
  const [residence, setResidence] = useState<Residence>(() =>
    toss ? { country: "KR", state: "", chosen: true } : readResidence(language),
  );
  const [initialCase] = useState(() => {
    const entry = window.history.state as Location | null;
    const draft =
      !toss && residence.country === "KR"
        ? readKoreanCase(entry?.krFlow)
        : null;
    const id = draft ? entry?.krFlow : undefined;
    return {
      draft,
      id,
      location: toss
        ? { screen: "home" as const, step: 0 }
        : recoverLocation(entry, id),
    };
  });
  const krFlow = useRef(initialCase.id);
  const [location, setLocation] = useState<Location>(initialCase.location);
  const [restored, setRestored] = useState(Boolean(initialCase.draft));
  const [omitted, setOmitted] = useState<OmittedField[]>(
    initialCase.draft?.omitted ?? [],
  );
  const [confirmSafety, setConfirmSafety] = useState(
    initialCase.draft?.confirmSafety ?? false,
  );
  const { screen } = location;
  const showingUS = residence.country === "US" && screen !== "account";
  function selectResidence(next: Residence) {
    setResidence(next);
  }
  useEffect(() => {
    if (toss) return;
    if (residence.chosen || residence.country === "US")
      saveResidence(residence);
    // In-app history restores a screen, while the user’s active region and
    // language continue to determine the guide and the address they can share.
    const sync = () => syncGuideAddress(language, residence);
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [language, residence, toss]);
  const [repairOpened, setRepairOpened] = useState(
    initialCase.location.screen === "repair",
  );
  const [input, setInput] = useState<Intake>(
    initialCase.draft?.input ?? { ...defaultIntake },
  );
  const step =
    screen === "questions" &&
    !location.editing &&
    !questionSteps(input, !!toss).includes(location.step)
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
  const [deviceResult, setDeviceResult] = useState(false);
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
  const lastAnalysis = useRef<{
    key: string;
    version: number;
    language: string;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [configAttempt, setConfigAttempt] = useState(0);
  const [configUnavailable, setConfigUnavailable] = useState(false);
  const pending = useRef<{ key: string; controller: AbortController } | null>(
    null,
  );
  const busy = useRef(false);
  const version = useRef(input.inputVersion);
  const resultAvailable = useRef(false);
  useEffect(() => {
    resultAvailable.current = result?.inputVersion === input.inputVersion;
  }, [input.inputVersion, result]);
  useEffect(() => {
    if (krFlow.current && !showingUS && !toss) {
      storeCase(
        "kr",
        krFlow.current,
        koreanSnapshot(input, photos.length > 0, omitted, confirmSafety),
      );
    }
  }, [input, photos, omitted, confirmSafety, showingUS, toss]);
  function beginCase() {
    krFlow.current = crypto.randomUUID();
    setRestored(false);
    setOmitted([]);
    setConfirmSafety(false);
  }
  const editingQuestion = screen === "questions" && location.editing === true;
  const go = useCallback(
    (
      next: Screen,
      nextStep = 0,
      replace = false,
      fromMenu = false,
      editing = false,
    ) => {
      const value = {
        screen: next,
        step: nextStep,
        fromMenu,
        ...(editing ? { editing: true } : {}),
        krFlow: krFlow.current,
      };
      const url = new URL(window.location.href);
      if (next === "account" && fromMenu) url.searchParams.set("account", "1");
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
    },
    [],
  );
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
        if (alive) {
          setConfig(c);
          setConfigUnavailable(false);
        }
      })
      .catch(() => {
        if (alive) setConfigUnavailable(true);
      });
    return () => {
      alive = false;
    };
  }, [configAttempt, showingUS]);
  useEffect(() => {
    if (toss || !window.history.state?.usFlow)
      window.history.replaceState(initialCase.location, "");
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
      const next = recoverLocation(
        target,
        krFlow.current,
        resultAvailable.current,
        !!toss,
      );
      setLocation(next);
      if (!event.state?.usFlow && next !== target)
        window.history.replaceState(next, "");

      setError("");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [initialCase.location, toss]);
  useEffect(() => {
    if (!toss) return;
    return toss.onBack(() => {
      const dialog = document.querySelector<HTMLDialogElement>("dialog[open]");
      if (dialog) {
        dialog.close();
        return;
      }
      const menu = document.querySelector<HTMLButtonElement>(
        '.service-menu-trigger[aria-expanded="true"]',
      );
      if (menu) {
        menu.click();
        return;
      }
      if (window.history.state?.screen === "home" || !window.history.state)
        void toss
          .close()
          .catch(() => setError("토스 상단의 닫기 버튼을 눌러주세요."));
      else window.history.back();
    });
  }, [toss]);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.querySelectorAll<HTMLElement>("h1").forEach((heading) => {
      if (!heading.closest("[hidden]")) heading.focus({ preventScroll: true });
    });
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
    beginCase();
    setFollowupId(undefined);
    setRepairImport(null);
    setInspectionQuestions([]);
    setDraft(null);
    setAccepted(false);
    setPhotos([]);
    setPhotoConsent(false);
    setCoveredPhotos([]);
    photoRequest.current = null;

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
  function localGuide() {
    if (!toss || hasDanger(input) || confirmSafety || busy.current) return;
    const safe = sanitizeIntake(input);
    setInput(safe);
    setResult(
      makeAnalysis(safe, crypto.randomUUID(), "mock", "toss-local-rules"),
    );
    setDeviceResult(true);
    setDraft(null);
    setPhotos([]);
    setPhotoConsent(false);
    setInspectionQuestions([]);
    go("result");
  }
  async function analyze() {
    if (confirmSafety || (toss && !isTossServerReady(config))) return;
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
    if (busy.current || !accepted || (photos.length > 0 && !photoConsent))
      return;
    busy.current = true;
    setPreparing(true);
    setError("");
    const previous = lastAnalysis.current;
    let nextInput = input;
    if (
      previous?.version === input.inputVersion &&
      previous.language !== language
    ) {
      nextInput = { ...input, inputVersion: ++version.current };
      setInput(nextInput);
    }
    // Replaying an unanswered POST must address the same server record.
    const key =
      previous?.version === nextInput.inputVersion
        ? previous.key
        : crypto.randomUUID();
    lastAnalysis.current = { key, version: nextInput.inputVersion, language };
    const controller = new AbortController();
    const request = { key, controller };
    pending.current = request;
    go("loading");
    try {
      await api.session();
      if (pending.current !== request) return;
      const response = await api.analyze(
        sanitizeIntake(nextInput),
        key,
        controller.signal,
        photoPayload(),
        undefined,
        language,
      );
      if (pending.current !== request) return;
      setResult(response);
      setDeviceResult(false);
      setDraft(null);
      setInspectionQuestions([]);
      go("result", 0, true);
    } catch (e) {
      if (pending.current !== request || controller.signal.aborted) return;
      if (e instanceof DOMException && e.name === "AbortError") return;
      go("review", 0, true);
      const indeterminate =
        e instanceof TypeError ||
        e instanceof SyntaxError ||
        (e instanceof ApiResponseError &&
          e.status >= 500 &&
          (!e.code ||
            e.code === "STORAGE_FAILURE" ||
            e.code === "INTERNAL_ERROR"));
      if (
        toss &&
        e instanceof ApiResponseError &&
        e.code === "CONSENT_REQUIRED"
      ) {
        setAccepted(false);
        setPhotoConsent(false);
        setConfig(null);
        setConfigAttempt((attempt) => attempt + 1);
        setError(
          "처리 안내가 변경됐어요. 현재 세션 기록을 삭제하거나 미니앱을 다시 열어 새 안내를 확인해 주세요.",
        );
      } else if (indeterminate) {
        setError(analysisConnectionError);
      } else {
        setError(e instanceof Error ? e.message : "분석 중 문제가 생겼어요.");
        if (!(e instanceof ApiResponseError && e.code === "IN_PROGRESS")) {
          version.current++;
          setInput((p) => ({ ...p, inputVersion: version.current }));
        }
      }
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
    if (
      !previous?.photoAnalysis ||
      busy.current ||
      !accepted ||
      deviceResult ||
      (toss && !isTossServerReady(config))
    )
      return;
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
  function clearClientDraft() {
    clearCase("kr");
    krFlow.current = undefined;
    setRestored(false);
    setOmitted([]);
    setConfirmSafety(false);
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
    lastAnalysis.current = null;
    version.current = 1;
    setAccepted(false);
  }
  async function remove() {
    setDeleting(true);
    setError("");
    try {
      await api.remove();
      pending.current?.controller.abort();
      pending.current = null;
      clearClientDraft();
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
  function openRepair(request: RepairImport | null = null, fromMenu = false) {
    setRepairImport(request);
    setRepairFrom(screen);
    setRepairOpened(true);
    go("repair", 0, false, fromMenu);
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
  function reopenGuide(guide: RepairGuide, recordId: string) {
    beginCase();
    const id = guide.result.analysisId;
    const kind = guide.result.messageKind;
    version.current = guide.intake.inputVersion;
    setInput(guide.intake);
    setResult(guide.result);
    setDeviceResult(true);
    setDraft({ id, kind, edits: { [`${language}:${kind}`]: guide.draft } });
    setPhotos([]);
    setPhotoConsent(false);
    setCoveredPhotos([]);
    setAccepted(false);
    setRepairImport(null);
    setFollowupId(recordId);
    setInspectionQuestions([]);
    photoRequest.current = null;
    lastAnalysis.current = null;
    go("result");
  }
  function followup(next: Intake, recordId: string) {
    beginCase();
    setFollowupId(recordId);
    setRepairImport(null);
    setPhotos([]);
    setPhotoConsent(false);
    setCoveredPhotos([]);
    photoRequest.current = null;
    setAccepted(false);
    setResult(null);
    setDraft(null);

    version.current++;
    setInput({ ...next, inputVersion: version.current });
    go("review");
  }
  const showResult =
    ["result", "message", "feedback"].includes(screen) &&
    (screen !== "feedback" || !deviceResult) &&
    result?.inputVersion === input.inputVersion;
  const koreanGuide =
    showResult && screen === "result" ? (
      <Result
        result={result!}
        intake={input}
        showOverview={language === "ko"}
        platform={toss?.platform}
        photoBusy={photoBusy}
        onPhotoConfirm={
          !deviceResult && supportsPhotoDeviceDetails(input)
            ? (device) => void updatePhoto(device)
            : undefined
        }
        onPhotoRetry={
          !deviceResult &&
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
        onFeedback={deviceResult ? undefined : () => go("feedback")}
        onSave={toss ? undefined : () => go("account")}
      />
    ) : null;
  function changeCountry(country: Residence["country"]) {
    const state =
      country === "US" && language === "en" && !residence.state
        ? "CA"
        : residence.state;
    selectResidence({ country, state, chosen: true });
    if (country !== residence.country) {
      clearCase(residence.country === "US" ? "us" : "kr");
      krFlow.current = undefined;
      setRestored(false);
      go("home", 0, true);
    }
  }

  if (showingUS && UsRepairGuide)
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
          onOpenAccount={() => go("account", 0, false, true)}
        />
      </Suspense>
    );
  const showKoreanUtilities =
    residence.country === "KR" && screen !== "loading";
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
        {!toss && (
          <button
            className="text-button language-switch"
            type="button"
            lang={language === "en" ? "ko" : "en"}
            aria-label={
              language === "en" ? "한국어로 전환" : "Switch to English"
            }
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
        )}
        <ServiceMenu
          guestOnly={!!toss}
          region={residence}
          key={screen}
          onAccount={
            !toss && screen !== "loading" && screen !== "account"
              ? () => go("account", 0, false, true)
              : undefined
          }
          onRepair={
            showKoreanUtilities && screen !== "repair"
              ? () => openRepair(null, true)
              : undefined
          }
          onReferences={
            showKoreanUtilities && screen !== "references"
              ? () => go("references", 0, false, true)
              : undefined
          }
          onPrivacy={
            showKoreanUtilities && screen !== "privacy"
              ? () => go("privacy", 0, false, true)
              : undefined
          }
          connection={toss ? undefined : <Status compact language={language} />}
          showAdmin={!toss && publicDashboardAllowed()}
        />
      </header>
      <main id="main">
        <div className="top-nav">
          {!toss?.nativeNavigation &&
            screen !== "home" &&
            screen !== "loading" && (
              <button
                className="back-button"
                aria-label={t("뒤로가기")}
                onClick={() => {
                  if (location.fromMenu) {
                    window.history.back();
                  } else if (screen === "questions" && editingQuestion) {
                    go("review");
                  } else if (screen === "questions" && step > 0)
                    go("questions", adjacentQuestion(input, step, -1, !!toss));
                  else if (screen === "questions") go("issue");
                  else if (screen === "review" && followupId) go("repair");
                  else if (screen === "review") go("questions", 6);
                  else if (screen === "repair") {
                    setRepairImport(null);
                    go(repairFrom);
                  } else if (["message", "feedback"].includes(screen))
                    go("result");
                  else if (screen === "result")
                    go(deviceResult && followupId ? "repair" : "review");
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
        {!toss && screen === "home" && (
          <CountryPicker country="KR" onChange={changeCountry} />
        )}
        {repairOpened && (
          <div hidden={screen !== "repair"}>
            <Suspense
              fallback={
                <p role="status">{t("수선 기록을 준비하고 있어요…")}</p>
              }
            >
              <RepairWorkspace
                platform={toss?.platform}
                onOpenGuide={toss ? reopenGuide : undefined}
                request={repairImport}
                onDismissImport={() => setRepairImport(null)}
                onFollowup={followup}
              />
            </Suspense>
          </div>
        )}
        {Account && !toss && screen === "account" && (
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
        {restored && ["questions", "review"].includes(screen) && (
          <RestoredCase
            discard={() => {
              clearClientDraft();
              go("home", 0, true);
            }}
            omitted={omitted.filter((field) =>
              field === "photo"
                ? !photos.length
                : field === "contract"
                  ? !input.contract
                  : field === "technician"
                    ? !input.details?.technicianNote
                    : !input.details?.reply,
            )}
            edit={(field) => {
              if (field === "photo") {
                if (screen !== "review") go("review");
                requestAnimationFrame(() =>
                  document
                    .querySelector<HTMLElement>(".photo-file-label input")
                    ?.focus(),
                );
              } else {
                go(
                  "questions",
                  field === "contract" ? 6 : 3,
                  false,
                  false,
                  true,
                );
                requestAnimationFrame(() => {
                  const input = document.getElementById("resume-" + field);
                  input?.closest("details")?.setAttribute("open", "");
                  input?.focus();
                });
              }
            }}
          />
        )}
        {confirmSafety && ["questions", "review"].includes(screen) && (
          <aside className="safety-notice" role="alert">
            <p>
              {language === "en"
                ? "A note left out of this draft mentioned danger. If danger continues, move to safety and contact 119."
                : "복원에서 제외한 원문에 위험 신호가 있었어요. 위험이 계속되면 안전한 곳에서 119에 연락하세요."}
            </p>
            <a href="tel:119">{t("119에 전화하기")}</a>
            <button
              className="text-button"
              onClick={() => {
                setConfirmSafety(false);
                go("questions", 5);
              }}
            >
              {language === "en"
                ? "I’m safe and ready to recheck the danger signs"
                : "현재 안전하며 위험 신호를 다시 확인할게요"}
            </button>
          </aside>
        )}
        {configUnavailable && !config && (
          <div className="error" role="alert">
            {language === "en"
              ? "Couldn’t connect to the guide. You can keep answering while you reconnect."
              : "서버에 연결하지 못했어요. 질문에는 계속 답할 수 있어요."}
            <button
              className="text-button"
              onClick={() => {
                setConfigUnavailable(false);
                setConfigAttempt((c) => c + 1);
              }}
            >
              {t("연결 다시 시도")}
            </button>
          </div>
        )}
        {error && (
          <div className="error" role="alert">
            {error === analysisConnectionError
              ? language === "en"
                ? "Your answers are still here. Check your internet connection and try again."
                : error
              : language === "en"
                ? "Something went wrong. Check your connection or try again shortly."
                : error}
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
          />
        )}
        {screen === "references" && (
          <References tossGuest={!!toss} onStart={() => go("issue")} />
        )}
        {screen === "issue" && <IssuePicker onPick={pick} />}
        {screen === "questions" && !confirmSafety && (
          <>
            <Questions
              tossGuest={!!toss}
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
                  go("questions", 3, false, false, true);
                  return;
                }
                if (step === 6 || editingQuestion) {
                  setInput((previous) => sanitizeIntake(previous));
                  go("review");
                } else go("questions", adjacentQuestion(next, step, 1, !!toss));
              }}
            />
          </>
        )}
        {screen === "review" && !confirmSafety && (
          <Review
            tossGuest={!!toss}
            pickPhotos={toss?.pickPhotos}
            onLocalGuide={toss ? localGuide : undefined}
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
              setResult(null);
              go("questions", s, false, false, true);
            }}
            retryConnection={error === analysisConnectionError}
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
            platform={toss?.platform}
            recordCopy={!deviceResult}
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
            onSave={toss ? undefined : () => go("account")}
            onFeedback={deviceResult ? undefined : () => go("feedback")}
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
              {!toss && <UsGuidePrivacy language="ko" />}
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
                {toss
                  ? "분석 결과와 직접 저장한 기기 기록에 포함될 수 있어요."
                  : "분석·회원 기록에 포함될 수 있어요."}
                얼굴·주소·이름·연락처·제품번호와 QR은 첨부 전에 가려 주세요.
              </p>
              {!toss && (
                <>
                  <h2>선택적으로 로그인하고 기록을 보관해요</h2>
                  <p>
                    이메일 계정으로 로그인한 뒤 직접 저장한 답변과 결과는 내
                    계정에 최대 90일 보관해요. 내 기록에서 직접 삭제할 수
                    있어요. 로그인 정보는 이 브라우저에 보관되므로 공용
                    기기에서는 로그아웃하세요. 현재 세션 기록 삭제는 계정에 별도
                    저장한 기록을 삭제하지 않아요.
                  </p>
                </>
              )}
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
              {!toss && (
                <>
                  <h2>선택한 건물 정보</h2>
                  <p>
                    주소 검색은 카카오 우편번호 서비스, 건축물 조회는 공공데이터
                    API를 이용해요. 검색한 주소와 지번은 조회에만 쓰고
                    분석·기록에 저장하지 않아요. 선택한
                    용도·구조·사용승인일·층수·조회시각과 추가 답변은 분석에
                    활용하고 결과와 함께 보관해요. 실제 AI 모드에서는 이 건물
                    특성도 AI에 전달해요.
                  </p>
                  <h2>이 탭에서 이어 쓰기</h2>
                  <p>
                    선택한 답변, 건물 특성, 수리 이력·담당자 선택과 개인정보
                    패턴을 가린 상황 설명·직접 입력은 이 탭에 최대 24시간 임시
                    보관해요. 검색 주소, 계약 원문, 기사 소견, 상대방 답변 원문,
                    사진, 동의와 분석 결과는 작성본에서 제외해요. 새로고침 후
                    필요한 항목을 다시 추가할 수 있어요. 직접 입력에는 이름이나
                    주소 같은 개인정보를 적지 마세요.
                  </p>
                </>
              )}
              {toss && (
                <p>
                  저장하지 않은 답변과 사진은 새로고침하거나 미니앱을 닫으면
                  지워져요. 기기 기록장에는 별도로 동의해 저장한 자료만 남아요.
                </p>
              )}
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
                    분석 결과와 피드백은 현재 페이지의 메모리에만 있어요. 서버나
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
                  <h2>
                    {toss
                      ? "비회원 기록은 24시간 동안 열람할 수 있어요"
                      : "최대 24시간 임시 보관해요"}
                  </h2>
                  {toss ? (
                    <p>
                      만료된 기록은 정기 삭제 작업 때 지워져요. 현재 비회원
                      세션에서 기록 삭제를 직접 요청할 수 있어요.
                    </p>
                  ) : (
                    <p>
                      메모리 모드는 서버 메모리에, DB 모드는 서버 DB에 보관해요.
                      서버 메모리는 재시작 시 없어져요. 분석 후 기록 삭제
                      버튼으로 직접 삭제할 수 있어요. 만료된 기록은 1분 간격
                      정리 대상이에요.
                    </p>
                  )}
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
              <p className="small">안내 버전 2026-12-02 · v1.5</p>
            </div>
            <Button secondary onClick={() => go("home")}>
              {t("홈으로 돌아가기")}
            </Button>
          </>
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
              ? t("분석 결과 · 새로고침하면 삭제")
              : language === "en"
                ? "Temporary server storage · up to 24 hours"
                : toss
                  ? "비회원 기록 열람 24시간 · 만료 후 정기 삭제"
                  : `${config?.storage === "database" ? "서버 DB" : "서버 메모리"} 임시 보관 · 최대 24시간`}
          </p>
        </section>
      )}
      <GuideFooter config={config} />
    </div>
  );
}
