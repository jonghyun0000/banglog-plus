import { sourceLink } from "../../shared/source-link";

const officialHosts = new Set([
  "www.law.go.kr",
  "law.go.kr",
  "open.law.go.kr",
  "adrhome.reb.or.kr",
  "www.reb.or.kr",
  "www.scourt.go.kr",
  "sc.scourt.go.kr",
  "seoul.scourt.go.kr",
  "www.safekorea.go.kr",
  "www.kca.go.kr",
  "www.yeonsu.go.kr",
  "www.data.go.kr",
]);

// Reviewed case reports and price guides. A new publisher URL needs its own review.
const publishedPrices = new Set(
  [
    "https://soomgo.com/portfolio/detail/691bce609e4d7ee0b1a5b2ce",
    "https://soomgo.com/portfolio/detail/69086873d16fbb3fbe937fbb",
    "https://soomgo.com/portfolio/detail/690f526ff6af9934b43cd1b2",
    "https://soomgo.com/portfolio/detail/690f5e8826c738fb33fb3414",
    "https://soomgo.com/portfolio/detail/69083f73bc65844bee96eb1d",
    "https://soomgo.com/portfolio/detail/6a97434a55fa462d19fca316",
    "https://soomgo.com/portfolio/detail/698be376394964f6f3535765?from=portfolio_detail",
    "https://soomgo.com/portfolio/detail/690869aad16fbb3fbe9641b0",
    "https://soomgo.com/portfolio/detail/6a36732dfa098b0effd45751?from=portfolio_detail",
    "https://soomgo.com/portfolio/detail/6a38ce0c93ec67cf62db2923",
    "https://soomgo.com/portfolio/detail/691127a202b3d40127da6f34?from=portfolio_detail",
    "https://soomgo.com/portfolio/detail/69d3b3092cf76adb7735f321",
    "https://soomgo.com/portfolio/detail/6ac50585df01233cd8a889ce?from=region_recommendation&locationEntryMethod=%EC%B5%9C%EA%B7%BC%EC%9D%B8%EA%B8%B0%EC%82%AC%EB%A1%80",
    "https://soomgo.com/portfolio/detail/698df70040bcd6b4c7f318dc",
    "https://soomgo.com/portfolio/detail/6ab0bbf5347f4b829182016e?from=portfolio_detail",
    "https://soomgo.com/portfolio/detail/6aab5ec0dfad98e2b11a507a?from=portfolio_detail",
    "https://soomgo.com/portfolio/detail/69a7fd5e97fb8a05dc903fa1",
    "https://soomgo.com/portfolio/detail/6a635d8480207609295d8368?from=portfolio_detail",
    "https://soomgo.com/prices/곰팡이-제거",
    "https://woodonghae.com/guide/leak-detection",
    "https://ulmadna.com/blog/partial-wallpaper-cost",
    "https://ulmadna.com/blog/partial-jangpan-repair-cost",
    "https://soomgo.com/blog/interior/부분도배비용-2/",
  ].map((value) => new URL(value).href),
);

export function tossSourceUrl(value: string) {
  try {
    const url = new URL(sourceLink(value));
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      (officialHosts.has(url.hostname) || publishedPrices.has(url.href))
    )
      return url.href;
  } catch {
    // Malformed upstream source metadata must not create a navigation target.
  }
  return null;
}
