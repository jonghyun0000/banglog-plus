import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useLanguage } from "../../app/language";
import { ShareGuide } from "../../features/jurisdiction/ShareGuide";
import type { GuideRegion } from "../../features/jurisdiction/residence";
import "./ServiceMenu.css";

type ServiceMenuProps = {
  region: GuideRegion;
  onAccount?: () => void;
  accountHref?: string;
  accountLabel?: string;
  onRepair?: () => void;
  repairHref?: string;
  onPrivacy?: () => void;
  privacyHref?: string;
  onReferences?: () => void;
  connection?: ReactNode;
  showAdmin?: boolean;
  guestOnly?: boolean;
};

export function ServiceMenu({
  region,
  onAccount,
  accountHref,
  accountLabel,
  onRepair,
  repairHref,
  onPrivacy,
  privacyHref,
  onReferences,
  connection,
  showAdmin = true,
  guestOnly = false,
}: ServiceMenuProps) {
  const { language } = useLanguage();
  const en = language === "en";
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  function dismissToTrigger() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        dismissToTrigger();
      }
    }
    function onNavigate() {
      setOpen(false);
    }
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", onKey);
    window.addEventListener("popstate", onNavigate);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("popstate", onNavigate);
    };
  }, [open]);

  function destination(label: string, action?: () => void, href?: string) {
    if (href)
      return (
        <a
          href={href}
          className="service-menu-item"
          onClick={(event) => {
            setOpen(false);
            if (
              action &&
              !event.metaKey &&
              !event.ctrlKey &&
              !event.shiftKey &&
              !event.altKey &&
              event.button === 0
            ) {
              event.preventDefault();
              action();
            }
          }}
        >
          {label}
        </a>
      );
    if (!action) return null;
    return (
      <button
        type="button"
        className="service-menu-item"
        onClick={() => {
          dismissToTrigger();
          action();
        }}
      >
        {label}
      </button>
    );
  }

  return (
    <div
      className="service-menu"
      ref={container}
      onBlur={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        className="service-menu-trigger"
        ref={trigger}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(!open)}
      >
        <span className="service-menu-glyph" aria-hidden="true">
          <span />
        </span>
        {en ? "Menu" : "메뉴"}
      </button>
      {open && (
        <nav
          id={panelId}
          className="service-menu-panel"
          aria-label={en ? "Service menu" : "서비스 메뉴"}
        >
          {destination(
            accountLabel ??
              (en ? "Sign in to view my records" : "로그인해서 내 기록 보기"),
            onAccount,
            accountHref,
          )}
          {destination(
            en ? "Repair and move-out log" : "수선 요청·퇴실 기록장",
            onRepair,
            repairHref,
          )}
          {destination(
            en ? "Browse repair precedents" : "수리 전 참고 판례 보기",
            onReferences,
          )}
          {!guestOnly && (
            <a
              className="service-menu-original"
              href="https://banglog-puce.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={dismissToTrigger}
            >
              <span>
                <strong>{en ? "Open Banglog" : "방로그로 이동"}</strong>
                <small>
                  {en
                    ? "Move-in and move-out records · new tab"
                    : "입주·퇴실 상태 기록 · 새 탭"}
                </small>
              </span>
              <span aria-hidden="true" className="service-menu-outbound">
                ↗
              </span>
            </a>
          )}
          {showAdmin &&
            destination(
              en ? "Public dashboard" : "공개 관리자 화면",
              undefined,
              "/admin",
            )}
          {destination(
            en ? "Privacy notice" : "개인정보 안내",
            onPrivacy,
            privacyHref,
          )}
          {!guestOnly && <ShareGuide region={region} />}
          {connection}
        </nav>
      )}
    </div>
  );
}
