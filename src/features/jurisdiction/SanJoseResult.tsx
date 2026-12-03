import { useRef, useState } from "react";
import type { CaRepairScenario } from "../../../shared/ca-repair";
import { sanJosePrices } from "../../../shared/san-jose-prices";
import type { UsGuideInput } from "../../../shared/us-guide";
import { useLanguage } from "../../app/language";
import { Button } from "../../components/ui/Elements";
import { platform } from "../../platform";
import { sanJoseRepairRequest } from "./san-jose-request";
import { UsPriceCompare } from "./UsPriceCompare";
import { generalRepairRequest } from "./us-repair-request";
import "./san-jose-result.css";

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function RequestEditor({ initial }: { initial: string }) {
  const { language } = useLanguage();
  const en = language === "en";
  const [message, setMessage] = useState(initial);
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const field = useRef<HTMLTextAreaElement>(null);

  async function copy() {
    try {
      await platform.copy(message);
      setStatus("copied");
    } catch {
      field.current?.focus();
      field.current?.select();
      setStatus("manual");
    }
  }

  return (
    <section
      className="result-card us-result-card sj-request"
      aria-labelledby="sj-request-title"
    >
      <h2 id="sj-request-title">
        {en ? "Repair request in English" : "영문 수리 요청문"}
      </h2>
      <textarea
        ref={field}
        aria-label={en ? "Edit repair request" : "영문 수리 요청문 수정"}
        lang="en"
        dir="ltr"
        rows={4}
        value={message}
        onChange={(event) => {
          setMessage(event.target.value);
          setStatus("idle");
        }}
      />
      <Button
        type="button"
        disabled={!message.trim()}
        onClick={() => void copy()}
      >
        {en ? "Copy repair request" : "영문 요청문 복사"}
      </Button>
      <p role="status" className="small">
        {status === "copied" &&
          (en ? "Request copied." : "요청문을 복사했어요.")}
        {status === "manual" &&
          (en
            ? "Select and copy the message above using your device’s Copy command."
            : "위에서 문구를 선택하고 기기의 복사 메뉴를 눌러 주세요.")}
      </p>
    </section>
  );
}

export function SanJoseResult({
  scenario,
  contact,
  issue,
  state = "CA",
  photoObservation,
}: {
  scenario?: CaRepairScenario;
  state?: string;
  photoObservation?: string;
  contact: UsGuideInput["contact"];
  issue: UsGuideInput["issue"];
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const prices = scenario ? sanJosePrices(scenario).slice(0, 3) : [];
  const request = scenario
    ? sanJoseRepairRequest(scenario, contact, issue)
    : generalRepairRequest(issue, contact);

  const message = photoObservation
    ? request + "\n" + photoObservation
    : request;
  return (
    <>
      <UsPriceCompare
        key={[state, issue, scenario, language].join("-")}
        state={state}
        issue={issue}
        scenario={scenario}
      >
        {prices.length > 0 ? (
          <>
            <ul>
              {prices.map((price) => (
                <li key={price.id}>
                  <div className="sj-price-line">
                    <h3>{en ? price.labelEn : price.labelKo}</h3>
                    <strong>{dollars.format(price.priceUsd)}</strong>
                  </div>
                  <p>{en ? price.scopeEn : price.scopeKo}</p>
                  <div className="sj-price-source">
                    <a href={price.url} target="_blank" rel="noreferrer">
                      {price.provider}
                      <span aria-hidden="true"> ↗</span>
                    </a>
                    {price.localStoreUrl && (
                      <a
                        href={price.localStoreUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {en ? "Local store details" : "지역 매장 안내"}
                      </a>
                    )}
                    <span>
                      {price.kind === "product"
                        ? en
                          ? "Retail price"
                          : "제품 소매가"
                        : en
                          ? "Published service rate"
                          : "업체 공개 요금"}{" "}
                      · {en ? "Checked" : "확인"}{" "}
                      <time dateTime={price.checkedAt}>{price.checkedAt}</time>
                    </span>
                  </div>
                </li>
              ))}
            </ul>
            <p className="sj-prices-note">
              {en
                ? "Use these USD prices for comparison. Ask for a written quote and confirm who will pay before booking."
                : "비교용 달러 가격이에요. 예약 전 서면 견적을 받아 실제 금액과 부담 주체를 확인하세요."}
            </p>
          </>
        ) : scenario ? (
          <p className="sj-prices-note">
            {en
              ? "There’s no verified San Jose price for this selection yet. Ask maintenance to identify the work and itemize the visit, parts and labor."
              : "이 선택에 맞는 산호세 가격 자료는 아직 없어요. 관리 담당자에게 필요한 작업을 확인한 뒤 출장비·부품비·공임을 나눈 견적을 요청하세요."}
          </p>
        ) : null}
      </UsPriceCompare>
      <RequestEditor key={message} initial={message} />
    </>
  );
}
