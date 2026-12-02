import { useEffect, useState } from "react";
import type { ConnectionStatus } from "../../../shared/admin";
import type { Language } from "../../app/language";

const offlineDemo =
  import.meta.env.MODE === "hosted" &&
  import.meta.env.VITE_CONNECTED_MODE !== "true";

export function Status({
  expanded = false,
  compact = false,
  language = "ko",
}: {
  expanded?: boolean;
  compact?: boolean;
  language?: Language;
}) {
  const en = language === "en";
  const copy = (ko: string, english: string) => (en ? english : ko);
  const locale = en ? "en-US" : "ko-KR";
  const [open, setOpen] = useState(expanded);
  const [value, setValue] = useState<ConnectionStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open || offlineDemo) return;
    const controller = new AbortController();
    async function readStatus() {
      try {
        const response = await fetch(
          (import.meta.env.VITE_API_BASE_URL ?? "") + "/api/status",
          { cache: "no-store", credentials: "omit", signal: controller.signal },
        );
        if (!response.ok) throw new Error("STATUS_UNAVAILABLE");
        const status: ConnectionStatus = await response.json();
        if (!status?.ai || !status.knowledge || !status.checkedAt)
          throw new Error("STATUS_INVALID");
        if (!controller.signal.aborted) setValue(status);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void readStatus();
    return () => controller.abort();
  }, [open, attempt]);

  function resetCheck() {
    setBusy(true);
    setFailed(false);
    setValue(null);
  }

  const connected = (status: string) =>
    status === "connected"
      ? copy("연결됨", "Connected")
      : copy("연결 확인 필요", "Check connection");

  return (
    <section
      className={`connection-panel ${compact ? "connection-compact" : ""}`}
    >
      <button
        className="text-button"
        type="button"
        onClick={() => {
          if (!open) resetCheck();
          setOpen(!open);
        }}
        aria-expanded={open}
      >
        {open
          ? copy("연결 상태 접기", "Hide connection status")
          : copy("연결 상태 확인", "Check connection status")}
      </button>
      {open && (
        <div className="connection-body">
          {offlineDemo ? (
            <p className="small">
              {copy(
                "이 체험판은 브라우저에서 실행돼요. 서버 연결은 사용하지 않아요.",
                "This demo runs in your browser without a server connection.",
              )}
            </p>
          ) : (
            <>
              <p className="small">
                {copy(
                  "설정 여부와 실제 응답 기록을 구분해 보여드려요.",
                  "Check the service configuration and the latest recorded GPT response.",
                )}
              </p>
              {failed && (
                <p role="alert">
                  {copy(
                    "서버 상태를 확인하지 못했어요. 잠시 후 다시 확인해 주세요.",
                    "Couldn’t check the server status. Please try again.",
                  )}
                </p>
              )}
              {value && (
                <>
                  <dl className="status-list">
                    <div>
                      <dt>{copy("서비스", "Service")}</dt>
                      <dd>v{value.version}</dd>
                    </div>
                    <div>
                      <dt>{copy("백엔드 API", "Backend API")}</dt>
                      <dd>{connected(value.api)}</dd>
                    </div>
                    <div>
                      <dt>{copy("데이터베이스", "Database")}</dt>
                      <dd>{connected(value.database)}</dd>
                    </div>
                    <div>
                      <dt>
                        {copy("한국 가이드 검색 근거", "Korean guide sources")}
                      </dt>
                      <dd>{value.knowledge.count}</dd>
                    </div>
                    <div>
                      <dt>GPT</dt>
                      <dd>
                        {value.ai.mode === "mock"
                          ? copy("데모 모드", "Demo mode")
                          : value.ai.configured
                            ? copy("연결 설정됨", "Configured")
                            : copy("설정 필요", "Setup needed")}
                      </dd>
                    </div>
                    <div>
                      <dt>
                        {copy("최근 GPT 성공", "Last recorded GPT success")}
                      </dt>
                      <dd>
                        {value.ai.lastSuccess
                          ? new Date(value.ai.lastSuccess).toLocaleString(
                              locale,
                            )
                          : copy(
                              "아직 확인 기록 없음",
                              "No success recorded yet",
                            )}
                      </dd>
                    </div>
                  </dl>
                  {value.ai.lastFailure &&
                    (!value.ai.lastSuccess ||
                      value.ai.lastFailure > value.ai.lastSuccess) && (
                      <p className="notice">
                        {copy(
                          "최근 AI 연결 또는 응답 검증에 실패한 기록이 있어요. 기본 안내로 전환될 수 있어요.",
                          "The latest AI request or response check failed. The guide may show fallback steps.",
                        )}
                      </p>
                    )}
                  <p className="small">
                    {value.ai.model ??
                      copy("모델 미설정", "No model configured")}{" "}
                    · {new Date(value.checkedAt).toLocaleTimeString(locale)}
                  </p>
                </>
              )}
              <button
                className="button secondary"
                type="button"
                disabled={busy}
                onClick={() => {
                  resetCheck();
                  setAttempt((a) => a + 1);
                }}
              >
                {busy
                  ? copy("확인 중…", "Checking…")
                  : copy("상태 새로고침", "Refresh status")}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
