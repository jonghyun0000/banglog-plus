import type { CaRepairScenario } from "./ca-repair.js";

export type SanJosePrice = {
  id: string;
  url: string;
  localStoreUrl?: string;
  provider: string;
  priceUsd: number;
  labelEn: string;
  labelKo: string;
  scopeEn: string;
  scopeKo: string;
  kind: "service" | "product";
  checkedAt: string;
};

const prices: Record<CaRepairScenario, readonly SanJosePrice[]> = {
  "single-sink": [
    {
      id: "otp-secondary-drain",
      url: "https://www.otp-inc.com/pricing",
      provider: "One Time Plumbing",
      priceUsd: 335,
      labelEn: "Clearing one sink’s branch drain",
      labelKo: "세면대 한 곳의 가지 배관 뚫기",
      scopeEn:
        "Residential rate for an accessible secondary drain, up to 50 ft. Nights, weekends and holidays cost extra.",
      scopeKo:
        "접근 가능한 주택 가지 배관을 최대 50피트까지 뚫는 요금이에요. 야간·주말·공휴일에는 추가 요금이 있어요.",
      kind: "service",
      checkedAt: "2026-12-03",
    },
  ],
  "multi-backup": [
    {
      id: "otp-main-drain",
      url: "https://www.otp-inc.com/pricing",
      provider: "One Time Plumbing",
      priceUsd: 445,
      labelEn: "Main line clearing, if a plumber confirms the blockage",
      labelKo: "점검에서 주 배관 막힘을 확인한 경우",
      scopeEn:
        "Residential main line snaking through an accessible cleanout, up to 100 ft. Nights, weekends and holidays cost extra.",
      scopeKo:
        "주택 주 배관의 청소구로 접근해 최대 100피트까지 뚫는 요금이에요. 야간·주말·공휴일에는 추가 요금이 있어요.",
      kind: "service",
      checkedAt: "2026-12-03",
    },
  ],
  "replaceable-bulb": [
    {
      id: "wright-san-jose-a19-e26",
      url: "https://www.wrightlighting.com/brand-rab-lighting/a-line-bulbs-800-lumens-bulb-a19-10w-60eq-e26-cri80-3500k-dimmable/sku-V236-a19-10-e26-835-dim",
      provider: "Wright Lighting & Fireside",
      priceUsd: 3.86,
      labelEn: "A19/E26 LED bulb · one bulb",
      labelKo: "A19/E26 LED 전구 · 1개",
      scopeEn:
        "San Jose showroom catalog, 1572 Meridian Ave. Dimmable, 800 lumens. Call the store to confirm stock.",
      scopeKo:
        "산호세 1572 Meridian Ave 매장의 카탈로그 가격이에요. 밝기를 조절할 수 있는 800루멘 전구예요. 방문 전에 재고를 확인하세요.",
      kind: "product",
      checkedAt: "2026-12-03",
    },
    {
      id: "ikea-e26-led-pair",
      url: "https://www.ikea.com/us/en/p/solhetta-led-bulb-e26-800-lumen-dimmable-globe-opal-60583943/",
      localStoreUrl: "https://www.ikea.com/us/en/stores/east-palo-alto/",
      provider: "IKEA U.S.",
      priceUsd: 4.99,
      labelEn: "E26 LED bulbs · pack of 2",
      labelKo: "E26 LED 전구 · 2개 묶음",
      scopeEn:
        "800 lumens per bulb. U.S. retail price. East Palo Alto pickup is available. Delivery to San Jose ZIP 95112 requires a $35 order. Check fees and stock.",
      scopeKo:
        "전구당 800루멘이며 미국 온라인 판매가예요. 이스트팔로알토점에서 픽업하거나 산호세 95112로 배송받을 수 있어요. 배송은 주문액 $35부터이며 재고와 수수료를 확인하세요.",
      kind: "product",
      checkedAt: "2026-12-03",
    },
  ],
  "fixture-check": [
    {
      id: "it-construction-electrical-diagnostic",
      url: "https://itconstructionpros.com/services/electrical-services/",
      provider: "IT Construction",
      priceUsd: 125,
      labelEn: "Electrical diagnostic visit · first 15 minutes",
      labelKo: "전기 점검 출장 · 초기 15분",
      scopeEn:
        "Includes the trip and up to 15 minutes of troubleshooting. Credited toward work done during the visit. Same-day or after-hours surcharges may apply.",
      scopeKo:
        "출장과 최대 15분의 고장 점검을 포함해요. 방문 중 수리하면 수리비에서 점검료를 차감해요. 당일·시간 외 요청 시 추가 요금이 있을 수 있어요.",
      kind: "service",
      checkedAt: "2026-12-03",
    },
    {
      id: "cali-rollin-electrical-service-call",
      url: "https://calirollinelectric.com/pricing",
      provider: "Cali Rollin Electric",
      priceUsd: 250,
      labelEn: "Electrical service call · weekday daytime",
      labelKo: "전기 점검 출장 · 평일 주간",
      scopeEn:
        "Monday–Friday, 7 am–4 pm. Includes travel, diagnosis and simple fixes. Parts cost extra.",
      scopeKo:
        "월~금 오전 7시~오후 4시 기준이에요. 출장·진단·간단한 수리를 포함하고, 부품값은 별도예요.",
      kind: "service",
      checkedAt: "2026-12-03",
    },
  ],
  unsure: [],
};

export function sanJosePrices(
  scenario: CaRepairScenario,
): readonly SanJosePrice[] {
  return prices[scenario];
}
