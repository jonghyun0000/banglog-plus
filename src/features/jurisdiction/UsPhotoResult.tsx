import { describeUsPhoto, type UsPhotoResult } from "../../../shared/us-photo";
import type { UsGuideInput } from "../../../shared/us-guide";
import { useLanguage } from "../../app/language";

const nextEvidence: Record<UsGuideInput["issue"], [string, string]> = {
  leak: [
    "Record where the mark is and when it changes, such as after rain or after a tap is used.",
    "흔적의 위치와 비가 오거나 물을 쓴 뒤 달라진 시점을 기록하세요.",
  ],
  mold: [
    "Note the room, when you first saw the spots, and whether their area has changed.",
    "반점이 보인 방, 처음 발견한 날짜, 이후 범위가 달라졌는지 적어 두세요.",
  ],
  heat: [
    "Note the thermostat reading and when heat or hot water stopped.",
    "온도조절기에 표시된 온도와 난방·온수가 끊긴 시각을 적어 두세요.",
  ],
  plumbing: [
    "Note which drains are affected and whether you have seen water back up.",
    "문제가 생긴 배수구와 물이 되올라온 곳을 적어 두세요.",
  ],
  electrical: [
    "List the lights or outlets that stopped working and when you noticed it. Leave panels closed.",
    "작동하지 않는 조명이나 콘센트와 발견 시각을 기록하세요. 분전반은 열지 마세요.",
  ],
  deposit: [
    "Compare the same spot in dated move-in and move-out photos, and keep any itemized receipt.",
    "입주·퇴실 날짜가 있는 사진에서 같은 부위를 비교하고 항목별 영수증을 보관하세요.",
  ],
  other: [
    "Note where the problem is, when it began, and what has changed since.",
    "문제가 생긴 위치, 처음 발견한 시점과 이후 달라진 점을 적어 두세요.",
  ],
};
function evidenceForPhoto(
  photo: UsPhotoResult,
  issue: UsGuideInput["issue"],
): [string, string] {
  if (photo.status === "unclear")
    return [
      "If it is safe, take a well-lit overview showing the affected spot and its surroundings. Keep it with the date and the symptoms you noticed.",
      "안전한 곳에서 문제 부위와 주변이 함께 보이도록 밝은 전체 사진을 남기고 발견 날짜와 증상을 적어 두세요.",
    ];
  if (photo.status !== "observed") return nextEvidence[issue];
  const signs = photo.observations[0].signs;
  if (signs.includes("standing_water")) {
    if (issue === "electrical")
      return [
        "Keep away from wet electrical equipment. From a safe place, tell maintenance where you saw water in relation to the light or outlet.",
        "젖은 전기 설비에 접근하지 마세요. 안전한 곳에서 조명이나 콘센트와 물이 보인 곳의 위치를 관리 담당자에게 알려 주세요.",
      ];
    if (issue === "plumbing")
      return [
        "List the drain where you saw standing water, when it appeared, and whether another drain backed up at the same time.",
        "물이 고인 배수구와 발견 시각, 같은 시각에 다른 배수구에서도 역류를 봤는지 적어 두세요.",
      ];
    return [
      "From a safe place, note where water collected and whether the pool grew or returned.",
      "안전한 곳에서 물이 고인 위치와 범위가 넓어지거나 다시 고인 시점을 기록하세요.",
    ];
  }
  if (signs.includes("dark_spots"))
    return [
      "Record when the spots first appeared and compare their outline with an earlier dated photo from the same angle.",
      "반점을 처음 본 날짜를 적고 같은 각도에서 찍은 이전 사진이 있다면 반점의 테두리를 비교하세요.",
    ];
  if (signs.includes("water_trace") || signs.includes("discoloration"))
    return [
      "Note where the mark ends and whether its outline or color changes. Include those dates when you report it.",
      "흔적이 어디까지 이어지는지, 테두리나 색이 달라지는지 보고 발견 날짜와 함께 알려 주세요.",
    ];
  if (signs.includes("tear") || signs.includes("dent_crack"))
    return [
      "Compare the damaged edge with a dated earlier photo of the same spot. Note any change in its length or shape.",
      "같은 부위의 날짜가 있는 이전 사진과 손상된 가장자리를 비교하고 길이나 모양이 달라진 점을 적어 두세요.",
    ];
  if (signs.includes("visible_debris") && issue === "plumbing")
    return [
      "Note where the debris is visible and whether the water drains slowly or backs up. Leave the drain assembled.",
      "이물질이 보인 위치와 물이 천천히 빠지는지, 되올라오는지를 적어 두세요. 배수구는 분해하지 마세요.",
    ];
  if (signs.includes("appliance_damage"))
    return [
      "Record the part of the appliance with visible external damage and when its operation changed, if you noticed a change.",
      "기기 겉면에서 손상이 보이는 위치와 실제 작동이 달라졌다면 그 시점을 적어 두세요.",
    ];
  return nextEvidence[issue];
}

export function UsPhotoFindings({
  photo,
  issue,
}: {
  photo: UsPhotoResult;
  issue: UsGuideInput["issue"];
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const read = "observations" in photo;
  const hazard = photo.status === "safety";
  return (
    <section
      className="result-card us-result-card us-photo-result"
      aria-labelledby="us-photo-findings"
    >
      <h2 id="us-photo-findings">
        {en ? "Photo observations" : "사진에서 보이는 특징"}
      </h2>
      {read ? (
        <>
          {photo.observations.map((observation, index) => (
            <p key={index}>{describeUsPhoto(observation, language)}</p>
          ))}
          <h3>{en ? "Limits of this photo" : "사진으로 확인하기 어려운 점"}</h3>
          <p>
            {en
              ? "A single photo cannot establish the cause, whether equipment works, who pays, or the repair cost."
              : "사진 한 장으로는 고장 원인이나 실제 작동 여부, 비용 부담 주체와 수리비를 판단하기 어려워요."}
          </p>
        </>
      ) : (
        <p>
          {en
            ? "A photo observation is unavailable. Your guide uses the answers you selected."
            : "사진 관찰을 이용할 수 없어 선택한 답변으로 가이드를 준비했어요."}
        </p>
      )}
      {!hazard && (
        <>
          <h3>{en ? "What to record next" : "함께 기록할 내용"}</h3>
          <p>{evidenceForPhoto(photo, issue)[en ? 0 : 1]}</p>
        </>
      )}
    </section>
  );
}
