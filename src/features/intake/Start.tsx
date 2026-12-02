import { IssueCard } from "../../components/ui/IssueCard";
import { useLanguage } from "../../app/language";
import { issueChoices } from "../../../shared/questions";
import { lightingTitle } from "../../../shared/lighting";
import type { Intake, Issue } from "../../../shared/schema";
import { Button, ArrowIcon, SectionTitle } from "../../components/ui/Elements";
export function Home({
  onStart,
  onLighting,
  region = "KR",
}: {
  onStart: () => void;
  onLighting: () => void;
  region?: "KR" | "US";
}) {
  const { t } = useLanguage();
  const us = region === "US";
  const benefits = us
    ? [
        ["누구에게", "알릴지"],
        ["무엇을", "기록할지"],
        ["우리 주의", "공식 자료"],
      ]
    : [
        ["누구에게", "수리 요청할지"],
        ["비용 협의 전", "확인할 근거"],
        ["집주인에게", "보낼 문구"],
      ];
  return (
    <div className="home">
      <div className="home-copy">
        <p className="eyebrow home-audience">
          {t(
            us
              ? "미국 세입자를 위한 집 수리 가이드"
              : "전·월세 세입자를 위한 집 수리 가이드",
          )}
        </p>
        <h1 tabIndex={-1}>
          {t(us ? "집에 문제가 생기면," : "집 수리비,")}
          <br />
          {t(us ? "어디에 알려야 할까요?" : "누가 부담하나요?")}
        </h1>
        <p className="home-description">
          {t(
            us
              ? "증상과 집주인에게 알린 내용을 고르면,"
              : "증상 몇 가지를 고르면, 수리 요청부터",
          )}
          <br />
          {t(
            us
              ? "다음에 할 일과 거주 주의 공식 자료를 확인할 수 있어요."
              : "비용 협의·집주인에게 보낼 문구까지 정리해요.",
          )}
        </p>
        <p className="home-issues">
          {t(
            us
              ? "누수·곰팡이·난방·배수·퇴실 보증금"
              : "곰팡이·누수·보일러·벽지·장판·배수·옵션 제품",
          )}
          {" · "}
          <button type="button" className="home-lighting" onClick={onLighting}>
            {t(lightingTitle)}
          </button>
        </p>
        <section
          className="home-benefits"
          aria-label={t("방로그에서 확인할 내용")}
        >
          {benefits.map(([first, second], index) => (
            <div key={first}>
              <span aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <strong>
                {t(first)}
                <br />
                {t(second)}
              </strong>
            </div>
          ))}
        </section>
      </div>
      <div className="home-action">
        <Button onClick={onStart}>
          {t("우리 집 수리 문제 확인하기")}
          <ArrowIcon />
        </Button>
        <p className="home-guest">{t("회원가입 없이 바로 확인할 수 있어요")}</p>
        <p className="small disclaimer">
          {t(
            us
              ? "일반 안내이며, 법적 책임은 상황에 따라 달라요."
              : "AI 안내이며, 법적 판단을 확정하지 않아요.",
          )}
        </p>
      </div>
    </div>
  );
}
export function IssuePicker({
  onPick,
}: {
  onPick: (issue: Issue, observation?: Intake["observation"]) => void;
}) {
  const { t } = useLanguage();
  return (
    <>
      <SectionTitle eyebrow={t("상황 확인")} title={t("어떤 문제가 생겼나요?")}>
        <p>{t("가장 먼저 확인하고 싶은 문제를 골라주세요.")}</p>
      </SectionTitle>
      <div className="issue-list">
        {issueChoices.map(({ issue, title, detail, observation }) => (
          <IssueCard
            key={observation ?? issue}
            icon={observation === "light-unknown" ? "lighting" : issue}
            title={t(title)}
            detail={t(detail)}
            onClick={() => onPick(issue, observation)}
          />
        ))}
      </div>
      <p className="small quiet-note">
        {t("사진이나 입주 기록이 없어도 괜찮아요.")}
        <br />
        {t("지금 알고 있는 내용부터 함께 확인해요.")}
      </p>
    </>
  );
}
