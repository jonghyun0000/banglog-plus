export const usGuideNoticeVersion = "2026-12-03.us-v2";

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
          ? "If you choose AI guidance, Banglog may send your state, issue, contact status, public housing choice and guide language to OpenAI. For a California drain or lighting issue, it also sends the specific symptom you selected when eligible California sources are available. Choosing “I’m not sure” skips this detail. Your edited repair request stays on this device."
          : "AI 맞춤 안내를 선택하면 주, 문제 유형, 연락 상태, 공공주택 여부와 안내 언어를 OpenAI에 보낼 수 있어요. 캘리포니아의 배수·조명 문제는 이용 가능한 캘리포니아 근거가 있을 때 선택한 세부 증상도 함께 보내요. ‘잘 모르겠어요’를 선택하면 세부 증상을 생략해요. 직접 수정한 수리 요청문은 이 기기에서 처리해요."}
      </p>
      <p>
        {en
          ? "Photo observation has its own consent. If you select a photo and agree to send it, Banglog removes the original file metadata, reduces the image size and may send one photo and its issue type to OpenAI. Banglog does not store the photo. Crop out personal details that are visible in the image before choosing it."
          : "사진 관찰은 별도로 동의해야 해요. 사진을 선택하고 전송에 동의하면 방로그가 원본 파일의 메타데이터를 지우고 크기를 줄인 뒤 사진 한 장과 문제 유형을 OpenAI에 보낼 수 있어요. 방로그는 사진을 저장하지 않아요. 사진에 보이는 개인정보는 선택하기 전에 가려 주세요."}
      </p>
      <p>
        {en
          ? "A local price lookup sends your selected city, state, country, type of work and guide language to Banglog. The lookup uses public price pages and does not include your photo, home address or repair request. Opening a Google search link sends the displayed work and location to Google."
          : "지역 가격 조회 시 선택한 도시·주·국가, 작업 유형과 안내 언어를 방로그에 보내 공개 가격 자료를 확인해요. 사진이나 집 주소, 수리 요청문은 조회에 포함하지 않아요. Google 검색 링크를 열면 표시된 작업과 지역을 Google에 보내요."}
      </p>
      <small>
        {en ? "U.S. guide notice" : "미국 가이드 처리 고지"} ·{" "}
        {usGuideNoticeVersion}
      </small>
    </>
  );
}
