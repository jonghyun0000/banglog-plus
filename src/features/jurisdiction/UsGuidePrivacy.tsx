export const usGuideNoticeVersion = "2026-12-03.us-v1";

export function UsGuidePrivacy({ language }: { language: "en" | "ko" }) {
  const en = language === "en";
  return (
    <>
      <h2>
        {en
          ? "Optional AI for the U.S. repair guide"
          : "미국 수리 가이드의 AI 맞춤 안내"}
      </h2>
      <p>
        {en
          ? "If you choose AI guidance, Banglog may send your state, issue, contact status, public housing choice and guide language to OpenAI. For a California drain or lighting issue, it also sends the specific symptom you selected when eligible California sources are available. Choosing “I’m not sure” skips this detail. The San Jose price list and your editable repair request stay on this device."
          : "AI 맞춤 안내를 선택하면 주, 문제 유형, 연락 상태, 공공주택 여부와 안내 언어를 OpenAI에 보낼 수 있어요. 캘리포니아의 배수·조명 문제는 이용 가능한 캘리포니아 근거가 있을 때 선택한 세부 증상도 함께 보내요. ‘잘 모르겠어요’를 선택하면 세부 증상을 생략해요. 산호세 가격표와 직접 수정한 수리 요청문은 이 기기에서 처리해요."}
      </p>
      <small>
        {en ? "U.S. guide notice" : "미국 가이드 처리 고지"} ·{" "}
        {usGuideNoticeVersion}
      </small>
    </>
  );
}
