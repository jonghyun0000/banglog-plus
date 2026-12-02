import { useState } from "react";
import type { OmittedField } from "../../app/case-draft";
import { useLanguage } from "../../app/language";

const labels: Record<OmittedField, [string, string]> = {
  photo: ["사진", "Photos"],
  contract: ["계약 특약 원문", "Lease excerpt"],
  technician: ["기사 소견", "Technician’s note"],
  reply: ["상대방 답변 원문", "Landlord’s reply"],
};

export function RestoredCase({
  omitted = [],
  edit,
  discard,
}: {
  omitted?: OmittedField[];
  edit?: (field: OmittedField) => void;
  discard: () => void;
}) {
  const en = useLanguage().language === "en";
  const [confirm, setConfirm] = useState(false);
  return (
    <aside className="notice small">
      <p>
        {en
          ? "Your draft was restored in this tab. Review your answers before submitting."
          : "이 탭에서 작성하던 사례를 복원했어요. 제출 전 답변을 확인해 주세요."}
      </p>
      {omitted.length > 0 && (
        <>
          <p>
            {en
              ? "Add these items again if you want to include them:"
              : "아래 항목은 다시 추가할 수 있어요."}
          </p>
          {omitted.map((field) => (
            <button
              type="button"
              className="text-button"
              key={field}
              onClick={() => edit?.(field)}
            >
              {labels[field][en ? 1 : 0]}
            </button>
          ))}
        </>
      )}
      {confirm ? (
        <div>
          <p>
            {en
              ? "Clear this draft and return home?"
              : "이 작성본을 지우고 처음 화면으로 돌아갈까요?"}
          </p>
          <button type="button" className="text-button" onClick={discard}>
            {en ? "Clear draft" : "작성본 지우기"}
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => setConfirm(false)}
          >
            {en ? "Cancel" : "취소"}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="text-button"
          onClick={() => setConfirm(true)}
        >
          {en ? "Discard this draft" : "작성본 삭제"}
        </button>
      )}
    </aside>
  );
}
