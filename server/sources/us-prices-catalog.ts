import type { UsPriceItem, UsPriceScope } from "../../shared/us-prices.js";

type LocalMarket = { name: string; state: string; aliases: string[] };
const sanJose = {
  name: "San Jose",
  state: "CA",
  aliases: ["산호세", "새너제이"],
};
const newYork = {
  name: "New York",
  state: "NY",
  aliases: ["new york city", "nyc", "뉴욕", "뉴욕시"],
};
const losAngeles = {
  name: "Los Angeles",
  state: "CA",
  aliases: ["la", "로스앤젤레스"],
};
const denver = { name: "Denver", state: "CO", aliases: ["덴버"] };
const austin = { name: "Austin", state: "TX", aliases: ["오스틴"] };

function cityKey(name: string) {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function matchesMarket(
  market: LocalMarket,
  state: string,
  city?: string,
) {
  if (!city || state !== market.state) return false;
  const key = cityKey(city);
  return [market.name, ...market.aliases].some((name) => key === cityKey(name));
}

export type PublishedOffer = {
  scope: UsPriceScope;
  basis: UsPriceItem["basis"];
  unit: UsPriceItem["unit"];
  quantity?: number;
  description: [en: string, ko: string];
  pattern: RegExp;
};
export type PriceSource = {
  provider: string;
  url: string;
  market?: LocalMarket;
  required: string[];
  offers: PublishedOffer[];
};

// Anchors on both sides keep dispatch fees, retail unit prices and neighboring rows distinct.
// A changed qualifier or a switch from a flat price to a range requires a source review.
const dollars = String.raw`\$\s*((?:[1-9]\d{0,2}(?:,\d{3})+|[1-9]\d{0,4}|0)(?:\.\d{2})?)`;
function price(before: string, after: string, range = false) {
  const gap = range ? String.raw` (?:–|-|to) ` + dollars : "";
  return new RegExp(before + " " + dollars + gap + after, "i");
}

const localDrains: PriceSource[] = [
  sanJose,
  newYork,
  losAngeles,
  denver,
  austin,
].map((market) => ({
  market,
  provider: "Roko Drain Cleaning",
  url:
    "https://rokodraincleaning.com/drain-cleaning-" +
    market.name.toLowerCase().replaceAll(" ", "-") +
    "-" +
    market.state.toLowerCase() +
    "/",
  required: [
    market.name + ", " + market.state,
    "TYPICAL PRICE IN " + market.name.toUpperCase(),
    "Roko Drain Cleaning",
  ],
  offers: [
    {
      scope: "single-sink",
      basis: "typical-range",
      unit: "job",
      description: [
        "The provider’s typical range for snaking one drain. Ask for a written price for your sink and its access conditions.",
        "업체가 공개한 배수구 한 곳의 스프링 청소 참고 범위예요. 해당 싱크대의 접근 조건을 알리고 서면 견적을 받으세요.",
      ],
      pattern: price(
        "Drain snaking / rooter service",
        " Main sewer line clearing",
        true,
      ),
    },
    {
      scope: "multi-backup",
      basis: "typical-range",
      unit: "job",
      description: [
        "The provider’s typical clearing price if inspection confirms a main sewer blockage. Pipe replacement is a separate job.",
        "점검에서 주 하수관 막힘을 확인한 경우 뚫는 작업의 업체 참고 범위예요. 배관 교체는 별도 작업이에요.",
      ],
      pattern: price(
        "Main sewer line clearing",
        " Hydro jetting, drain line",
        true,
      ),
    },
  ],
}));

export const priceSources: PriceSource[] = [
  {
    market: sanJose,
    provider: "One Time Plumbing",
    url: "https://www.otp-inc.com/pricing",
    required: [
      "San Jose, CA",
      "standard-access residential work in the San Jose area",
      "One Time Plumbing",
    ],
    offers: [
      {
        scope: "single-sink",
        basis: "flat",
        unit: "job",
        description: [
          "Clearing a standard-access residential sink line up to 50 ft. After-hours charges may apply.",
          "통상적인 접근이 가능한 주택 싱크대·세면대 가지 배관을 최대 50피트까지 뚫는 요금이에요. 시간 외에는 추가 요금이 생길 수 있어요.",
        ],
        pattern: price(
          String.raw`Standard Drain Cleaning [—–-] Secondary lines \(sinks, tubs, showers\)\. Up to 50 ft\.`,
          " Sewer Camera Inspection",
        ),
      },
      {
        scope: "multi-backup",
        basis: "flat",
        unit: "job",
        description: [
          "Snaking up to 100 ft through an accessible cleanout if a plumber confirms a main-line blockage. After-hours charges may apply.",
          "주 배관 막힘이 확인되고 청소구로 접근할 수 있을 때 최대 100피트까지 뚫는 요금이에요. 시간 외에는 추가 요금이 생길 수 있어요.",
        ],
        pattern: price(
          String.raw`Main Line Snaking [—–-] Requires cleanout access\. Up to 100 ft\.`,
          " Hydro-Jetting",
        ),
      },
      {
        scope: "leak-detection",
        basis: "flat",
        unit: "visit",
        description: [
          "The first hour spent locating a plumbing leak in a standard-access home. Confirm repair and after-hours charges separately.",
          "접근 가능한 주택 배관의 누수 위치를 찾는 첫 1시간 점검료예요. 수리비와 시간 외 추가 요금은 따로 확인하세요.",
        ],
        pattern: price(
          String.raw`Leak Detection / Diagnostic [—–-] First hour of investigation\.`,
          " Trip Charge",
        ),
      },
    ],
  },
  {
    market: sanJose,
    provider: "IT Construction",
    url: "https://itconstructionpros.com/services/electrical-services/",
    required: [
      "San Jose, CA",
      "IT Construction",
      "Applied toward approved work during the same visit",
    ],
    offers: [
      {
        scope: "fixture-check",
        basis: "flat",
        unit: "visit",
        description: [
          "Electrical visit with up to 15 minutes of troubleshooting. Credited toward work approved that visit. Same-day or after-hours fees may apply.",
          "출장과 최대 15분의 전기 고장 점검을 포함해요. 현장에서 수리를 승인하면 수리비에서 차감해요. 당일·시간 외 요청은 추가 요금이 생길 수 있어요.",
        ],
        pattern: price(
          "Service Call Fee [–—-]",
          String.raw` \(includes drive time, diagnostics, and up to 15 minutes of troubleshooting\)\.`,
        ),
      },
    ],
  },
  {
    market: sanJose,
    provider: "Cali Rollin Electric",
    url: "https://calirollinelectric.com/pricing",
    required: [
      "San Jose",
      "Cali Rollin Electric, California",
      "Residential price ranges",
    ],
    offers: [
      {
        scope: "fixture-check",
        basis: "flat",
        unit: "visit",
        description: [
          "Weekday 7 am–4 pm service call for diagnosis and simple fixes. Parts are extra.",
          "평일 오전 7시~오후 4시 방문 시 진단과 간단한 수리를 포함해요. 부품값은 별도예요.",
        ],
        pattern: price(
          "Service call, weekdays 7 AM to 4 PM",
          String.raw` Included: The trip, diagnosis and simple fixes\. Not included: Parts`,
        ),
      },
    ],
  },
  {
    market: sanJose,
    provider: "San Jose Mold Watch",
    url: "https://www.sjmoldwatch.com/services",
    required: [
      "Mold Inspection Services in San Jose",
      "Lab Analysis",
      "Infrared and Visual inspection for Moisture",
    ],
    offers: [
      {
        scope: "mold-inspection",
        basis: "flat",
        unit: "visit",
        description: [
          "Residential inspection with indoor and outdoor samples, moisture inspection, lab analysis and a report. Covers assessment only.",
          "주택 실내·외 시료 각 1개, 습기 점검, 실험실 분석과 결과 보고서를 포함하는 검사 비용이에요.",
        ],
        pattern: price(
          "Residential Comprehensive Mold Inspection",
          String.raw` Includes: 2 Mold Tests: 1 Outside \(Control Sample\).{0,3}1 Inside Home`,
        ),
      },
    ],
  },
  {
    market: sanJose,
    provider: "AirCare 365",
    url: "https://aircare365.org/san-jose",
    required: ["AirCare 365 San Jose", "San Jose, CA"],
    offers: [
      {
        scope: "mold-inspection",
        basis: "flat",
        unit: "visit",
        description: [
          "One home assessment with moisture and thermal readings, air sampling and lab analysis.",
          "주택 1회 방문으로 습기·온도 점검, 공기 시료 채취와 실험실 분석을 진행해요.",
        ],
        pattern: price(
          "A one-time AirCheck is",
          " and includes the visual inspection, moisture, humidity and thermal readings, air sampling and laboratory analysis",
        ),
      },
    ],
  },
  {
    market: newYork,
    provider: "NY Sewer and Drain",
    url: "https://nysewerdrain.com/pricing",
    required: [
      "NY Sewer and Drain",
      "New York City",
      "Monday – Friday, 8:00 AM – 4:00 PM",
      "These are flat rates",
    ],
    offers: [
      {
        scope: "single-sink",
        basis: "flat",
        unit: "job",
        description: [
          "One basin or kitchen sink line, weekdays 8 am–4 pm. Tax, access work and after-hours surcharges can add to the price.",
          "세면대 또는 부엌 싱크대 배관 한 곳을 뚫는 평일 오전 8시~오후 4시 요금이에요. 세금·접근 작업·시간 외 요금이 추가될 수 있어요.",
        ],
        pattern: price(
          "Basin / kitchen sink line",
          " Bath tub / shower stall line",
        ),
      },
    ],
  },
  {
    market: newYork,
    provider: "Plumbing NYC",
    url: "https://plumbingnyc.com/drain-cleaning-service-new-york-city/",
    required: ["Plumbing NYC", "New York City", "NYC Price Range"],
    offers: [
      {
        scope: "single-sink",
        basis: "typical-range",
        unit: "job",
        description: [
          "The provider’s New York City price guide for snaking one kitchen sink drain. Access conditions affect the estimate.",
          "업체가 공개한 뉴욕시 부엌 싱크대 배관 한 곳의 스프링 청소 참고 범위예요. 접근 조건에 따라 달라요.",
        ],
        pattern: price(
          "Kitchen sink drain",
          " Snaking Bathroom sink drain",
          true,
        ),
      },
      {
        scope: "multi-backup",
        basis: "typical-range",
        unit: "job",
        description: [
          "The provider’s local range for snaking or jetting a confirmed main sewer line blockage.",
          "주 하수관 막힘이 확인된 경우 스프링이나 고압 세척을 사용하는 작업의 지역 참고 범위예요.",
        ],
        pattern: price("Main sewer line", " Snaking / Hydro jetting", true),
      },
    ],
  },
  {
    market: newYork,
    provider: "Astra Electric",
    url: "https://astraelectric.com/service-rates/",
    required: [
      "Astra Electric",
      "Manhattan, Brooklyn and Queens",
      "All electrical service calls are subject to sales tax",
    ],
    offers: [
      {
        scope: "fixture-check",
        basis: "flat",
        unit: "visit",
        description: [
          "New York City diagnostic call, first hour. The provider lists Manhattan, Brooklyn and Queens. Extra time, materials and tax are additional.",
          "뉴욕시 전기 진단 출장 첫 1시간 요금이에요. 업체가 안내하는 지역은 맨해튼·브루클린·퀸스이며, 초과 시간·부품·세금은 별도예요.",
        ],
        pattern: price(
          "Electrical service call rate: New York City",
          String.raw` diagnostic electrical service call fee\. Includes the first hour of work\.`,
        ),
      },
    ],
  },
  {
    market: newYork,
    provider: "NGM Electric",
    url: "https://www.ngmelectric.com/services/service-calls",
    required: ["NGM Electric", "Brooklyn & Manhattan", "Brooklyn, NY"],
    offers: [
      {
        scope: "fixture-check",
        basis: "flat",
        unit: "visit",
        description: [
          "Brooklyn and Manhattan standard call, first hour of electrical diagnosis or repair. Additional hours and emergencies have separate rates.",
          "브루클린·맨해튼의 일반 전기 진단 또는 수리 방문 첫 1시간 요금이에요. 추가 시간과 긴급 방문에는 별도 요금이 적용돼요.",
        ],
        pattern: price(
          "Standard service calls are",
          " for the first hour of diagnosis or repair and",
        ),
      },
    ],
  },
  {
    market: newYork,
    provider: "Fuse HVAC & Appliance Repair",
    url: "https://fusenewyork.com/prices/",
    required: [
      "New York, NY",
      "Heating Ventilation and Air Conditioning",
      "Furnace Repair",
      "Brooklyn, NY Manhattan, NY Queens, NY Staten Island, NY",
    ],
    offers: [
      {
        scope: "heating-diagnostic",
        basis: "flat",
        unit: "visit",
        description: [
          "HVAC diagnostic visit plus tax. The provider lists Brooklyn, Manhattan, Queens and Staten Island. Confirm the service address and any repair fee.",
          "냉난방 장치 진단 출장료이며 세금은 별도예요. 업체가 안내하는 지역은 브루클린·맨해튼·퀸스·스태튼아일랜드예요. 방문 주소와 수리비를 확인하세요.",
        ],
        pattern: price("HVAC diagnostics are", String.raw` \+ tax`),
      },
    ],
  },
  {
    market: newYork,
    provider: "AC Repair NYC",
    url: "https://acrepair.nyc/services/furnace-repair/",
    required: [
      "AC Repair NYC",
      "Manhattan, Brooklyn and Queens",
      "Furnace Repair NYC",
    ],
    offers: [
      {
        scope: "heating-diagnostic",
        basis: "typical-range",
        unit: "visit",
        description: [
          "Business-hours furnace diagnosis in Manhattan, Brooklyn or Queens. Credited toward repair when approved on the same visit.",
          "맨해튼·브루클린·퀸스의 영업시간 중 온풍 난방기 점검료예요. 방문 중 수리를 승인하면 수리비에서 점검료를 차감해요.",
        ],
        pattern: price(
          "business-hours furnace diagnostic runs",
          " and is credited toward the repair when you approve it on the same visit",
          true,
        ),
      },
    ],
  },
  {
    market: losAngeles,
    provider: "Maverick Drain",
    url: "https://maverickdraininc.com/drain-cleaning/",
    required: [
      "Maverick Drain",
      "Los Angeles County",
      "one accessible residential drain",
      "single point of access",
    ],
    offers: [
      {
        scope: "single-sink",
        basis: "flat",
        unit: "job",
        description: [
          "Snaking one accessible residential drain for a standard clog, with diagnosis and cleanup. Hydro jetting is quoted separately.",
          "접근 가능한 주택 배수구 한 곳의 일반 막힘에 스프링 청소·진단·마무리 청소를 포함해요. 고압 세척은 별도 견적이에요.",
        ],
        pattern: price(
          "Standard Drain Cleaning",
          " One accessible drain, professional snaking, diagnostic, cleanup",
        ),
      },
    ],
  },
  ...localDrains,
  {
    provider: "IKEA U.S.",
    url: "https://www.ikea.com/us/en/p/solhetta-led-bulb-e26-800-lumen-dimmable-globe-opal-60583943/",
    required: [
      "SOLHETTA LED bulb E26 800 lumen",
      "605.839.43",
      "Package quantity 2 pack",
    ],
    offers: [
      {
        scope: "replaceable-bulb",
        basis: "retail",
        unit: "pack",
        quantity: 2,
        description: [
          "SOLHETTA, 800 lumens, dimmable E26 bulbs, pack of two. Check compatibility, local availability and delivery costs.",
          "SOLHETTA 밝기 조절형 800루멘 E26 전구 2개 묶음이에요. 규격 호환 여부, 지역 재고와 배송비를 확인하세요.",
        ],
        pattern: price(
          String.raw`SOLHETTA LED bulb E26 800 lumen, dimmable/globe opal \$ [\d. ,]{1,20}/2 pack Price`,
          "/2 pack",
        ),
      },
    ],
  },
  {
    provider: "1000Bulbs",
    url: "https://www.1000bulbs.com/product/212742/IRT-10231.html",
    required: [
      "SKU: IRT-10231",
      "Medium (E26) base",
      "800 Lumens",
      "1000Bulbs.com",
    ],
    offers: [
      {
        scope: "replaceable-bulb",
        basis: "retail",
        unit: "pack",
        quantity: 4,
        description: [
          "Euri Lighting A19/E26, 800 lumens, 5000 K, pack of four. Check compatibility and delivery to your address.",
          "Euri Lighting A19/E26, 800루멘, 5000K 전구 4개 묶음이에요. 사용 가능한 규격과 해당 주소의 배송 조건을 확인하세요.",
        ],
        pattern: price("Pack of 4 - Euri Lighting EA19-6050e-4", " 4 Pack"),
      },
    ],
  },
];
