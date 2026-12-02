import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../app/language";
import { platform } from "../../platform";
import { guideLink, type GuideRegion } from "./residence";

export function ShareGuide({ region }: { region: GuideRegion }) {
  const { language } = useLanguage();
  const en = language === "en";
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const field = useRef<HTMLInputElement>(null);
  const url = guideLink(language, region);

  useEffect(() => {
    if (status === "manual") {
      field.current?.focus();
      field.current?.select();
    }
  }, [status]);

  async function share() {
    const payload = { title: en ? "Banglog Plus" : "방로그 Plus", url };
    setStatus("idle");
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(payload);
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await platform.copy(url);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

  return (
    <div className="guide-share">
      <button
        type="button"
        className="service-menu-item"
        onClick={() => void share()}
      >
        {en ? "Share this guide" : "이 지역 가이드 공유"}
      </button>
      {status === "copied" && (
        <p role="status" className="small">
          {en ? "Guide link copied." : "이 지역 가이드 링크를 복사했어요."}
        </p>
      )}
      {status === "manual" && (
        <label className="small">
          {en
            ? "Select and copy this guide link"
            : "이 링크를 선택해 복사하세요"}
          <input
            ref={field}
            type="text"
            readOnly
            value={url}
            dir="ltr"
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </div>
  );
}
