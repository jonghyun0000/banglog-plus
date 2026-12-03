import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import type { CaRepairScenario } from "../../../shared/ca-repair";
import { knownScenariosForIssue } from "../../../shared/ca-repair";
import type { UsGuideInput } from "../../../shared/us-guide";
import { getUsState } from "../../../shared/us-states";
import {
  usPriceResultSchema,
  type UsPriceItem,
  type UsPriceResult,
  type UsPriceScope,
} from "../../../shared/us-prices";
import { useLanguage } from "../../app/language";
import { Button } from "../../components/ui/Elements";

type Issue = UsGuideInput["issue"];
const scopes: Record<UsPriceScope, [string, string]> = {
  "leak-detection": ["Investigate a water leak", "누수 탐지 점검"],
  "heating-diagnostic": ["Diagnose a heating problem", "난방 설비 고장 점검"],
  "mold-inspection": ["Inspect for mold or moisture", "곰팡이·습기 점검"],
  "single-sink": ["Clear one sink drain", "세면대 한 곳 배수 작업"],
  "multi-backup": [
    "Inspect multiple backed-up drains",
    "여러 배수구 역류 점검",
  ],
  "replaceable-bulb": ["Buy a replacement bulb", "교체용 전구 구매"],
  "fixture-check": ["Inspect a light fixture", "등기구 점검 출장"],
};
const quoteNotes: Record<Issue, [string, string]> = {
  leak: [
    "Ask for separate prices for leak detection, fixing the leak, and drying or restoring damaged surfaces.",
    "누수 탐지, 누수 부위 수리, 손상된 마감재 건조·복구 비용을 따로 요청하세요.",
  ],
  mold: [
    "Compare the inspection fee, area included in the estimate, and whether moisture-source repairs are included.",
    "점검비와 견적에 포함된 면적, 습기 원인 수리까지 포함되는지 비교하세요.",
  ],
  heat: [
    "Ask whether the diagnostic visit is credited toward repairs and whether parts and labor are included.",
    "점검비가 수리비에서 차감되는지, 부품비와 공임이 포함되는지 확인하세요.",
  ],
  plumbing: [
    "Compare the drain being cleared, access point, length covered, and any after-hours fee.",
    "어느 배수관인지, 접근 지점과 작업 길이, 야간 할증이 같은 조건인지 확인하세요.",
  ],
  electrical: [
    "Compare replacement bulbs by socket, brightness and price per bulb. For a fixture, compare the visit fee, included labor and parts.",
    "전구는 소켓·밝기·개당 가격을, 등기구는 출장비·작업 시간·부품비를 비교하세요.",
  ],
  deposit: [
    "Ask for the room, work performed, quantity and receipt for each deduction. Use those details to compare the same work.",
    "공제 항목마다 방 위치, 작업 내용, 수량, 영수증을 받아 같은 작업 범위로 비교하세요.",
  ],
  other: [
    "Ask maintenance to identify the work first, then compare written estimates that separate the visit, parts and labor.",
    "먼저 관리 담당자에게 필요한 작업명을 확인한 뒤 출장비·부품비·공임을 나눈 서면 견적을 비교하세요.",
  ],
};
const inspectionScopes: Partial<Record<Issue, UsPriceScope>> = {
  leak: "leak-detection",
  mold: "mold-inspection",
  heat: "heating-diagnostic",
};
const cityPattern = /^[\p{L}][\p{L}\p{M} .’'-]{0,58}[\p{L}.]$|^[\p{L}]$/u;
const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

const perBulbUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

function PriceRow({
  item,
  en,
  scope,
}: {
  item: UsPriceItem;
  en: boolean;
  scope: UsPriceScope | "";
}) {
  const unit =
    item.unit === "pack"
      ? en
        ? `pack of ${item.quantity}`
        : `${item.quantity}개 묶음`
      : item.unit === "visit"
        ? en
          ? "per visit"
          : "출장 1회"
        : en
          ? "per job"
          : "작업 1건";
  return (
    <li>
      <div className="sj-price-line">
        <h3>{scope ? scopes[scope][en ? 0 : 1] : item.provider}</h3>
        <strong>
          {usd.format(item.priceUsd)}
          {item.priceHighUsd !== undefined &&
            "–" + usd.format(item.priceHighUsd)}
        </strong>
      </div>
      <p>
        {unit}
        {item.unit === "pack" &&
          item.quantity > 1 &&
          (en
            ? ` · ${perBulbUsd.format(item.priceUsd / item.quantity)} per bulb`
            : ` · 개당 ${perBulbUsd.format(item.priceUsd / item.quantity)}`)}
        {item.basis === "retail" && (en ? " · retail" : " · 소매가")}
        {item.basis === "flat" &&
          (en ? " · published fee" : " · 업체 게시 요금")}
        {item.basis === "typical-range" &&
          (en ? " · typical range" : " · 업체 제시 범위")}{" "}
        · {item.area}
      </p>
      <p>{item.description}</p>
      <div className="sj-price-source">
        <a href={item.url} target="_blank" rel="noreferrer" title={item.title}>
          {item.provider} <span aria-hidden="true">↗</span>
        </a>
        <span>
          {en ? "Page checked" : "원문 조회"}{" "}
          <time dateTime={item.checkedAt}>{item.checkedAt.slice(0, 10)}</time>
        </span>
      </div>
    </li>
  );
}

export function UsPriceCompare({
  state,
  issue,
  scenario,
  children,
}: {
  state: string;
  issue: Issue;
  scenario?: CaRepairScenario;
  children: ReactNode;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const inspection = inspectionScopes[issue];
  const initialScope =
    scenario && scenario !== "unsure" ? scenario : (inspection ?? "");
  const [scope, setScope] = useState<UsPriceScope | "">(initialScope);
  const [city, setCity] = useState(
    scenario && scenario !== "unsure" && state === "CA" ? "San Jose" : "",
  );
  const [opened, setOpened] = useState(!scenario);
  const [searched, setSearched] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<UsPriceResult>();
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  function clearResult() {
    abort.current?.abort();
    abort.current = null;
    setSearched(false);
    setResult(undefined);
    setPending(false);
  }
  const cityName = city.trim();
  const online = scope === "replaceable-bulb";
  const validCity = cityPattern.test(cityName);
  const canLookUp = validCity || (online && !cityName);
  const stateInfo = getUsState(state);
  const choices = inspection ? [inspection] : knownScenariosForIssue(issue);
  const searchTerm = scope ? scopes[scope][0] + " published price" : undefined;
  const externalUrl =
    searchTerm && stateInfo && validCity
      ? "https://www.google.com/search?" +
        new URLSearchParams({
          q: [searchTerm, cityName, stateInfo.nameEn].join(" "),
        })
      : undefined;
  const connected =
    import.meta.env.MODE !== "hosted" ||
    import.meta.env.VITE_CONNECTED_MODE === "true";
  const canCompare = connected && stateInfo && choices.length > 0;
  const showExamples =
    scenario &&
    !searched &&
    (!opened ||
      (cityName.toLowerCase() === "san jose" && scope === initialScope) ||
      (scenario === "unsure" && !scope));
  async function compare(event: FormEvent) {
    event.preventDefault();
    if (!canLookUp || !scope || !stateInfo) return;
    clearResult();
    const controller = new AbortController();
    abort.current = controller;
    setSearched(true);
    setPending(true);
    const timer = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(
        (import.meta.env.VITE_API_BASE_URL ?? "") + "/api/us/prices",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            country: "US",
            state,
            ...(cityName && { city: cityName }),
            scope,
            language,
          }),
          signal: controller.signal,
        },
      );
      if (!response.ok) throw new Error("PRICE_LOOKUP_UNAVAILABLE");
      const checked = usPriceResultSchema.parse(await response.json());
      if (abort.current === controller) setResult(checked);
    } catch {
      if (abort.current === controller)
        setResult({ status: "unavailable", items: [] });
    } finally {
      window.clearTimeout(timer);
      if (abort.current === controller) setPending(false);
    }
  }
  const idx = en ? 0 : 1;
  return (
    <section
      className="result-card us-result-card sj-prices us-compare"
      aria-labelledby="us-price-heading"
    >
      <h2 id="us-price-heading">
        {scenario && !searched && (!opened || showExamples)
          ? en
            ? "San Jose price references"
            : "산호세 가격 참고"
          : en
            ? "Compare repair costs"
            : "수리 비용 비교"}
      </h2>
      {canCompare && !opened && (
        <button
          type="button"
          className="us-price-toggle"
          onClick={() => setOpened(true)}
        >
          {en ? "Check current prices by city" : "도시별 최신 공개 가격 확인"}
        </button>
      )}
      {opened && canCompare && inspection && (
        <p className="sj-prices-note">{scopes[inspection][idx]}</p>
      )}
      {opened && canCompare && (
        <form onSubmit={compare} className="us-price-form">
          <label>
            {online
              ? en
                ? "City (optional for online prices)"
                : "도시명 (온라인가는 생략 가능)"
              : en
                ? "City (no street address)"
                : "도시명 (상세 주소 제외)"}
            <input
              maxLength={60}
              value={city}
              autoComplete="off"
              placeholder={
                state === "CA"
                  ? "San Jose"
                  : state === "NY"
                    ? "New York"
                    : en
                      ? "Enter your city"
                      : "거주 도시 입력"
              }
              onChange={(e) => {
                clearResult();
                setCity(e.target.value);
              }}
            />
          </label>
          {choices.length > 1 && (
            <label>
              {en ? "Work to compare" : "비교할 작업"}
              <select
                value={scope}
                onChange={(e) => {
                  clearResult();
                  setScope(e.target.value as UsPriceScope | "");
                }}
              >
                <option value="">{en ? "Choose the work" : "작업 선택"}</option>
                {choices.map((s) => (
                  <option key={s} value={s}>
                    {scopes[s][idx]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {choices.length > 0 && (
            <Button
              type="submit"
              secondary
              disabled={!canLookUp || !scope || pending}
            >
              {pending
                ? en
                  ? "Checking provider pages…"
                  : "업체 원문 조회 중…"
                : en
                  ? "Compare published prices"
                  : "공개 가격 비교"}
            </Button>
          )}
          {cityName && !validCity && (
            <p>
              {en ? "Enter just the city name." : "도시 이름만 입력하세요."}
            </p>
          )}
        </form>
      )}
      <div role="status" aria-live="polite">
        {pending &&
          (en
            ? "Checking prices for the selected work."
            : "선택한 작업의 가격을 확인하고 있어요.")}
        {searched &&
          result &&
          (result.status === "found"
            ? `${online ? (en ? "U.S. online" : "미국 온라인") : cityName + ", " + state} · ${en ? "Matching published prices" : "조건에 맞는 공개 가격"} ${result.items.length}`
            : result.status === "no-coverage"
              ? en
                ? "We don’t have a matching published price for this city and work."
                : "이 도시와 작업에 일치하는 공개 가격 자료가 없어요."
              : en
                ? "We couldn’t read a current price. Try again or check local providers."
                : "현재 공개 가격을 읽지 못했어요. 다시 조회하거나 지역 업체를 확인하세요.")}
      </div>
      {result?.items.length ? (
        <ul>
          {result.items.slice(0, 3).map((item) => (
            <PriceRow
              key={item.url + item.title}
              item={item}
              en={en}
              scope={scope}
            />
          ))}
        </ul>
      ) : null}
      {result && result.items.length > 3 && (
        <details>
          <summary>
            {en ? "More matching prices" : "나머지 관련 가격"} (
            {result.items.length - 3})
          </summary>
          <ul>
            {result.items.slice(3).map((item) => (
              <PriceRow
                key={item.url + item.title}
                item={item}
                en={en}
                scope={scope}
              />
            ))}
          </ul>
        </details>
      )}
      {result?.status === "found" && (
        <p className="sj-prices-note">
          {online
            ? en
              ? "Confirm the bulb fits and check shipping and tax before buying."
              : "구매 전 전구 규격과 배송비·세금을 확인하세요."
            : en
              ? "Ask for a written quote with the visit, parts and labor itemized before booking."
              : "예약 전 출장비·부품비·공임을 나눈 서면 견적을 받아 보세요."}
        </p>
      )}
      {showExamples && children}
      {opened && externalUrl && (
        <a
          className="us-price-external"
          href={externalUrl}
          target="_blank"
          rel="noreferrer"
        >
          {en
            ? "Find more local prices on Google"
            : "Google에서 지역 업체 가격 더 찾기"}{" "}
          ↗
        </a>
      )}
      {choices.length > 0 && !stateInfo && (
        <p>
          {en
            ? "Select a state to look up local prices."
            : "거주 주를 선택하면 지역 가격을 조회할 수 있어요."}
        </p>
      )}
      {(!showExamples || opened) && (
        <p className="sj-prices-note">{quoteNotes[issue][idx]}</p>
      )}
    </section>
  );
}
