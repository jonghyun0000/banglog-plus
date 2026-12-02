import type { Intake } from "../../shared/schema.js";
import { intakeDetails } from "../../shared/questions.js";

// The categories on a source describe its outer scope. A case analogy or a
// particular remedy needs an additional factual connection to this intake.
export const conditionalSourceIds = [
  "civil-615",
  "civil-654",
  "civil-624",
  "civil-626",
  "civil-627",
  "housing-14",
  "building-16",
  "building-17",
  "2023da249661",
  "2018da291347",
  "94da34692",
  "2010da89876",
  "2014na13609",
];

export function applicableSources(input: Intake): string[] {
  const text = [
    input.description,
    input.contract,
    ...intakeDetails(input).map(([, value]) => value),
  ]
    .join(" ")
    .normalize("NFKC")
    .toLowerCase();
  const restoration =
    /원상\s*(?:회복|복구)|퇴(?:실|거).{0,24}(?:수리비|교체비|공제|복구)|보증금.{0,15}공제|restor(?:e|ation)|move.out.{0,30}(?:damage|deposit|repair)|deposit deduction/u.test(
      text,
    );
  const commonPart =
    /(?:공용|공동|공유)\s*(?:부분|부위|배관|관로|하수관|오수관|입상관|수직관|배수관|복도|옥상|설비)|(?:건물|아파트)\s*공용부|(?:shared|communal|common|building.wide)\s+(?:(?:drain|sewer|water)\s+)?(?:pipe|line|riser|roof|area|part|drain|hallway|system)/u.test(
      text,
    );
  const ownership = [text, input.building?.use ?? ""].join(" ").toLowerCase();
  const sectionalOwnership =
    /집합\s*건물|구분\s*(?:소유|등기)|(?:세대|호실)별.{0,12}(?:소유자|등기)|(?:구분|집합)건축물대장|condominium|sectional(?:ly)?\s+own|separately\s+(?:owned|titled)/u.test(
      ownership,
    ) &&
    !/(?:집합\s*건물|구분\s*소유)(?:이|가|은|는)?\s*(?:아니|아닌|아님)|(?:집합\s*건물|구분\s*소유)(?:인지|\s*여부).{0,12}(?:모르|모름|몰라|불확실|미확인)|단일\s*소유|not (?:a condominium|separately owned)|single.owner building|(?:unsure|unclear|unknown|do not know|don.t know).{0,35}(?:condominium|separately owned)/u.test(
      ownership,
    );
  const costIssue =
    input.contact === "cost" ||
    /비용|분담금|수리비|관리비|청구|견적|\b(?:costs?|bills?|charges?|contribut\w*|fees?)\b/u.test(
      text,
    );
  const paidRepair =
    /필요비|상환|자비로|사비로|영수증|(?:제가|내가|세입자가|임차인이).{0,18}(?:선결제|지불|지급|먼저\s*(?:냈|낸|내고|결제|부담|지출))|(?:수리비|수리\s*비용|공사비|출장비).{0,10}(?:지출|결제했|냈|내고|지불했)|reimburs|out.of.pocket|\breceipts?\b|(?:i|we|tenant)\s+(?:(?:already|personally)\s+)?paid/u.test(
      text,
    );
  const repairAccess =
    /(?:점검|수선|수리|보수|공사).{0,28}(?:출입|방문|입실|들어오|들어가|집을\s*비워)|(?:출입|방문|입실|들어오|들어가).{0,28}(?:점검|수선|수리|보수|공사)|(?:access|enter|entry|visit).{0,40}(?:inspect|repair|maintenance)|(?:inspect|repair|maintenance).{0,40}(?:access|enter|entry|visit)/u.test(
      text,
    );
  const useLoss =
    /(?:차임|월세|임대료).{0,15}(?:감액|감면|깎|줄)|(?:방\s*(?:하나|한\s*칸)|방\s*일부|안방|침실|거실|부엌|주방|화장실|욕실|집\s*전체|집의?\s*일부)(?:은|는|을|를|이|가|에서)?\s*.{0,10}(?:사용할?\s*수\s*없|쓸\s*수\s*없|쓰지\s*못|사용하지\s*못|못\s*(?:쓰|써)|사용\s*불가)|rent.{0,12}(?:reduc|abatement)|(?:reduc\w*|lower)\s+(?:the |my |our )?rent|(?:cannot|can.t|unable to)\s+use\s+(?:(?:the|a|one|my|our)\s+)?(?:room|bedroom|bathroom|kitchen|apartment)|(?:room|kitchen|bathroom|apartment)\s+(?:is |was )?(?:unusable|uninhabitable)/u.test(
      text,
    );
  const mediation =
    /분쟁\s*조정|조정\s*(?:위원회|신청|절차)|(?:수리|수선|보수|수리비|수선비).{0,14}(?:거절|거부|합의.{0,5}(?:안|못)|분쟁)|\bmediat(?:e|ion|or)\b|refus\w*\s+to\s+(?:repair|fix)|dispute\s+(?:over|about)\s+(?:(?:the|a)\s+)?repairs?/u.test(
      text,
    );

  const statutes: string[] = [];
  if (mediation) statutes.push("housing-14");
  if (useLoss) statutes.push("civil-627");
  if (sectionalOwnership && commonPart) {
    if (costIssue) statutes.push("building-17");
    statutes.push("building-16");
  }
  if (repairAccess) statutes.push("civil-624");
  if (paidRepair) statutes.push("civil-626");
  if (restoration) statutes.push("civil-615", "civil-654");

  const cases: string[] = [];
  const initialCondition =
    input.preexisting === "yes" ||
    /입주\s*(?:당시|전|때|시)|이전\s*(?:세입자|임차인)|전\s*(?:세입자|임차인)|원래부터|pre.existing|already.{0,18}(?:damaged|there)|previous tenant|(?:at|before) move.in/u.test(
      text,
    );
  if (input.issue === "surface" && restoration && initialCondition)
    cases.push("2023da249661");

  const majorWork =
    /(?:전체|전면|대규모|전부|통째|모두).{0,16}(?:교체|공사|수선)|(?:배관|보일러).{0,15}(?:전면|전체|통째).{0,8}(?:갈|바꾸)|(?:replace|replacement of).{0,16}(?:entire|all|whole)|(?:full|major|complete|entire).{0,22}(?:repair|replacement|overhaul)/u.test(
      text,
    );
  const plant =
    input.issue === "boiler" ||
    input.observation === "option-boiler" ||
    /배관|보일러|난방관|급수관|급탕관|하수관|배수관|\b(?:boiler|pipes?|piping|plumbing|heating system)\b/u.test(
      text,
    );
  if (plant && majorWork) cases.push("94da34692");

  const damageClaim =
    input.otherClaim === "damage" ||
    /과실|관리\s*소홀|파손.{0,10}(?:배상|책임|주장)|손해\s*배상|사용자.{0,5}(?:과실|잘못)|(?:tenant|my|your) (?:fault|negligence)|claim\w*.{0,24}(?:damaged|broke)|damage claim/u.test(
      text,
    );
  if (
    (input.issue === "fixture" || input.issue === "boiler") &&
    input.installed !== "own" &&
    damageClaim
  )
    cases.push("2018da291347");

  const condensation =
    input.observation === "condensation" ||
    /결로|물방울|condensation/u.test(text);
  const contributingConditions =
    /단열|환기|제습|방습|열교|구조.{0,6}(?:문제|하자|결함)|insulation|ventilat|dehumid|structural defect/u.test(
      text,
    );
  if (input.issue === "mold" && condensation && contributingConditions)
    cases.push("2010da89876");

  const lateNotice =
    (input.discovered === "long" && input.contact === "no") ||
    /(?:연락|통지|알리|알렸|알림|신고).{0,14}(?:늦|지연|뒤늦)|(?:늦게|뒤늦게|한참\s*뒤).{0,8}(?:알|연락|통지)|(?:late|delayed) (?:notice|report)|(?:told|notified|reported).{0,22}(?:late|weeks later)/u.test(
      text,
    );
  const damageGrowth =
    /피해|손해|번졌|번지|퍼졌|커졌|악화|손상|훼손|worsen|spread|damage|loss/u.test(
      text,
    );
  if (
    (input.issue === "mold" || input.issue === "leak") &&
    lateNotice &&
    damageGrowth
  )
    cases.push("2014na13609");

  // A matching statute and the closest judgment can both fit in the four
  // passages even when the tenant has described several legal questions.
  const [firstCase, ...otherCases] = cases;
  const general = lateNotice
    ? ["civil-634", "civil-623"]
    : ["civil-623", "civil-634"];
  return [
    firstCase,
    ...statutes,
    ...general,
    ...otherCases,
    "easylaw-repair",
  ].filter((id): id is string => !!id);
}
