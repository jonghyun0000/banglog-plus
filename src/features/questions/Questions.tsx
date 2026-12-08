import { useLanguage } from "../../app/language";
import { BuildingLookup } from "./BuildingLookup";
import {
  drainQuestions,
  drainOptions,
  questionSteps,
} from "../../../shared/drain";
import { useState } from "react";
import {
  defaultDrain,
  intakeIssueName,
  repairScopeLabels,
  repairScopeSchema,
  type Intake,
} from "../../../shared/schema";
import {
  isLightingIssue,
  lightingQuestion,
  lightingStep,
  lightingTypes,
  usesSingleBulbQuestions,
} from "../../../shared/lighting";
import {
  options,
  titles,
  descriptionHint,
  observationChoices,
  repairGuidance,
  emptyDetails,
  hasReply,
  applyQuestionPatch,
  repairStageLabels,
  answerLabel,
} from "../../../shared/questions";
import {
  hasDanger,
  safetyText,
  safetyUrl,
  maskPersonalData,
} from "../../../shared/safety";
import {
  Button,
  Choice,
  ChoiceButton,
  SectionTitle,
} from "../../components/ui/Elements";
export function SafetyNotice() {
  const { t, language } = useLanguage();
  return (
    <aside className="safety-notice" aria-label={t("안전 안내")}>
      <div role="alert">
        <strong>{t("지금은 안전 확인이 먼저예요")}</strong>
        <p>
          {language === "en"
            ? "Leave the area and call 119 from a safe place in Korea. If you smell gas, leave lights and electrical switches alone. Keep away from wet electrical equipment and wiring."
            : safetyText}
        </p>
      </div>
      <a href="tel:119">{t("119에 전화하기")}</a>
      <a href={safetyUrl} target="_blank" rel="noreferrer">
        {t("소방청 안전 안내 ↗")}
      </a>
      <p className="small">
        {t(
          "위험이 계속되면 질문을 중단하세요. 이 화면은 위험 여부를 진단하지 않아요.",
        )}
      </p>
    </aside>
  );
}
export function Questions({
  input,
  step,
  onChange,
  onNext,
  editing,
  tossGuest = false,
}: {
  input: Intake;
  step: number;
  onChange: (patch: Partial<Intake>) => void;
  onNext: (patch?: Partial<Intake>) => void;
  editing: boolean;
  tossGuest?: boolean;
}) {
  const { t, language } = useLanguage();
  const [autoAdvance, setAutoAdvance] = useState(true);
  const danger = hasDanger(input);
  function choose(patch: Partial<Intake>, advance = false) {
    onChange(patch);
    if (advance && autoAdvance && !hasDanger(applyQuestionPatch(input, patch)))
      onNext(patch);
  }
  function choices(key: keyof typeof options, legend: string, quick = false) {
    return (
      <fieldset
        className={step === 1 || step === 4 ? "compact-answers" : undefined}
      >
        <legend>{legend}</legend>
        <div className="choices">
          {options[key]
            .filter(
              ([value]) =>
                key !== "causeSource" ||
                ((value !== "technician" ||
                  input.details?.inspection === "yes") &&
                  (value !== "landlord" || hasReply(input))),
            )
            .map(([value, label]) =>
              quick ? (
                <ChoiceButton
                  key={value}
                  label={t(label)}
                  selected={input[key] === value}
                  onClick={() =>
                    choose(
                      { [key]: value },
                      key !== "safety" ||
                        !["gas", "fire", "electric"].includes(value),
                    )
                  }
                />
              ) : (
                <Choice
                  key={value}
                  value={value}
                  name={key}
                  label={t(label)}
                  current={input[key]}
                  onChange={(v) => choose({ [key]: v })}
                />
              ),
            )}
        </div>
      </fieldset>
    );
  }
  const safetyDescription =
    input.safetyDescription ??
    (["gas", "fire", "electric"].includes(input.safety)
      ? answerLabel("safety", input.safety)
      : "");
  const sensitive =
    maskPersonalData(safetyDescription) !== safetyDescription ||
    maskPersonalData(input.description) !== input.description ||
    maskPersonalData(input.contract) !== input.contract;
  const drainQuestion =
    input.issue === "drain"
      ? drainQuestions[step as keyof typeof drainQuestions]
      : undefined;
  const path = questionSteps(input, tossGuest);
  const phase =
    step === 6
      ? "자료·검토"
      : step === 0 ||
          step === 5 ||
          step === lightingStep ||
          (drainQuestion && step <= 9)
        ? "증상·안전"
        : "상황 확인";
  const fastBulb = usesSingleBulbQuestions(input);
  const timing = (
    <>
      {choices("discovered", t("처음 발견한 시점"))}
      {choices("preexisting", t("입주 당시에도 있었나요?"))}
    </>
  );
  const details = input.details ?? emptyDetails;
  function updateDetails(patch: Partial<typeof details>) {
    onChange({ details: { ...details, ...patch } });
  }
  const customLocation = step === 7 && input.drain?.location === "other";
  const emptyLocation = customLocation && !input.drain?.locationDetail?.trim();
  const missingLightingType = step === lightingStep && !input.lighting;
  return (
    <div className="question-screen">
      <div className="question-context">
        <span>{t(intakeIssueName(input))}</span>
        <span>{t(phase)}</span>
      </div>
      <SectionTitle
        title={
          step === 2 && input.issue === "mold"
            ? t("문제가 생긴 곳은 어떤 시설인가요?")
            : step === lightingStep
              ? t(lightingQuestion)
              : t(drainQuestion?.title ?? titles[step])
        }
      >
        <p>
          {step === 0
            ? autoAdvance
              ? t("보이는 증상을 누르면 다음으로 넘어가요.")
              : t("답을 바꿔 선택할 수 있어요. 확인한 뒤 다음을 눌러주세요.")
            : step === 1
              ? t("두 항목을 선택한 뒤 다음을 눌러주세요. 몰라도 괜찮아요.")
              : step === 3
                ? t("원인을 몰라도 괜찮아요. 추측과 점검 결과를 구분해요.")
                : step === 5
                  ? t("위험 신호가 있으면 진행을 중단해요.")
                  : step === 6
                    ? t("없으면 바로 넘어가도 괜찮아요.")
                    : autoAdvance
                      ? t("선택하면 다음으로 넘어가요.")
                      : t(
                          "답을 바꿔 선택할 수 있어요. 확인한 뒤 다음을 눌러주세요.",
                        )}
        </p>
      </SectionTitle>
      <div className="question-controls">
        <label>
          <input
            type="checkbox"
            checked={autoAdvance}
            onChange={(e) => setAutoAdvance(e.target.checked)}
          />{" "}
          {t("선택 후 바로 이동")}
        </label>
      </div>
      {step === path[0] && (
        <p className="small question-review-hint">
          {t("마지막에 수정 · 이 탭에 최대 24시간 임시 저장")}
        </p>
      )}
      {drainQuestion && (
        <div
          className="choices"
          role="group"
          aria-label={t(drainQuestion.title)}
        >
          {drainOptions[drainQuestion.key].map(([value, label]) => (
            <ChoiceButton
              key={value}
              label={t(label)}
              selected={
                (input.drain ?? defaultDrain)[drainQuestion.key] === value
              }
              onClick={() =>
                choose(
                  {
                    drain: {
                      ...(input.drain ?? defaultDrain),
                      [drainQuestion.key]: value,
                      ...(drainQuestion.key === "location"
                        ? {
                            locationDetail:
                              value === "other"
                                ? (input.drain?.locationDetail ?? "")
                                : undefined,
                          }
                        : {}),
                    },
                  },
                  value !== "other",
                )
              }
            />
          ))}
        </div>
      )}
      {customLocation && (
        <div className="custom-drain-location">
          <label className="field-label" htmlFor="drain-location-detail">
            {t("배수가 안 되는 곳")}
          </label>
          <input
            id="drain-location-detail"
            maxLength={80}
            value={input.drain?.locationDetail ?? ""}
            placeholder={t("예: 베란다 배수구, 세탁실 바닥")}
            onChange={(e) =>
              onChange({
                drain: {
                  ...(input.drain ?? defaultDrain),
                  locationDetail: e.target.value,
                },
              })
            }
          />
          <p className="small">
            {t(
              "주소·동호수·연락처는 적지 마세요. 위치를 적고 다음을 눌러주세요.",
            )}
          </p>
        </div>
      )}
      {input.issue === "drain" && step === 10 && (
        <p className="notice">
          {t(
            "약품을 사용한 뒤에는 압축기나 제거 도구를 쓰지 마세요. 제품명·사용 시점은 마지막 설명란에 적을 수 있어요.",
          )}
        </p>
      )}
      {input.issue === "drain" && step === 11 && (
        <p className="small">
          {t(
            "가장 최근에 해본 조치를 골라주세요. 이미 해본 방법을 반복해서 권하지 않도록 확인해요.",
          )}
        </p>
      )}
      {step === 0 && (
        <>
          <div
            className="choices"
            role="group"
            aria-label={t("지금 보이는 증상")}
          >
            {observationChoices(input).map(([value, label]) => (
              <ChoiceButton
                key={value}
                label={t(label)}
                selected={input.observation === value}
                onClick={() => choose({ observation: value }, true)}
              />
            ))}
          </div>
          {language === "ko" && (
            <p className="small quiet-note">{repairGuidance(input).note}</p>
          )}
        </>
      )}
      {step === 1 && timing}
      {fastBulb &&
        !danger &&
        (input.lightingWork?.count ?? 1) === 1 &&
        (step === 2 || step === lightingStep) && (
          <aside className="notice">
            <strong>{t("지금 확인할 것")}</strong>
            <p>
              {t(
                "제품 안내에서 기존 전구 규격을 확인하세요. 규격이 불분명하거나 안전하게 손이 닿지 않으면 점검을 요청하세요.",
              )}
            </p>
          </aside>
        )}
      {step === 2 && (
        <>
          {input.issue === "mold" && (
            <p className="small">
              {t(
                "벽·천장·창문은 원래 있던 시설, 직접 가져온 가구는 제가 설치한 시설을 선택해요.",
              )}
            </p>
          )}
          {choices(
            "installed",
            input.issue === "fixture" && !isLightingIssue(input)
              ? t("문제가 있는 제품의 제공 주체")
              : t("문제가 있는 시설"),
            true,
          )}
        </>
      )}
      {step === 3 && (
        <>
          <fieldset>
            <legend>{t("알고 있는 원인")}</legend>
            <div className="choices">
              {options.cause.map(([value, label]) => (
                <ChoiceButton
                  key={value}
                  label={t(label)}
                  selected={input.cause === value}
                  onClick={() =>
                    choose(
                      {
                        cause: value,
                        causeSource: "unknown",
                      },
                      false,
                    )
                  }
                />
              ))}
            </div>
          </fieldset>
          {input.cause !== "unknown" &&
            choices("causeSource", t("누구에게 들었나요?"))}
          {details.inspection === "yes" && (
            <label className="field-label">
              {t("기사에게 들은 소견 (선택)")}
              <textarea
                id="resume-technician"
                value={details.technicianNote}
                maxLength={320}
                onChange={(e) =>
                  updateDetails({ technicianNote: e.target.value })
                }
              />
            </label>
          )}
          {hasReply(input) && (
            <details
              open={
                Boolean(details.reply) ||
                !["unknown", "none"].includes(input.otherClaim)
              }
            >
              <summary>{t("집주인·관리 담당자 답변 추가")}</summary>
              <label className="field-label">
                {t("상대방 답변 (선택)")}
                <textarea
                  id="resume-reply"
                  value={details.reply}
                  maxLength={320}
                  onChange={(e) => updateDetails({ reply: e.target.value })}
                />
              </label>
              {choices("otherClaim", t("집주인이 말한 다른 원인"))}
            </details>
          )}
        </>
      )}
      {step === 4 && (
        <>
          <label className="field-label">
            {t("수리 기사에게 점검받았나요?")}
            <select
              value={details.inspection}
              onChange={(e) =>
                updateDetails({
                  inspection: e.target.value as typeof details.inspection,
                })
              }
            >
              <option value="unknown">{t("아직 선택하지 않았어요")}</option>
              <option value="no">{t("점검받지 않았어요")}</option>
              <option value="yes">{t("점검받았어요")}</option>
            </select>
          </label>
          {choices("contact", t("집주인·관리 담당자에게 연락한 상태"), true)}
        </>
      )}
      {step === 0 && tossGuest && ["mold", "surface"].includes(input.issue) && (
        <details className="processing-notice">
          <summary>가스 냄새·연기·감전 위험이 있나요?</summary>
          <label className="field-label" htmlFor="optional-danger">
            위험 신호 직접 입력
          </label>
          <textarea
            id="optional-danger"
            rows={2}
            maxLength={240}
            value={safetyDescription}
            onChange={(e) =>
              choose({ safety: "unknown", safetyDescription: e.target.value })
            }
          />
        </details>
      )}
      {step === 5 && (
        <fieldset className="safety-input">
          <legend>{t("지금 확인되는 위험 신호")}</legend>
          <div className="choices">
            <ChoiceButton
              label={t("지금 위험 신호는 없어요")}
              selected={input.safety === "none" && !safetyDescription.trim()}
              onClick={() =>
                choose({ safety: "none", safetyDescription: "" }, true)
              }
            />
          </div>
          <label className="field-label" htmlFor="safety-description">
            {t("위험 신호 직접 입력")}
          </label>
          <p id="safety-input-help" className="small">
            {t(
              "다른 위험 신호가 있거나 확실하지 않다면, 지금 보이는 상황을 적어주세요.",
            )}
          </p>
          <textarea
            id="safety-description"
            rows={3}
            maxLength={240}
            aria-describedby="safety-input-help"
            placeholder={t("예: 가스 냄새가 나요, 콘센트에서 불꽃이 보여요")}
            value={safetyDescription}
            onChange={(e) =>
              choose({ safety: "unknown", safetyDescription: e.target.value })
            }
          />
          <p className="small">
            {t("주소·연락처·주민번호·계좌번호는 적지 마세요.")}
          </p>
        </fieldset>
      )}
      {step === lightingStep && (
        <div className="choices" role="group" aria-label={t("조명 형태")}>
          {lightingTypes.map(([value, label]) => (
            <ChoiceButton
              key={value}
              label={t(label)}
              selected={input.lighting === value}
              onClick={() => choose({ lighting: value }, true)}
            />
          ))}
        </div>
      )}
      {step === 6 && (
        <>
          {fastBulb && (
            <details open={editing || undefined}>
              <summary>{t("발견 시점·입주 당시 상태 (선택)")}</summary>
              {timing}
            </details>
          )}
          {isLightingIssue(input) && (
            <fieldset className="lighting-work-fields">
              <legend>{t("고장 난 조명과 작업 범위 (선택)")}</legend>
              <label className="field-label">
                {t("고장 위치")}
                <input
                  type="text"
                  maxLength={120}
                  placeholder={t("예: 거실 천장 가운데 등")}
                  value={details.location}
                  onChange={(e) => updateDetails({ location: e.target.value })}
                />
              </label>
              <label className="field-label">
                {t("고장 난 조명 개수")}
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  value={input.lightingWork?.count ?? ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === "" || /^[1-9]\d{0,2}$/.test(value))
                      onChange({
                        lightingWork: {
                          ...input.lightingWork,
                          count: value ? Number(value) : undefined,
                        },
                      });
                  }}
                />
              </label>
              <label className="field-label">
                {t("어떤 작업을 안내받았나요?")}
                <select
                  value={input.lightingWork?.scope ?? ""}
                  onChange={(e) =>
                    onChange({
                      lightingWork: {
                        ...input.lightingWork,
                        scope: repairScopeSchema.safeParse(e.target.value).data,
                      },
                    })
                  }
                >
                  <option value="">{t("안내받은 작업 없음")}</option>
                  {repairScopeSchema.options.map((scope) => (
                    <option key={scope} value={scope}>
                      {t(repairScopeLabels[scope])}
                    </option>
                  ))}
                </select>
              </label>
            </fieldset>
          )}
          {!danger &&
            !tossGuest &&
            (language === "en" ? (
              <details>
                <summary>Optional building lookup (Korean)</summary>
                <div lang="ko">
                  <BuildingLookup input={input} onChange={onChange} />
                </div>
              </details>
            ) : (
              <BuildingLookup input={input} onChange={onChange} />
            ))}
          <details>
            <summary>{t("발견 기록·계약 특약 (선택)")}</summary>
            <label className="field-label">
              {t("수리 진행 상태 (선택)")}
              <select
                value={input.repairStage ?? ""}
                onChange={(e) =>
                  onChange({
                    repairStage:
                      e.target.value === "before" || e.target.value === "after"
                        ? e.target.value
                        : undefined,
                  })
                }
              >
                <option value="">{t("선택 안 함")}</option>
                <option value="before">{t(repairStageLabels.before)}</option>
                <option value="after">{t(repairStageLabels.after)}</option>
              </select>
            </label>
            {!isLightingIssue(input) && (
              <label className="field-label">
                {t("문제 위치 (선택)")}
                <input
                  maxLength={120}
                  value={details.location}
                  onChange={(e) => updateDetails({ location: e.target.value })}
                />
              </label>
            )}
            <label className="field-label">
              {t("발견 시각 (선택)")}
              <input
                type="datetime-local"
                value={details.discoveredAt}
                onChange={(e) =>
                  updateDetails({ discoveredAt: e.target.value })
                }
              />
            </label>
            <label className="field-label">
              {t("사용에 지장이 생긴 부분 (선택)")}
              <textarea
                maxLength={240}
                value={details.impact}
                onChange={(e) => updateDetails({ impact: e.target.value })}
              />
            </label>
            <label className="field-label">
              {t("관련 계약 특약 (선택)")}
              <textarea
                maxLength={300}
                id="resume-contract"
                value={input.contract}
                onChange={(e) => onChange({ contract: e.target.value })}
              />
            </label>
          </details>
          <label className="field-label" htmlFor="description">
            {t("추가로 설명할 내용")}
            <span>{t("선택")}</span>
          </label>
          <textarea
            id="description"
            maxLength={1000}
            rows={6}
            value={input.description}
            placeholder={`${t(descriptionHint(input))}${language === "ko" ? "\n그 밖에 확인이 필요한 내용을 적을 수 있어요." : ""}`}
            onChange={(e) => onChange({ description: e.target.value })}
          />
          <p className="small field-help">
            {t("주소·연락처·주민번호·계좌번호는 적지 마세요.")}
            <span>{input.description.length}/1000</span>
          </p>
          <p className="small quiet-note">
            {t(
              "적어주신 설명은 선택한 답변과 함께 정리해요. 원인이나 비용 부담이 확정된 사실로 취급하지 않아요.",
            )}
          </p>
        </>
      )}
      {sensitive && (
        <p className="notice" role="status">
          {t(
            "개인정보로 보이는 일부 내용은 분석 전에 가려져요. 탐지가 완벽하지 않으니 직접 확인해 주세요.",
          )}
        </p>
      )}
      {danger && <SafetyNotice />}
      <div className="actions sticky-actions question-actions">
        <Button
          disabled={danger || emptyLocation || missingLightingType}
          onClick={() => onNext()}
        >
          {danger
            ? t("위험 신호가 있어 진행을 중단했어요")
            : step === 6
              ? t("입력한 내용 확인하기")
              : t("다음")}
        </Button>
      </div>
    </div>
  );
}
