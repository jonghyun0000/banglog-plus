import { releaseLabel } from "../../../shared/release";
import type { AppConfig } from "../../../shared/schema";
import { useLanguage } from "../../app/language";

export function GuideFooter({ config }: { config?: AppConfig | null }) {
  const { language, t } = useLanguage();
  return (
    <footer className="app-footer">
      <small>
        {language === "en" ? "Banglog Plus" : "방로그 Plus"} {releaseLabel} ·{" "}
        {config && !config.publicLaunch
          ? t(config.ai === "mock" ? "데모" : "연결 검증")
          : language === "en"
            ? "Pilot"
            : "팀 체험 버전"}
      </small>
    </footer>
  );
}
